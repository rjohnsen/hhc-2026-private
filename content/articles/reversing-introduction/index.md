+++
title = 'Reversing Introduction'
date = 2026-11-29T13:49:58+01:00
draft = false
weight = 13
description = 'Tracing a hidden debug path in a Linux binary and identifying a stack-based buffer overflow with Ghidra.'
summary = 'A nine-step reverse engineering investigation: from compiler strings and control flow to a hidden modulo-42 debug menu and an unsafe strcpy.'
tags = ['HHC2026']
categories = ['Challenge']
showTableOfContents = true
showReadingTime = true
+++

{{< katex >}}

![Poinsettia McMittens](/characters/reversing-introduction-poinsettiamcmittens.png)

## Objective

| Difficulty | Description |
| ---------- | ----------- |
| 2/5 | Poinsettia McMittens in the Grand Gallery is guarding a diagnostic program the dig crew pulled off a console. Find out what it's really checking, and what it's hiding. |

## NPC mission statement

> Careful, darling, you're standing in my light. Poinsettia McMittens. Yes, that one. They've put me in charge of this stretch of the dig, which is only fair.
>
> I've been studying this glyph between poses. Something here is rising upward. Naturally, I related to it at once. The rest is taking a little longer.
>
> The crew pulled a program off a console down here. It calls itself a "Hardware diagnostic program," and its whole job is verifying blocks. The pyramid is made of blocks, and it grows every day. Something inspects each new one before it goes on. Like a stylist: nothing leaves without approval.
>
> Work through it step by step, it'll show you the way. Then come back and tell me all about it. I'll point you to your next stop. I'm very good at pointing.

## Solution

The diagnostic program looked ordinary enough. Its visible menu offered system information, a hardware scan, and an exit option. Poinsettia's description, however, suggested that the program was inspecting something more than hardware.

The task was to work through nine guided questions in the **Ghidra Binary Analysis Learning Platform**. The objective was not to exploit the program, but to reconstruct its control flow and identify the vulnerability hidden behind an undocumented menu path.

I used the platform's **Strings** and **Decompilation** views for the guided investigation. I also downloaded the executable and provided it to ChatGPT for a separate static-analysis cross-check. That early analysis suggested a hidden debug branch and an unsafe copy, but those were leads to validate against the binary and Ghidra output, not conclusions to accept on trust.

### Initial observations

#### Step 1 — Identify the compiler and target platform

I started with the **Strings** tab. Alongside menu text and standard C library functions, one string identified the compiler build:

```text
GCC: (Ubuntu 9.4.0-1ubuntu1~20.04.2) 9.4.0
```

![Strings tab showing the GCC build string and other embedded strings](/images/reversing-introduction-2.png)

The string points to **GCC 9.4.0**, packaged for Ubuntu 20.04. It is useful build evidence, although a compiler string alone is not proof of the environment where a binary was executed.

The downloaded executable provides an independent way to identify its format. I examined it statically with `file` and `readelf`:

```bash
file challenge_binary
readelf -h challenge_binary
strings -a challenge_binary | grep 'GCC:'
```

The relevant results were:

```text
ELF 32-bit LSB executable, Intel i386, dynamically linked, not stripped
Type:       EXEC (Executable file)
Machine:    Intel 80386
Entry point address: 0x08049120
```

So we were dealing with a **32-bit Linux ELF executable**, with symbols still present. That last detail made navigation considerably easier: the function names were already available instead of requiring us to assign them manually.

**Step 1 answer:** `GCC: (Ubuntu 9.4.0-1ubuntu1~20.04.2) 9.4.0`

### Investigation

#### Step 2 — Follow user input from `main`

The second question asked which function processes the user's menu selection. I selected `main` in the Decompilation tab and focused on the input-handling sequence:

```c
fgets(local_24, 0x10, stdin);
local_14 = atoi(local_24);
func_choice(local_14);
```

![Ghidra decompilation of main and the corresponding assembly](/images/reversing-introduction-4.png)

The sequence is straightforward:

1. `fgets` reads a line of text from standard input.
2. `atoi` interprets that text as an integer.
3. `func_choice` receives the integer and decides what to do with it.

In other words:

```text
stdin → fgets() → atoi() → func_choice()
```

There is a useful technical distinction here. The exercise refers to `main` as the entry point, but the ELF header gives the executable's actual entry address as `0x08049120` (the startup routine, `_start`). `main` is the application-level entry point invoked through the C runtime. They are not the same thing.

**Step 2 answer:** `func_choice`

#### Step 3 — Trace the control flow

I then opened `func_choice`. This was the first indication that the displayed menu did not tell the whole story.

![Ghidra decompilation of func_choice](/images/reversing-introduction-5.png)

The relevant part of the function can be reduced to:

```c
if (param_1 == 0) {
    iVar1 = 0;
} else {
    iVar1 = func_math_operation(param_1);

    if (iVar1 == 0) {
        func_debug();
    } else if (iVar1 == 1) {
        func_information();
    } else if (iVar1 == 2) {
        func_scan_hw_changes();
    } else {
        puts("Invalid choice. Terminating.");
    }
}
```

Rather than comparing the supplied menu number directly, the program first calls `func_math_operation`. The return value, not the original input, controls which branch is taken.

That meant the next step was to inspect the helper function itself.

```c
int func_math_operation(int param_1)
{
    return param_1 % 0x2a;
}
```

![Ghidra decompilation of func_math_operation and optimized assembly](/images/reversing-introduction-7.png)

The `%` operator is **modulo**: it returns the remainder after integer division. In decimal, `0x2a` is `42`, so the function is equivalent to:

```c
int func_math_operation(int value)
{
    return value % 42;
}
```

The assembly is more elaborate than the C code. It includes an `imul` with the constant `0x30c30c31`, followed by arithmetic shifts and subtraction. This is a compiler optimisation for division by a constant, sometimes called *division by an invariant integer*. Ghidra reconstructs those instructions as the much simpler `% 0x2a` expression.

**Step 3 answer:** `modulo`

#### Step 4 — Recover the secret number

The previous function also answers the next question. The divisor is `0x2a`, or **42** in decimal.

What matters is not whether the entered number equals 42, but whether the remainder is zero:

| Input | `input % 42` | Observed branch in `func_choice` |
| ---: | ---: | --- |
| `1` | `1` | `func_information` |
| `2` | `2` | `func_scan_hw_changes` |
| `42` | `0` | `func_debug` |
| `43` | `1` | `func_information` |
| `84` | `0` | `func_debug` |

The zero input is a special case: `func_choice` handles `0` **before** calling the helper, so the ordinary exit option does not activate debug mode. Other non-zero multiples of 42 satisfy the condition.

This is obscurity, not authentication. The path is absent from the menu, but its trigger is plainly recoverable from the executable.

**Step 4 answer:** `42`

#### Step 5 — Discover the undocumented debug path

The branch for a zero remainder contains the function call:

```c
if (iVar1 == 0) {
    func_debug();
    iVar1 = 0;
}
```

The corresponding assembly makes the decision explicit:

```asm
08049522: cmp  DWORD PTR [ebp-0xc],0x0
08049526: jne  08049534
08049528: call 080493af <func_debug>
```

The comparison checks for a zero return value. If the result is not zero, execution jumps past the call. Otherwise, `func_debug` is invoked.

**Step 5 answer:** `func_debug`

#### Step 6 — Follow the debug menu to block verification

Opening `func_debug` exposed a second menu that was not advertised by the original program:

```text
Debug mode activated.
1. Information
2. Block Verification
0. Exit
```

![Decompiled debug menu with the call to func_block_verification](/images/reversing-introduction-10.png)

The decompiled branch for option 2 is:

```c
if (local_10 == 1) {
    func_information();
} else if (local_10 == 2) {
    func_block_verification();
} else if (local_10 == 0) {
    puts("Exiting debug mode.");
} else {
    puts("Invalid choice. Exiting debug mode.");
}
```

The assembly confirms the call target at `0x08049482`:

```asm
08049482: call 08049309 <func_block_verification>
```

We now had a complete, evidence-backed route from the normal menu to an otherwise hidden operation:

```text
main()
  └── func_choice(input)
        └── func_math_operation(input)  →  input % 42
              └── remainder == 0, input != 0
                    └── func_debug()
                          └── option 2
                                └── func_block_verification()
```

The important finding was not just the function's name. We had established **reachability**: an ordinary user could select a non-zero multiple of 42 in the visible menu, enter debug mode, and then select block verification.

**Step 6 answer:** `func_block_verification`

#### Step 7 — Compare the buffers

I opened `func_block_verification`, where Ghidra revealed two local character arrays:

```c
char local_28c[512];
char local_8c[132];
```

![Ghidra decompilation of func_block_verification showing both buffer sizes](/images/reversing-introduction-12.png)

The larger buffer has capacity for **512 bytes**; the smaller one has capacity for **132 bytes**.

```c
fgets(local_28c, 0x200, stdin);
strcpy(local_8c, local_28c);
```

The `0x200` passed to `fgets` is 512 in decimal. With a valid 512-byte source buffer, `fgets` stores at most **511 data bytes plus a terminating NUL byte**. So the input read is bounded by the source buffer's size.

However, the next line moves the data to a much smaller destination. The input limit applies to the source buffer; it does not automatically make subsequent copies safe.

**Step 7 answer:** `512`

#### Step 8 — Identify the unsafe operation

The unsafe function is `strcpy`:

```c
strcpy(local_8c, local_28c);
```

Its job is to copy bytes, including the terminating NUL, until the source string ends. It has **no destination-length parameter**. Nothing in this code prevents a string of several hundred bytes from being copied into the 132-byte destination.

The two calls are visible in the disassembly:

```asm
0804934c: call 080490c0 <fgets@plt>
...
08049365: call 080490e0 <strcpy@plt>
```

The exact PLT addresses are useful when cross-checking the static analysis, but the security issue is apparent even without assembly: the amount copied is controlled by the source string's length, not the destination buffer's capacity.

**Step 8 answer:** `strcpy`

#### Step 9 — Understand the overflow

The final question asked for the destination buffer's size. Ghidra showed `char local_8c[132]`, so the answer was **132**.

The vulnerable operation is a **stack-based buffer overflow (CWE-121)**, caused by a copy without adequate bounds checking (CWE-120).

A destination of 132 bytes can safely store a C string containing at most **131 non-NUL bytes**, because the terminating `\0` also needs space. A source string of 132 data bytes already overflows the destination by at least one byte when `strcpy` writes the terminator.

This is easy to miss if we compare buffer declarations alone. The issue is not simply that 512 is greater than 132. It is that the program **accepts strings longer than the destination can hold and performs the copy without checking their length**.

For additional verification, I examined the function's stack-relative addresses in the assembly. The destination starts at `[ebp-0x88]`. The function also saves `EBX` and uses a conventional 32-bit stack frame. This yields the following layout for this particular build:

```text
Offset from local_8c     Stack content
--------------------     ---------------------------------
0–131                    local_8c[132]  (destination)
132–135                  saved EBX
136–139                  saved EBP
140–143                  saved return address (EIP)
```

This is a **static stack-layout calculation**, not a demonstrated exploit. It indicates where a sufficiently long copy could write, but whether control-flow hijacking succeeds depends on the runtime environment and applicable mitigations.

A quick static protection check also showed:

| Property | Evidence from the binary | Relevance |
| --- | --- | --- |
| 32-bit executable | ELF `EXEC`, i386 | 4-byte saved return address |
| Non-PIE executable | ELF type `EXEC` | Main executable has fixed link-time virtual addresses |
| No observed stack canary | No `__stack_chk_fail` import | No evidence of compiler-inserted canary protection in this binary |
| Executable stack request | `GNU_STACK` is `RWE` | Stack is marked executable in the ELF program headers |
| Partial RELRO | `GNU_RELRO` present, no `BIND_NOW` | Dynamic linking is not fully RELRO-protected |

These observations make the binary interesting for a subsequent exploitation exercise, but **none of them alone proves a working exploit**. This introductory challenge only required identification of the vulnerable code path.

**Step 9 answer:** `132`

### Final result

All nine questions were accepted by the Ghidra learning platform, which displayed **Challenge Complete — 9/9 steps completed**. The challenge also indicated that completion had been submitted to the player's badge.

![Challenge Complete screen showing all nine steps completed](/images/reversing-introduction-17.png)

For reference, the accepted answers were:

| Step | Question focus | Answer |
| --- | --- | --- |
| 1 | Compiler build string | `GCC: (Ubuntu 9.4.0-1ubuntu1~20.04.2) 9.4.0` |
| 2 | Function handling the user's choice | `func_choice` |
| 3 | Mathematical operation | `modulo` |
| 4 | Secret number | `42` |
| 5 | Hidden debug function | `func_debug` |
| 6 | Function reached through debug option 2 | `func_block_verification` |
| 7 | Largest buffer | `512` |
| 8 | Unsafe copying function | `strcpy` |
| 9 | Destination buffer | `132` |

The analysis established two separate problems. First, a debug feature was reachable through an undocumented, predictable menu condition. Second, that feature exposed a function that copied attacker-controlled input into an undersized stack buffer. The first problem made the second reachable; the second created the memory-safety vulnerability.

One additional finding deserves a note: the binary contains a function named `func_trampoline` with a `jmp esp` instruction at `0x08049298`. This was **not required to complete Reversing Introduction**, and I did not execute an exploit against the binary here. Its presence is nevertheless worth recording for the follow-on **Buffer Overflow** challenge mentioned by Poinsettia.

## Customer assessment

**Finding and impact.** Static analysis identified a hidden modulo-42 debug path and an unsafe `strcpy` into a fixed-size buffer. The learning platform accepted all nine answers. That proves the guided reverse-engineering result; the separate [Buffer Overflow](/articles/buffer-overflow/) exercise demonstrates exploitability rather than this article alone doing so.

**Recommendation.** Remove or gate production debug functions, bound copies to the actual destination size and compile with stack protection, PIE and a non-executable stack. Review the input path end to end: finding `strcpy` in a binary is a lead, while controlled input reaching that call is the evidence needed for a practical finding.

## NPC closing words

> Oh, well done! You found the secret debug mode and the spot where block verification copies input without checking its size. I'd have found it too, of course. Between appointments.
>
> Your next stop is Ginger Breddie in the Subterranean Chamber. Same program, one step further. Bring your notes, and do mention you met me.
>
> And because you've been so useful, I've finished reading our glyph. It says: "The vessel is released from the frozen ground and launched into the heavens." A grand exit. I approve. I've recorded that translation in your Story tab. Collect all seven, then take your notes to the altar in the Queen's Chamber.
>
> The diagnostic's still sulking on my bench, verifying blocks. It isn't used to being outshone. Ginger's waiting for you, darling. Off you go!

## References

- [MITRE CWE-121: Stack-based Buffer Overflow](https://cwe.mitre.org/data/definitions/121.html)
- [MITRE CWE-120: Buffer Copy without Checking Size of Input](https://cwe.mitre.org/data/definitions/120.html)
- [Ghidra — NSA's software reverse engineering framework](https://github.com/NationalSecurityAgency/ghidra)

## Hints

These hints were recorded in the game badge. Each title opens its original record.

**[Measure Both Boxes](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintReverse2)** · *From Poinsettia McMittens*

> When a function copies one buffer into another, compare the sizes on each side. A copy that never checks the length is exactly what you're hunting for.


**[Follow Your Choice](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintReverse1)** · *From Poinsettia McMittens*

> Start where the program reads your input, then follow what it does with it. A hidden path usually sits behind a small piece of math: work out what happens to your number and what the result is compared against.

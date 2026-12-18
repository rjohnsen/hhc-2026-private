+++
title = 'Race Condition'
date = 2026-11-29T14:38:26+01:00
draft = false
weight = 14
description = 'Investigating and exploiting a filesystem-based TOCTOU race condition in the Santa Secure Decryptor through static analysis, runtime observation, and metadata manipulation.'
summary = 'A hypothesis-driven investigation into how predictable cryptographic metadata and insecure temporary application state can be exploited to bypass an application-level authorisation control.'
tags = ['HHC2026']
categories = ['Challenge']
showTableOfContents = true
showReadingTime = true
+++

{{< katex >}}

![Rose Mold](/characters/race-condition-rosemold.png)

## Objective

| Difficulty | Description |
| ---------- | ----------- |
| 2/5 | Rose Mold in the King's Chamber found a decryptor that opens four files and refuses the fifth. Make it open the fifth, and enter the secret word inside in your badge. |

## NPC mission statement

> Ugh. Rose Mold. Don't make it weird. I've been studying this nearby glyph. Stars, somebody getting a big head, maybe. That's my vague idea. Don't quote me yet.
>
> Found a "Santa Secure Decryptor" down here. Four files it'll open. A fifth one it swears it's never heard of. Suuuure.
>
> Figure out why it's lying, and bring me the word it's hiding. You've got that n00b-who-might-not-be-a-n00b energy. Prove it, bub.
>
> Come back when you've got it. Then maybe I'll tell you what the glyph says. Maybe.

## Solution

The challenge is available at:

https://race.2026.holidayhackchallenge.com

We are presented with a Linux terminal containing an executable named `decrypt` and five encrypted files. According to the challenge description, four of these files are approved for normal access, while the fifth is not recognized by the application.

Given the name of the challenge, we already have an indication of the vulnerability we are expected to investigate: a race condition.

However, knowing the vulnerability class is not the same as understanding how the vulnerability manifests itself in this particular application.

The interesting questions are:

- What does the application validate?
- When does the validation take place?
- What application state exists between validation and decryption?
- Can that state be influenced by another process?
- Does the application validate the state again before using it?

I used ChatGPT as an analytical sparring partner throughout this investigation, particularly when developing hypotheses, interpreting observations, and designing the experiments used to validate them. The commands were executed and the results verified directly in the challenge environment.

### Initial observations

I started by establishing what was available in the working directory.

```bash
ls -la
```

The directory contained the following files of interest:

| File | Size (bytes) | Purpose |
| ---- | -----------: | ------- |
| `decrypt` | 14672 | Decryption executable |
| `file1.enc` | 48 | Approved encrypted file |
| `file2.enc` | 48 | Approved encrypted file |
| `file3.enc` | 48 | Approved encrypted file |
| `file4.enc` | 48 | Approved encrypted file |
| `file5.enc` | 16 | Encrypted file rejected by the application |

The fifth file is noticeably smaller than the other four. This is consistent with the challenge description, which suggests that the file contains a secret word rather than a longer message.

The standard Linux `file` utility was not available in the challenge environment. However, `readelf` was available, allowing me to inspect the executable's ELF header.

```bash
readelf -h decrypt
```

![Initial reconnaissance and ELF header inspection](/images/race-condition-1.png)

The executable was identified as follows:

| Property | Value |
| -------- | ----- |
| File format | ELF |
| Class | ELF64 |
| Architecture | AMD x86-64 |
| Byte order | Little-endian |
| Type | Position-Independent Executable (PIE) |
| Entry point | `0x12c0` |
| Operating system ABI | UNIX System V |

Another interesting observation is that all five encrypted files are owned by the current user, `elf`, and are readable by that user.

The operating system is therefore not preventing us from accessing the fifth encrypted file. The restriction appears to be implemented by the decryptor itself.

This distinction is important. We are investigating an application-level authorisation mechanism, not attempting to bypass Linux filesystem permissions.

### Establishing normal behaviour

Before attempting to manipulate an application, I prefer to understand how it behaves under normal conditions.

Without a baseline, it becomes difficult to distinguish the effects of an experiment from ordinary application behaviour.

I executed the decryptor against each of the five encrypted files.

```bash
./decrypt file1.enc
./decrypt file2.enc
./decrypt file3.enc
./decrypt file4.enc
./decrypt file5.enc
```

![Establishing normal decryptor behaviour](/images/race-condition-2.png)

The results were as follows:

| File | Result |
| ---- | ------ |
| `file1.enc` | Peppermint packet logs, batch 1. |
| `file2.enc` | Tinsel transit manifest, batch 2. |
| `file3.enc` | Workshop queue telemetry, batch 3. |
| `file4.enc` | Reindeer routing memo, batch 4. |
| `file5.enc` | Unknown file. |

The first four files were successfully decrypted. The fifth was rejected before any visible decryption took place.

```text
=== Santa Secure Decryptor ===
Unknown file.
```

The file exists, but the application refuses to process it.

This suggests that the executable maintains some form of allowlist or filename validation mechanism.

At this point, my working hypothesis was that the application validates the requested filename before performing the actual decryption, and that these operations may not be atomic.

### Static analysis

Rather than immediately attempting to reverse engineer the entire executable, I started with a lightweight form of static analysis using `strings`.

Extracting printable strings from a binary is often a useful first step. It can reveal filenames, error messages, format strings, library functions, and other implementation details without requiring a disassembler.

```bash
strings decrypt | grep -Ei 'file|meta|key|tmp|decrypt|unknown|enc|sleep'
```

Several interesting strings appeared in the output.

```text
EVP_DecryptFinal_ex
EVP_DecryptInit_ex
EVP_DecryptUpdate
sleep
file=%s
file=%127s
file1.enc
file2.enc
file3.enc
file4.enc
Decrypting...
Unknown file.
=== Santa Secure Decryptor ===
Usage: %s <file1.enc|file2.enc|file3.enc|file4.enc>
meta.txt
```

The four approved filenames were embedded in the executable, whereas `file5.enc` was not present in the filtered output.

More interestingly, the executable contained a reference to a file named `meta.txt` and two format strings:

```text
file=%s
file=%127s
```

The first is consistent with writing a filename into a structured text representation. The second is consistent with reading a filename from that representation using a bounded string conversion, such as the one provided by `sscanf()`.

Could the application be writing information about the requested file to disk and reading it back later?

I also extracted several function names of particular interest.

```bash
strings decrypt | grep -E '^(SHA256|fopen|fread|fwrite|fclose|unlink|strcmp|sleep|EVP_aes_256_cbc)$'
```

![Static inspection of the decryptor executable](/images/race-condition-3.png)

| Function | Potential significance |
| -------- | ---------------------- |
| `strcmp()` | String comparison, potentially used for filename validation |
| `fopen()` | Opening files |
| `fread()` | Reading data from files |
| `fwrite()` | Writing data to files |
| `fclose()` | Closing file streams |
| `unlink()` | Removing a filesystem entry |
| `sleep()` | Suspending execution for a specified duration |
| `SHA256()` | Calculating a SHA-256 digest |
| `EVP_aes_256_cbc()` | Selecting AES-256-CBC encryption or decryption |

The combination of these function names and strings was particularly interesting.

We have indications of filename validation, cryptographic operations, filesystem interaction, temporary application state, and an execution delay.

These observations are consistent with a potential race condition involving a temporary metadata file.

They do not, however, prove that such a vulnerability exists. The presence of a function in a binary does not tell us when or under which conditions it is called.

We need to observe the application while it is running.

### Identifying the race window

The presence of `sleep()` caught my attention.

In a race condition challenge, an artificial execution delay may have been introduced to make a normally narrow race window easier to observe and exploit.

I measured the execution time of a normal decryption operation.

```bash
time ./decrypt file1.enc
```

![Measuring decryptor execution time](/images/race-condition-4.png)

The command produced the following timing information:

```text
real    0m3.017s
user    0m0.030s
sys     0m0.000s
```

The three measurements represent different aspects of execution time:

| Measurement | Description |
| ----------- | ----------- |
| `real` | Elapsed wall-clock time |
| `user` | CPU time spent executing in user space |
| `sys` | CPU time spent executing in kernel space |

The application took slightly more than three seconds to complete, while consuming very little CPU time.

Combined with the presence of `sleep()` in the executable, this strongly suggests that an artificial delay is responsible for most of the elapsed time.

The timing measurement alone does not establish where the delay occurs in the program's execution flow. It does, however, give us a practical opportunity to inspect the application while it is running.

### Discovering transient application state

During the static analysis, we identified a reference to `meta.txt`.

Interestingly, this file was not present in the original directory listing.

This raised another question: is the file created during execution and removed when the application terminates?

To investigate this, I started the decryptor as a background process and inspected the working directory while the application was still running.

```bash
ls -l
./decrypt file1.enc & sleep 1; ls -l meta.txt; wait
ls -l meta.txt
```

A few words about the shell syntax used here:

| Element | Purpose |
| ------- | ------- |
| `&` | Executes the preceding command as a background job |
| `sleep 1` | Pauses the shell for one second |
| `ls -l meta.txt` | Inspects the metadata file |
| `wait` | Waits for the background job to finish |

The important part is that the shell and the decryptor are now executing concurrently.

While the decryptor is processing the approved file, the shell remains available to inspect its filesystem state.

![Observing the lifecycle of the temporary metadata file](/images/race-condition-5.png)

During execution, the following file appeared:

```text
-rw-r--r-- 1 elf elf 85 Nov 30 08:06 meta.txt
```

Once the decryptor finished, the file was no longer present.

```text
ls: cannot access 'meta.txt': No such file or directory
```

We have now established three important facts:

1. The application creates a temporary metadata file during execution.
2. The file is owned by and writable by the current user.
3. The application removes the file when execution finishes.

The third observation is consistent with the presence of `unlink()` in the executable.

The second observation is particularly significant. Another process running with the same user permissions can potentially modify the metadata while the decryptor is still running.

What happens if the application subsequently reads and trusts that modified metadata?

### Inspecting the metadata

Having established that `meta.txt` exists during execution, the next logical step was to inspect its contents.

```bash
./decrypt file1.enc & sleep 1; cat meta.txt; wait
```

![Inspecting the temporary metadata file](/images/race-condition-6.png)

The file contained the following information:

```ini
file=file1.enc
hash=88bf5af78765c7994e13112bb39c5dbf98c330d41c50da16cbdcbb2ec05a85f6
```

The metadata consists of two fields:

| Field | Description |
| ----- | ----------- |
| `file` | The filename supplied to the decryptor |
| `hash` | A 64-character hexadecimal value |

A SHA-256 digest consists of 256 bits, or 32 bytes. When represented as hexadecimal, each byte requires two characters.

$$
\frac{256}{8} \times 2 = 64
$$

The length of the value is therefore consistent with a hexadecimal representation of a SHA-256 digest.

Combined with the presence of the `SHA256()` function in the executable, this is a reasonable working hypothesis.

What we do not yet know is what the digest represents.

It could be a digest of the encrypted file, a digest of the filename, a value used in cryptographic key derivation, or something else entirely.

At this stage, it is sufficient to establish that both the filename and the associated hash value are stored in externally modifiable application state.

### Testing metadata manipulation

We now have enough information to conduct our first controlled experiment.

The hypothesis is that the decryptor validates the filename supplied on the command line, creates the metadata file, waits, and subsequently reads information from that file when performing the decryption.

If this hypothesis is correct, modifying the metadata after the initial filename validation may influence which file is processed.

I decided to change only one variable: the filename.

The hash value would remain unchanged.

```bash
./decrypt file1.enc & sleep 1; sed -i 's/file=file1.enc/file=file5.enc/' meta.txt; wait
```

The `sed` command replaces the approved filename in the metadata with the filename rejected by the application.

The resulting metadata should resemble the following:

```ini
file=file5.enc
hash=88bf5af78765c7994e13112bb39c5dbf98c330d41c50da16cbdcbb2ec05a85f6
```

Notice that the hash still corresponds to the value originally generated when requesting `file1.enc`.

![Manipulating the filename in the temporary metadata](/images/race-condition-7.png)

The application produced the following output:

```text
=== Santa Secure Decryptor ===
Decrypting...

Done.
```

No plaintext was returned.

At first glance, this may look like an unsuccessful experiment. From an investigative perspective, however, it is quite useful.

When running the application normally, the plaintext from `file1.enc` is returned. After modifying the metadata, that plaintext is no longer returned.

The application also does not produce the `Unknown file.` message observed when requesting `file5.enc` directly.

We have changed something that affects the application's behaviour after the initial validation.

The experiment does not establish precisely why decryption produced no plaintext. One possible explanation is that the filename and the cryptographic information no longer correspond to one another.

Rather than changing additional variables blindly, the next step is to understand the hash value.

### Understanding the hash derivation

We know that requesting `file1.enc` produces the following hash:

```text
88bf5af78765c7994e13112bb39c5dbf98c330d41c50da16cbdcbb2ec05a85f6
```

I considered three possible inputs to the SHA-256 function:

- The contents of `file1.enc`.
- The filename followed by a newline.
- The filename without a newline.

These hypotheses can be tested using the standard `sha256sum` utility.

First, I calculated the hash of the encrypted file itself.

```bash
sha256sum file1.enc
```

Next, I calculated the hash of the filename using `echo`.

```bash
echo 'file1.enc' | sha256sum
```

By default, `echo` appends a newline character to its output.

Finally, I calculated the hash using `printf`, without including a newline.

```bash
printf 'file1.enc' | sha256sum
```

![Determining how the metadata hash is generated](/images/race-condition-8.png)

The results were as follows:

| Input | SHA-256 matches metadata |
| ----- | ------------------------ |
| Contents of `file1.enc` | No |
| Filename with newline | No |
| Filename without newline | Yes |

The third experiment produced the exact value found in `meta.txt`.

We can therefore establish the following relationship:

$$
H = \operatorname{SHA256}(F)
$$

Where:

- $H$ is the hash stored in the metadata.
- $F$ is the filename represented as a byte sequence, without an appended newline.

This is an important distinction. Hash functions operate on bytes, not on the conceptual meaning of a string. Adding a newline changes the input and consequently produces a different digest.

Having established how the observed hash is generated, we can calculate the corresponding value for `file5.enc`.

```bash
printf 'file5.enc' | sha256sum
```

The hash is predictable because the input is known.

No secret material is required to reproduce this particular metadata value.

This does not represent a weakness in SHA-256 itself. SHA-256 is performing exactly as expected. The potential weakness lies in how the application generates, stores, and subsequently trusts the resulting value.

### Exploiting the race condition

We now have a fairly well-supported model of the application.

The decryptor appears to accept an approved filename, generate metadata, introduce an execution delay, and subsequently use information from the metadata file when performing the decryption.

Our first experiment demonstrated that modifying the filename alone affects the application but does not produce useful plaintext.

Our second experiment established how the hash value is generated.

The logical next step is to modify both fields so that the filename and the hash correspond to one another.

I prepared the following commands:

```bash
target="file5.enc"
hash=$(printf '%s' "$target" | sha256sum | cut -d' ' -f1)

./decrypt file1.enc &
sleep 1
printf 'file=%s\nhash=%s\n' "$target" "$hash" > meta.txt
wait
```

Let us break down what is happening here.

First, we define the filename that we actually want to decrypt.

```bash
target="file5.enc"
```

We then calculate the corresponding SHA-256 digest.

```bash
hash=$(printf '%s' "$target" | sha256sum | cut -d' ' -f1)
```

The `cut` command extracts the first field from the output of `sha256sum`, leaving us with the hexadecimal digest.

Next, we start the decryptor using an approved filename.

```bash
./decrypt file1.enc &
```

This allows the application's initial filename validation to succeed.

We wait for one second, allowing the application to create its temporary metadata file and enter the observed execution delay.

```bash
sleep 1
```

While the decryptor is still running, we overwrite the metadata with the filename and hash corresponding to the fifth encrypted file.

```bash
printf 'file=%s\nhash=%s\n' "$target" "$hash" > meta.txt
```

Finally, we wait for the decryptor to complete its execution.

```bash
wait
```

![Successfully exploiting the race condition](/images/race-condition-9.png)

The application returned the following output:

```text
=== Santa Secure Decryptor ===
Decrypting...
snowcap

Done.
```

Success.

We have effectively convinced the application to decrypt a file that it explicitly refuses to process when supplied directly on the command line.

### Understanding the vulnerability

The vulnerability demonstrated in this challenge is a Time-of-Check to Time-of-Use (TOCTOU) race condition.

A TOCTOU vulnerability occurs when an application checks a resource or a piece of information at one point in time, but subsequently uses it after its state may have changed.

The underlying assumption is that the state observed during the check remains valid until the state is used.

In this case, that assumption does not hold.

The application initially accepts `file1.enc`. Information associated with that filename is subsequently stored in a temporary file that can be modified by another process.

By modifying the metadata between the initial validation and the subsequent decryption, we can influence the operation performed by the application.

The following sequence diagram illustrates the reconstructed execution flow.

{{< mermaid >}}
sequenceDiagram
    participant S as Shell
    participant D as Decryptor
    participant M as meta.txt

    S->>D: Request file1.enc
    D->>D: Validate requested filename
    D->>M: Write approved filename and hash

    rect rgba(230, 160, 40, 0.15)
        Note over S,M: Race window
        D->>D: Execution delay
        S->>S: Wait one second
        S->>M: Replace filename and hash
    end

    D->>M: Read metadata
    M-->>D: file5.enc and corresponding hash
    D->>D: Decrypt file5.enc
    D-->>S: snowcap
    D->>M: Remove metadata file
{{< /mermaid >}}

The diagram represents a behavioural reconstruction based on the observed evidence. It is not a source-code-level representation of the executable.

The important distinction is between the resource originally authorised and the resource ultimately processed.

| Stage | Resource |
| ----- | -------- |
| Initial validation | `file1.enc` |
| Original metadata | `file1.enc` |
| Modified metadata | `file5.enc` |
| Observed decryption result | Plaintext from `file5.enc` |

The authorisation decision is effectively disconnected from the resource subsequently used.

The application has accepted one filename but performed an operation associated with another.

### The role of cryptography

The executable contains references to SHA-256 and the OpenSSL EVP interface for AES-256-CBC.

Our experiments demonstrated that the hash stored in the metadata is calculated from the filename and that replacing the filename and corresponding hash is sufficient to successfully decrypt the fifth file.

AES-256 requires a 256-bit key, which is also the output size of SHA-256.

This makes it plausible that the digest is used directly or indirectly as cryptographic key material.

However, a complete disassembly of the executable was not necessary to solve the challenge, and the precise relationship between the metadata hash, the AES key, and the initialization vector was not independently verified.

It would therefore be premature to claim that we have reconstructed the complete cryptographic implementation.

What we can establish is that:

- The metadata hash is reproducible from the filename.
- Changing the filename alone does not yield useful plaintext.
- Changing both the filename and the corresponding hash yields the expected plaintext.

These observations are sufficient to demonstrate the authorisation bypass without making unsupported assumptions about the internal cryptographic implementation.

The central security problem is not that SHA-256 or AES has been broken.

It is that predictable and externally modifiable application state is trusted after an authorisation decision has already been made.

### Root cause analysis

The artificial execution delay makes the vulnerability relatively easy to exploit, but the delay is not the underlying security problem.

Removing the delay would potentially reduce the available race window. It would not necessarily eliminate the vulnerability.

The root cause is that the application separates the authorisation decision from the subsequent use of the authorised resource, while allowing security-relevant state to be modified in between.

Several design decisions contribute to this:

- Security-relevant metadata is stored outside the application's internal process state.
- The metadata is written to a predictable filename.
- The metadata can be modified by another process running as the same user.
- The hash can be reproduced without knowledge of a secret.
- The application does not effectively bind the original authorisation decision to the resource ultimately decrypted.

This is a useful example of how individually ordinary programming operations can combine to create a security vulnerability.

Writing to a file, reading from a file, calculating a hash, and pausing execution are not inherently insecure operations.

The vulnerability emerges from how those operations are composed across a trust boundary.

### Weakness classification

The primary weakness demonstrated by this challenge is CWE-367.

Additional weakness classifications are relevant to the insecure handling of temporary application state.

| CWE | Weakness |
| --- | -------- |
| [CWE-367](https://cwe.mitre.org/data/definitions/367.html) | Time-of-check Time-of-use (TOCTOU) Race Condition |
| [CWE-377](https://cwe.mitre.org/data/definitions/377.html) | Insecure Temporary File |
| [CWE-362](https://cwe.mitre.org/data/definitions/362.html) | Concurrent Execution using Shared Resource with Improper Synchronization ('Race Condition') |

CWE-367 is the most specific classification for the demonstrated behaviour.

### Mitigation

The most appropriate mitigation is to eliminate the dependency on externally modifiable metadata between authorisation and decryption.

Ideally, the application should retain the authorised filename and associated cryptographic information within its own process state.

The resource that is authorised should be the same resource that is subsequently processed.

Where filesystem access is required, the application should establish a stable reference to the authorised resource, such as an open file descriptor, rather than relying on a filename that may resolve to a different resource later.

Any authorisation checks should be bound to that resource.

If temporary files are unavoidable, their creation and lifecycle should be carefully designed. Secure creation, appropriate ownership and permissions, exclusive access, and authenticated metadata may all be relevant depending on the application's trust model.

However, restrictive filesystem permissions alone would not necessarily address this particular challenge, since the decryptor and the competing shell process run under the same user identity.

Likewise, an unkeyed hash is not an authentication mechanism. Anyone who knows the input can calculate the corresponding digest.

If the authenticity of externally stored metadata must be established, a keyed message authentication code such as HMAC may be appropriate, provided that the underlying secret is protected and the authenticated data is bound to the intended operation.

The preferred solution is nevertheless to avoid introducing unnecessary mutable state into the authorisation and decryption workflow in the first place.

### Final result

By exploiting the race condition in the Santa Secure Decryptor, I successfully recovered the plaintext contained in `file5.enc`.

{{< alert icon="check" >}}
The secret word is **snowcap**.
{{< /alert >}}

The word was submitted in the badge and accepted, completing the challenge.

## Customer assessment

**Finding and impact.** Predictable metadata and shared temporary state allowed the Santa Secure Decryptor to act on a file whose conditions changed between check and use. The recovered plaintext and accepted badge confirm the observed bypass in the challenge.

**Recommendation.** Open and validate the target through a single stable file descriptor, use private unpredictable temporary storage with safe permissions, and keep authorisation tied to the object actually processed. Cryptographic integrity checks do not repair a file-system race if the trusted object can change between validation and use. A regression test should race replacement and metadata edits against repeated decryptions and require consistent denial.

## NPC closing words

> Huh. You won the race. Whatever. The hidden word is snowcap.
>
> The other four files are boring: packet logs, manifests, a reindeer memo. But snowcap got its own lock. Nobody locks up a boring word.
>
> Fine. You did your bit. I finished translating the glyph. Listen up. It reads: "The surveilling stars ascend the watcher to ruler of the world." I've recorded that translation in your Story tab. Collect all seven, then take your notes to the altar in the Queen's Chamber.
>
> I filed snowcap under "weird stuff." The rest of that folder? Nunya. K byyeeeee.

## Lessons learned

One of the things I appreciate about this challenge is that it demonstrates the value of structured investigation over immediately reaching for more advanced tooling.

My initial approach involved exploring the possibility of extracting the executable from the browser-based terminal for offline reverse engineering. The terminal's limited scrollback buffer made this considerably more cumbersome than expected.

In hindsight, that approach was disproportionate to the problem we were trying to solve.

The necessary evidence was already available through relatively simple Linux utilities.

`strings` provided implementation clues. `time` revealed an execution delay. `ls` exposed transient application state. `cat` revealed the metadata structure. `sha256sum` allowed us to test our assumptions about the hash.

None of these tools solved the challenge independently.

What made them useful was the investigative process connecting their respective observations.

We established a baseline, developed a hypothesis, conducted an experiment, observed the outcome, refined the hypothesis, and conducted another experiment.

Even the unsuccessful attempt to manipulate the filename provided useful information. It narrowed the problem and directed our attention towards the hash value.

This is a principle that applies equally well to threat hunting, incident response, reverse engineering, and vulnerability research.

The objective is not to use the most sophisticated tool available. The objective is to reduce uncertainty through observations and experiments until we have sufficient evidence to explain the behaviour we are investigating.

## References

- [CWE-367: Time-of-check Time-of-use (TOCTOU) Race Condition](https://cwe.mitre.org/data/definitions/367.html)
- [CWE-377: Insecure Temporary File](https://cwe.mitre.org/data/definitions/377.html)
- [CWE-362: Concurrent Execution using Shared Resource with Improper Synchronization](https://cwe.mitre.org/data/definitions/362.html)
- [OWASP: Race Conditions](https://owasp.org/www-community/pages/vulnerabilities/race_conditions)

## Hints

These hints were recorded in the game badge. Each title opens its original record.

**[Watch the Directory](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintRace1)** · *From Rose Mold*

> Run the decryptor on one of the allowed files. While it's "Decrypting...", check what new files appear in the directory.


**[Programs Have Manners, Briefly](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintRace2)** · *From Rose Mold*

> Programs sometimes create temporary files while they work. Watch closely while it runs, and think about whether anything appears just for a moment.


**[Contents Can Change](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintRace3)** · *From Rose Mold*

> Temporary files can influence what a program does next. If you find one, inspect its contents and consider what happens if those contents change before the program finishes.

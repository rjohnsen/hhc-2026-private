+++
title = 'Nemetwiist: Security Desk'
subtitle = 'Bonus objective · no points'
date = 2026-12-20T09:47:40+01:00
draft = false
description = 'A five-question incident reconstruction from proxy, Sysmon, ASP.NET and configuration evidence.'
summary = 'Correlating a 163,382-byte exploit response with IIS compilation and coupon redemption identified the source, NemesIIS path, stolen directory, generated assembly and missing mitigation.'
tags = ['HHC2026']
categories = ['Challenge']
showTableOfContents = true
showReadingTime = true
+++

{{< katex >}}

![Chris Davis](/characters/chrisdavis-hhc26-4.gif)

## Objective

| Difficulty | Description |
| ---------- | ----------- |
| N/A | Chris Davis on the Castle Approach says the NemetwIISt break-in left a trail all over the store's logs. Open the Security Desk, work the case file, and show exactly how the store got hit. Category: Security Operations |

## NPC mission statement

> Hey. Chris Davis, Counter Hack. I run the Security Desk. They said "blue team," and I may have taken the dress code literally.
>
> Ignore the chest lights. The suit charges while I talk. At full power the wingtips blink. It doesn't do anything. It just looks great.
> 
> Somebody broke into the candy store next door and tracked snow through every log on the way out.
> 
> I pulled the whole capture: edge proxy logs, Sysmon, the compile artifacts. No exploiting on this one. You read. Reading is the job.
> 
> Five questions: who got in, how, and what they walked off with. Every answer is in the evidence, and you can download it and work the case on your own machine.
> 
> It's a bonus case. No points, same as Jared's coupon hunt. A clean timeline is its own reward. Pull up a seat.
> 
> Ship's grounded and the logs are quiet. The suit's at full charge with nowhere to be. Best shift I've ever worked.

## Solution

The case is a read-only forensic exercise. I treated the six downloadable files as the evidence set and cross-checked proxy, Sysmon and local server times before submitting any answer. The live Security Desk confirmed all five answers and recorded completion in the established `reedphish` Story Mode session on 21 December 2026.

### Initial observations

The Security Desk opens with a frozen capture for 12 December 2026, not a live target. Its six files contain an edge proxy log, analyst notes, Sysmon process creation, ASP.NET temporary assemblies, the site configuration and host details.
![Landingpage](/images/nemetwIISt-soc-1.png)

#### Artefacts

At our disposal are several artefacts for us to use in the investigation. 

##### edge-access.log.txt

The access log (`edge-access.log.txt`) from the reverse proxy in front of the store, one full day. Every request, the real client address, and the raw request line exactly as it arrived. Combined log format, UTC, approx. 3,500 lines. Originally available [here](https://nemetwiist-soc.2026.holidayhackchallenge.com/soc/evidence/edge-access.log.txt).

Snippet:

```csv
192.0.2.10 - - [12/Dec/2026:00:00:18 +0000] "HEAD / HTTP/1.1" 200 0 "-" "Mozilla/5.0 (compatible; UptimeElf/2.3)"
203.0.113.21 - - [12/Dec/2026:00:00:26 +0000] "GET / HTTP/1.1" 200 25115 "-" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36 Edg/155.0.0.0"
203.0.113.21 - - [12/Dec/2026:00:00:26 +0000] "GET /assets/site.css HTTP/1.1" 200 31769 "https://shop.twiist-candy.example/" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36 Edg/155.0.0.0"
203.0.113.21 - - [12/Dec/2026:00:00:26 +0000] "GET /assets/store.css HTTP/1.1" 200 24655 "https://shop.twiist-candy.example/" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36 Edg/155.0.0.0"
203.0.113.21 - - [12/Dec/2026:00:00:26 +0000] "GET /assets/store.js HTTP/1.1" 200 48329 "https://shop.twiist-candy.example/" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36 Edg/155.0.0.0"
203.0.113.21 - - [12/Dec/2026:00:00:27 +0000] "GET /assets/images/hero.png HTTP/1.1" 200 1946205 "https://shop.twiist-candy.example/" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36 Edg/155.0.0.0"
203.0.113.21 - - [12/Dec/2026:00:00:27 +0000] "GET /api/config HTTP/1.1" 200 104 "https://shop.twiist-candy.example/" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36 Edg/155.0.0.0"
203.0.113.21 - - [12/Dec/2026:00:00:27 +0000] "GET /api/auth/me HTTP/1.1" 200 40 "https://shop.twiist-candy.example/" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36 Edg/155.0.0.0"
203.0.113.21 - - [12/Dec/2026:00:00:32 +0000] "GET /assets/images/candy-grid.png HTTP/1.1" 200 2026079 "https://shop.twiist-candy.example/" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36 Edg/155.0.0.0"
203.0.113.21 - - [12/Dec/2026:00:00:32 +0000] "GET /assets/images/gifts-a-grid.png HTTP/1.1" 200 2100086 "https://shop.twiist-candy.example/" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36 Edg/155.0.0.0"
203.0.113.21 - - [12/Dec/2026:00:00:32 +0000] "GET /assets/images/gifts-b-grid.png HTTP/1.1" 200 2352157 "https://shop.twiist-candy.example/" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36 Edg/155.0.0.0"
203.0.113.21 - - [12/Dec/2026:00:01:03 +0000] "GET /api/products/swirl-macarons/reviews HTTP/1.1" 200 371 "https://shop.twiist-candy.example/" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36 Edg/155.0.0.0"
203.0.113.21 - - [12/Dec/2026:00:01:14 +0000] "GET /api/products/reindeer-earmuffs/reviews HTTP/1.1" 200 806 "https://shop.twiist-candy.example/" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36 Edg/155.0.0.0"
198.51.100.246 - - [12/Dec/2026:00:04:19 +0000] "GET / HTTP/1.1" 200 25115 "https://www.google.com/" "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36"
198.51.100.246 - - [12/Dec/2026:00:04:19 +0000] "GET /assets/site.css HTTP/1.1" 304 0 "https://shop.twiist-candy.example/" "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36"
198.51.100.246 - - [12/Dec/2026:00:04:19 +0000] "GET /assets/store.css HTTP/1.1" 304 0 "https://shop.twiist-candy.example/" "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36"
...
```

##### case-notes.txt

The analyst's handover notes: what was collected, what looked wrong, and where they stopped. The case note is originally available [here](https://nemetwiist-soc.2026.holidayhackchallenge.com/soc/evidence/case-notes.txt).

```markdown
CASE TW-1212  -  handover notes, night shift
==========================================

How it came in
  Customer care flagged an order for a NOVA-27 Rocket Sleigh paid at half price with a
  coupon nobody remembers issuing. Nobody has beaten the arcade record, so nobody should
  have a coupon. Somebody got into the coupon archive.

What I collected (all from TWIIST-WEB01)
  edge-access.log.txt     The reverse proxy's access log for 12 Dec, combined format, UTC.
                          IIS's own log is no use for source addresses: behind the proxy,
                          every request arrives from the proxy.
  process-creation.csv    Sysmon process-creation events for the same day. UtcTime is UTC.
  aspnet-temp-files.txt   The compiled page assemblies in the ASP.NET temp folder.
                          Careful: PowerShell printed those times in SERVER LOCAL time.
  web.config.txt          The site's web.config as it was that night.
  host-summary.txt        Time zone, OS, and the System.Web build on the box.

Where I got to
  - The store only has one ASP.NET page of its own (order-archive.aspx). Every other
    compile in that temp folder needs explaining.
  - Something in the proxy log is asking for a path under C:\Windows. That should
    never work. Some of those requests came back 200.
  - Vendor guidance, as I read it: the flaw is in legacy request-path handling. Patch
    System.Web, or at the very least opt the site in to 4.6.2-or-later runtime
    behaviour in web.config. I have not checked whether ours does.

Shift's over. I start at the Tooth Fairy's SOC on Monday. Good luck.
```

#### process-creation.csv

Every process started on the web server that day (process-creation.csv), Sysmon, with its command line and the process that launched it. Originally available [here](https://nemetwiist-soc.2026.holidayhackchallenge.com/soc/evidence/process-creation.csv).

Snippet:

```csv
UtcTime,EventID,Computer,User,ProcessId,Image,CommandLine,ParentProcessId,ParentImage
2026-12-12 00:06:24.197,1,TWIIST-WEB01,NT AUTHORITY\SYSTEM,1488,C:\Windows\System32\svchost.exe,C:\Windows\System32\svchost.exe -k netsvcs -p -s Schedule,664,C:\Windows\System32\services.exe
2026-12-12 00:06:24.697,1,TWIIST-WEB01,NT AUTHORITY\SYSTEM,3636,C:\Windows\System32\usoclient.exe,C:\Windows\system32\usoclient.exe StartScan,1488,C:\Windows\System32\svchost.exe
2026-12-12 00:06:26.197,1,TWIIST-WEB01,NT AUTHORITY\SYSTEM,2100,C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe,powershell.exe -NoProfile -ExecutionPolicy Bypass -File C:\Ops\rotate-logs.ps1,1488,C:\Windows\System32\svchost.exe
2026-12-12 00:06:26.297,1,TWIIST-WEB01,NT AUTHORITY\SYSTEM,2924,C:\Windows\System32\conhost.exe,\??\C:\Windows\system32\conhost.exe 0xffffffff -ForceV1,2100,C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe
2026-12-12 01:00:08.928,1,TWIIST-WEB01,NT AUTHORITY\SYSTEM,8708,C:\Windows\System32\svchost.exe,C:\Windows\System32\svchost.exe -k netsvcs -p -s Schedule,664,C:\Windows\System32\services.exe
2026-12-12 01:00:09.328,1,TWIIST-WEB01,NT AUTHORITY\SYSTEM,6368,C:\Windows\System32\taskhostw.exe,taskhostw.exe,8708,C:\Windows\System32\svchost.exe
2026-12-12 01:17:42.992,1,TWIIST-WEB01,IIS APPPOOL\DefaultAppPool,2568,C:\Windows\Microsoft.NET\Framework64\v4.0.30319\vbc.exe,"""C:\Windows\Microsoft.NET\Framework64\v4.0.30319\vbc.exe"" /noconfig @""C:\Windows\Microsoft.NET\Framework64\v4.0.30319\Temporary ASP.NET Files\root\e22c2559\92c7e946\1sdazwy9.cmdline""",4812,C:\Windows\System32\inetsrv\w3wp.exe
2026-12-12 01:17:43.279,1,TWIIST-WEB01,IIS APPPOOL\DefaultAppPool,7708,C:\Windows\Microsoft.NET\Framework64\v4.0.30319\cvtres.exe,"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\cvtres.exe /NOLOGO /READONLY /MACHINE:IX86 ""/OUT:C:\Windows\TEMP\RESFEBA.tmp"" ""C:\Windows\TEMP\vbc5731.tmp""",2568,C:\Windows\Microsoft.NET\Framework64\v4.0.30319\vbc.exe
...
```

#### web.config.txt

The store site's configuration file, copied as it stood on the night. IIS / ASP.NET site config. Originally available [here](https://nemetwiist-soc.2026.holidayhackchallenge.com/soc/evidence/web.config.txt). 

#### ASPNET Temp Files

The page assemblies IIS has compiled, listed from the ASP.NET temporary folder with their creation times. PowerShell listing, server local time. Originally available [here](https://nemetwiist-soc.2026.holidayhackchallenge.com/soc/evidence/aspnet-temp-files.txt).

```text
PS C:\> Get-ChildItem "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\Temporary ASP.NET Files\root\e22c2559\92c7e946" -Filter App_Web_*.dll | Sort-Object CreationTime | Format-Table CreationTime, Length, Name -AutoSize

CreationTime           Length Name
------------           ------ ----
12/11/2026 11:14:07 AM   6656 App_Web_tszj68jv.dll
12/11/2026 4:17:43 PM    5632 App_Web_1sdazwy9.dll
12/11/2026 6:41:08 PM    5632 App_Web_hzcxva3p.dll
12/11/2026 6:41:54 PM    6144 App_Web_fch36zk3.dll
12/12/2026 3:41:54 AM    6656 App_Web_76bbz18h.dll
```

#### host-summary.txt

The basics about the server: operating system, time zone, and the build of the ASP.NET runtime it was running. Command output. Originally available [here](https://nemetwiist-soc.2026.holidayhackchallenge.com/soc/evidence/host-summary.txt).

### Investigation

#### Who took it?

**Question:** Which IP address walked out with the coupon archive?

The wording of the question on the landing page is the clue: *"Several visitors poked at the server that day. Only one left with the goods."* So the task is not to find *an* attacker, it is to find the client that actually **received data**. That turns the question into one about HTTP status codes and response sizes.

**Artefacts used** (line numbers count from 1 in the files as downloaded from the Security Desk)

| Artefact | What it provided | Where |
|---|---|---|
| `edge-access.log.txt` | Client addresses, status and size of every request. The exploit hits, the 163,382-byte response, the `/redeem` run and the order | Lines 181 and 630 (25-byte probes), **631** (163,382 bytes), 632-668 (`/redeem`, line 668 is the 122-byte reply), 669 (`/api/orders`) |
| `case-notes.txt` | Why the edge log (and not IIS's own log) is the one to trust for source addresses, and the lead about paths under `C:\Windows` | Lines 9-12 and 22-23 |
| `process-creation.csv` | Independent confirmation that code ran at the same moment | Lines 8, 13 and 15 (`vbc.exe` under `w3wp.exe`) |

##### Step 1: Learn what normal looks like

The edge log is the only source of real client addresses (the case notes explain that IIS only ever sees the proxy). In combined log format the useful fields for `awk` are `$1` = client IP, `$4` = time, `$9` = status and `$10` = response bytes.

```bash
wc -l edge-access.log.txt
awk -F'"' '{split($2,a," "); print a[2]}' edge-access.log.txt \
  | sed 's/?.*//' | sort | uniq -c | sort -rn | head -25
```

The store is a small, predictable site: `/`, `/assets/*`, `/api/config`, `/api/auth/me`, `/redeem`, `/api/redeem`, `/ws/game` and the arcade files. Almost everything is static content or one of those API calls, so anything outside that list stands out.

##### Step 2: Follow the analyst's lead (paths under `C:\Windows`)

The case notes say something in the proxy log asks for a path under `C:\Windows`. A naive search is noisy, because every Windows browser sends `Windows NT` in its User-Agent:

```bash
grep -ci windows edge-access.log.txt        # 1173 lines, mostly User-Agents
```

Restricting the match to the **request line** (field 2 when splitting on `"`) removes that noise:

```bash
awk -F'"' 'tolower($2) ~ /\/windows\//' edge-access.log.txt \
  | awk '{print $1}' | sort | uniq -c
```

```text
     18 192.0.2.146
      4 198.51.100.201
      3 198.51.100.23
      4 203.0.113.77
```

Four addresses. Two kinds of request are mixed in here, and separating them is the next step.

##### Step 3: Separate the actors by what they got back

Looking at the requests, `198.51.100.201` is a classic traversal scanner (`curl/7.88.1`) trying strings like `..%2f..%2f..%2fwindows/win.ini`:

```bash
grep '^198.51.100.201 ' edge-access.log.txt \
  | awk -F'"' '{split($3,b," "); print b[1], b[2]}' | sort | uniq -c
```

```text
      3 200 1012
      1 200 25115
      4 400 324
      9 404 1245
```

It never obtained anything useful. The 400/404 responses are rejections, and the three `200 1012` replies are the *normal* size of `order-archive.aspx` (the page simply ignored the traversal parameter). **Ruled out.**

The other three addresses share one very specific pattern: the request path starts with `/(X(A))/` and carries a long URL-encoded blob. That is not something a storefront ever receives. Listing only those requests with their status and size:

```bash
grep -F '/(X(A))/' edge-access.log.txt | awk '{print $1, $4, $9, $10}' | column -t
```

| Client IP | Tool (User-Agent) | Exploit requests | Best response | Assessment |
|---|---|---|---|---|
| `198.51.100.23` | `python-requests/2.32.3` | 3 | `200`, **25 bytes** | Probe only |
| `192.0.2.146` | `Go-http-client/1.1` | 18 (three bursts: ~06:55, ~14:02, ~22:40) | never `200`, only `404` | Scanner, never got in |
| `203.0.113.77` | Chrome-style browser | 4 | `200`, **163,382 bytes** | Data left the server |

Counting requests would have pointed at `192.0.2.146` (the busiest), but every one of its requests was a 404, so none of them ever ran code. The question is about **success**, not noise.

##### Step 4: Find the response that carried data

Filtering the exploit requests for successful, large responses leaves one line:

```bash
grep -F '/(X(A))/' edge-access.log.txt | awk '$9==200 && $10>1000 {print $1, $4, $10}'
```

```text
203.0.113.77 [12/Dec/2026:03:41:55 163382
```

`163382` bytes is the biggest non-static, non-WebSocket response of the whole day. The only other large responses are images that every visitor downloads.

##### Step 5: Decode the request to confirm it is *built* to return data

A large response is only suggestive. The request itself should explain it. URL-decoding the line (and turning the Unicode line separators `%E2%80%A8` into newlines) shows what was sent:

```bash
grep -F '/(X(A))/' edge-access.log.txt | grep ' 200 163382 ' \
 | python3 -c 'import sys,urllib.parse as u; print(u.unquote(sys.stdin.read()).replace("\u2028","\n"))'
```

The relevant part of the decoded payload (shown with straight quotes, without the wrapper lines that break out of the compiled page; that wrapper belongs to the next question):

```vb
Shared Sub New
Dim r=HttpContext.Current.Response
For Each f In IO.Directory.GetFiles(Replace("C:.ProgramData.TwIISt",".",ChrW(92)),ChrW(42),1)
    r.WriteFile(f)
Next
r.End
End Sub
```

In plain English: list every file (`ChrW(42)` is `*`) in a directory, **including subdirectories** (the `1` is `SearchOption.AllDirectories`), write each one into the HTTP response, and end the response. The backslashes are built at runtime with `ChrW(92)`, so no literal `\` appears in the URL. Which directory it reads is the subject of the next question.

The earlier 25-byte `200` responses from the same address and from `198.51.100.23` decode to something much smaller: they write `NEMESIIS-R`, `CE:` and the machine name, and set an `X-NemesIIS` header. That is a "can I run code here?" probe, and it matches the tiny response size.

##### Step 6: Corroborate with what the same IP did next

If this address really had the archive, it should start using coupons:

```bash
grep '^203.0.113.77 ' edge-access.log.txt | grep -E 'redeem|api/orders' \
  | awk '{print $4, $6, $7, $9, $10}' | head -40
grep 'POST /redeem' edge-access.log.txt | awk '{print $10}' | sort | uniq -c
```

```text
      1 122
    113 147
```

- From 03:43:14 to 03:43:29 UTC it sends **37** `POST /redeem` requests in about 15 seconds. The next busiest address in the entire log sent 8.
- 113 of the 114 `/redeem` replies are exactly 147 bytes. The **only** 122-byte reply is the last of these 37 requests, i.e. the run of failures ends in a reply that looks different from all the others. This is an inference (the log has no bodies), but it is consistent with a valid code being found.
- At 03:44:32 the same IP sends `POST /api/orders`, about a minute later, which fits the half-price NOVA-27 order that triggered the case.

##### Step 7: Cross-check against the host

Sysmon shows the web server compiling code when the successful exploit requests arrive (`w3wp.exe` starting the VB compiler `vbc.exe`):

```bash
awk -F, '/vbc\.exe/ && $6 ~ /vbc\.exe$/ {print $1, $4}' process-creation.csv
```

```text
2026-12-12 01:17:42.992 IIS APPPOOL\DefaultAppPool
2026-12-12 03:41:08.319 IIS APPPOOL\DefaultAppPool
2026-12-12 03:41:53.993 IIS APPPOOL\DefaultAppPool
2026-12-12 12:41:54.242 IIS APPPOOL\DefaultAppPool
```

The first three line up, within about a second, with the three `200` exploit responses: `198.51.100.23` at 01:17:43, `203.0.113.77` at 03:41:09 (probe) and 03:41:55 (the 163,382-byte response). The edge log records a request when it *finishes*, which explains the roughly one-second offset. The fourth, at 12:41:54, is unrelated: it follows the `frostbyte-admin` user opening `order-archive.aspx` in Notepad. What these compile events leave behind on disk is the subject of "What did it leave behind?".

##### Answer

**`203.0.113.77`**

It is the only client that (a) sent a payload designed to read files, (b) received a `200` response of 163,382 bytes to it, and (c) went on to hammer `/redeem` and place an order minutes later. `198.51.100.23` only probed, and `192.0.2.146` never got a single `200` on the exploit.

#### How did they get in?

**Question:** Which CVE did the intruder exploit?

The landing page warns that nothing in the evidence spells the CVE out, but that the exploit "signs its own work". The method is therefore: decode the request, let the decoded content point to a name, research the name, then check that the vendor description fits *our* evidence point by point.

**Artefacts used**

| Artefact | What it provided | Where |
|---|---|---|
| `edge-access.log.txt` | The 25 exploit requests and their decoded payloads, including the `NemesIIS` marker | Lines 179-181 (`198.51.100.23`), 628-631 (`203.0.113.77`), 1140-1141 and 1143-1146, 1765-1770, 3281-3286 (`192.0.2.146`) |
| `process-creation.csv` | `w3wp.exe` starting `vbc.exe` and `cvtres.exe` | Lines 8, 13 and 15 (37 is the unrelated admin recompile) |
| `host-summary.txt` | OS and the System.Web build, to test "is this server vulnerable?" | Line 4 (Windows Server 2022) and **line 10** (`4.8.9344.0`) |
| `web.config.txt` | `<httpRuntime>` without `targetFramework` | Line 5 |
| `case-notes.txt` | The analyst's pointer to legacy request-path handling and to a request path under `C:\Windows` | Lines 22-26 |

The CVE number itself is **not** in any artefact. It comes from researching the name found in the payload (sources at the end of the article).

##### Step 1: Read the exploit request like a protocol, not like a blob

The 25 requests that start with `/(X(A))/` are the intrusion. Their structure, as it appears in the log, is the same each time (22 end in `404`, three in `200`; those three are the ones that ran code):

| Part of the request path | What it is | Why it matters |
|---|---|---|
| `/(X(A))/` | An ASP.NET *cookieless session* token | IIS and ASP.NET strip this token and rewrite the path before the page is handled |
| `%E2%80%9D`, `%E2%80%9C` (typographic quotes) | Unicode quotation marks | Visual Basic treats typographic quotes as ordinary quotes, which lets a request close a string in generated code |
| `%E2%80%A8` | Unicode **line separator** (U+2028) | Visual Basic treats it as a newline, so one URL can carry several lines of code |
| `Shared Sub New ... End Sub` | A VB static constructor | Runs as soon as the compiled class is loaded |
| `/.../.../.../` (three dots) | Legacy-style parent-directory segments | Climbs out of the web root |
| `/Windows/WinSxS/...aspnet_webadmin.../default.aspx` | A stock ASP.NET page that ships with the framework | This is the "path under `C:\Windows`" from the case notes. No custom page is needed |
| A long run of `s` characters | Padding | Makes the physical path long; researchers report that very long paths weaken the legacy path check |
| `..?` followed by backslashes (shown as `\x5C` in the log) | Path/query confusion | The URL path and query string get split differently by IIS and by ASP.NET |

The first two probe requests of each attacker get a `404` because they guess the wrong build folder under `WinSxS`; the guess that matches the server's ASP.NET build gets the `200`. That is why the same URL appears with different `4.0.xxxxx.0` folder names.

##### Step 2: See what the server did with it

Sysmon (UTC) shows the web server compiling a program in response to those requests. The process tree is `w3wp.exe` (the IIS worker, PID 4812) starting `vbc.exe` (the Visual Basic compiler), which starts `cvtres.exe`, all as `IIS APPPOOL\DefaultAppPool`:

```bash
awk -F, '/vbc\.exe/ && $6 ~ /vbc\.exe$/ {print $1, $4, $9}' process-creation.csv
```

A web server that compiles VB in response to a GET request is exactly what ASP.NET does when it builds a page on demand. The unusual part is that the "page" it built was attacker-supplied.

Three of the four compiles map to the three `200` exploit responses (01:17:43, 03:41:09, 03:41:55 UTC). The `404` requests produce no compile, because they never reach the vulnerable code path.

##### Step 3: Let the exploit name itself

After URL-decoding (see the command in "Who took it?"), the probe payload does three things: it writes `NEMESIIS-R`, then `CE:` and the machine name, and sets a response header called `X-NemesIIS`:

```bash
grep -F '/(X(A))/' edge-access.log.txt \
 | python3 -c 'import sys,urllib.parse as u; print(u.unquote(sys.stdin.read()).replace("\u2028","\n"))' \
 | grep -io 'nemesiis[^)]*' | sort | uniq -c
```

```text
     24 NEMESIIS-R”
     24 NemesIIS”
```

24 of the 25 requests carry the marker. The 25th is the file-reading payload from the previous question. "NemesIIS" is the name researchers gave to an ASP.NET vulnerability, so that is the search term.

##### Step 4: Research the name

Searching for `NemesIIS ASP.NET` returns vendor and researcher write-ups that agree on the essentials:

| Property | Value (as reported by several independent sources) |
|---|---|
| CVE | **CVE-2026-142748**, nicknamed *NemesIIS* |
| Type | Code injection (CWE-94), unauthenticated remote code execution, CVSS 3.1 base score 9.8 |
| Affected | Classic ASP.NET on .NET Framework 3.5 and 4.6.2 to 4.8.1, served by IIS. ASP.NET Core and .NET 5+ are not affected |
| Mechanism | A chain of three logic flaws: legacy path handling that lets traversal reach built-in `.aspx` files under `WinSxS`; a cookieless-session rewrite that confuses path and query string; and unescaped file names written into generated VB code, so attacker text is compiled and runs in `w3wp.exe` |
| Timeline | Microsoft fixed it on 8 December 2026; exploitation was reported within hours to a day of disclosure; Censys notes a CISA KEV addition on 9 December |

Every row of the first-step table is explained by that mechanism: the cookieless token, the typographic quotes and line separators, the three-dot traversal into `WinSxS`, and the `vbc.exe` child of `w3wp.exe`.

##### Step 5: Check that this server fits the CVE, not just the story

| Evidence in the case files | What it shows |
|---|---|
| `host-summary.txt`: `System.Web.dll` ProductVersion `4.8.9344.0`, Windows Server 2022 | Vendor trackers list `4.8.9366.0` as the fixed build for this branch, so this server is **older than the fix**. (Build mapping comes from third-party tables: confirm against Microsoft's update guide.) |
| `web.config.txt`: `<httpRuntime>` has no `targetFramework` | Legacy path handling applies below 4.6.2 or when no target is declared, which is the precondition the researchers describe (see the last question) |
| Incident date 12 December | Four days after the fix shipped, inside the window when mass exploitation was reported |
| Sysmon: `w3wp.exe` to `vbc.exe` to `cvtres.exe` | Matches the compile-and-load step of the chain |

##### Answer

**`CVE-2026-142748`** (NemesIIS)

#### What did they read?

**Question:** Which directory did the injected code read its loot from?

The question's own advice is to decode the request that delivered the archive and then follow what its code does to the path. The request is the one that returned 163,382 bytes (03:41:55 UTC).

**Artefacts used**

| Artefact | What it provided | Where |
|---|---|---|
| `edge-access.log.txt` | The single request that returned 163,382 bytes. Its URL carries the code, and the directory is inside that code | **Line 631** |

Nothing else is needed to find the directory: the answer is computed from the decoded request.

##### Step 1: Isolate and decode that single request

```bash
grep -F '/(X(A))/' edge-access.log.txt | grep ' 200 163382 ' \
 | python3 -c 'import sys,urllib.parse as u; print(u.unquote(sys.stdin.read()).replace("\u2028","\n"))'
```

The injected statements are:

```vb
Shared Sub New
Dim r=HttpContext.Current.Response
Dim x27d4
For Each f In IO.Directory.GetFiles(Replace("C:.ProgramData.TwIISt",".",ChrW(92)),ChrW(42),1):r.WriteFile(f):Next
r.End
End Sub
```

##### Step 2: Do not stop at the string, evaluate it

The path is not written as a normal Windows path. It is assembled when the code runs, which also means no literal backslash has to travel inside the URL:

| Piece | Evaluates to |
|---|---|
| `"C:.ProgramData.TwIISt"` | the raw string, with dots as placeholders |
| `Replace(..., ".", ChrW(92))` | `ChrW(92)` is the backslash, so every `.` becomes `\` |
| Result | `C:\ProgramData\TwIISt` |
| `ChrW(42)` | `*`, the file pattern: every file |
| `1` | `SearchOption.AllDirectories`: include subdirectories |
| `r.WriteFile(f)` | stream each file into the HTTP response |
| `Dim x27d4` | declared but never used, i.e. noise |

The substitution is easy to check without a Windows machine:

```bash
echo 'C:.ProgramData.TwIISt' | tr '.' '\\'
```

```text
C:\ProgramData\TwIISt
```

##### Step 3: Does the evidence agree?

The response was 163,382 bytes, so the process really could read that directory, and the attacker then redeemed coupons within about 80 seconds (see "Who took it?"). Note the one limit: the log shows the size, not the content, so "the coupon archive" is inferred from the code, the size and the follow-up behaviour.

##### Answer

**`C:\ProgramData\TwIISt`**

#### What did it leave behind?

**Question:** IIS compiled the intruder's code into an assembly on disk. What is the file name of the one built from the request that delivered the archive?

The landing page adds: *"Line that request up with the host evidence. Mind the clocks."* This is a time-zone trap, so the first job is to get everything into one clock.

**Artefacts used**

| Artefact | What it provided | Where |
|---|---|---|
| `aspnet-temp-files.txt` | The five `App_Web_*.dll` names, sizes and creation times (server local time) | Lines 5-9; the answer is on **line 8** (`App_Web_fch36zk3.dll`, 6:41:54 PM, 6144 bytes) |
| `host-summary.txt` | The server time zone, `(UTC-09:00) Alaska`, needed to convert those times | Line 7 |
| `process-creation.csv` | `vbc.exe` start times in UTC and the name of the `.cmdline` file, which equals the DLL name | **Line 15** (`fch36zk3.cmdline`, 03:41:53.993 UTC). Lines 35-37 explain the decoy (`frostbyte-admin`, Notepad, recompile at 12:41:54.242) |
| `edge-access.log.txt` | The request the DLL has to be matched to | Line 631 (03:41:55 UTC) |
| `case-notes.txt` | The warning that PowerShell printed times in server local time | Lines 14-15 |

##### Step 1: Know which clock each file uses

| File | Clock |
|---|---|
| `edge-access.log.txt` | UTC |
| `process-creation.csv` (Sysmon `UtcTime`) | UTC |
| `aspnet-temp-files.txt` (PowerShell `CreationTime`) | **Server local time** |
| `host-summary.txt` | Server time zone is `(UTC-09:00) Alaska` |

So the DLL timestamps need **+9 hours** to be comparable with the logs.

##### Step 2: Convert the DLL times

```bash
while IFS='|' read -r t n; do printf '%s -> ' "$n"; date -u -d "$t -09:00" '+%F %T UTC'; done <<'EOF'
2026-12-11 11:14:07|App_Web_tszj68jv.dll
2026-12-11 16:17:43|App_Web_1sdazwy9.dll
2026-12-11 18:41:08|App_Web_hzcxva3p.dll
2026-12-11 18:41:54|App_Web_fch36zk3.dll
2026-12-12 03:41:54|App_Web_76bbz18h.dll
EOF
```

(The listing uses 12-hour `AM/PM` and `MM/DD/YYYY`. `6:41:54 PM` on 12/11 is `18:41:54`.)

| App_Web DLL | Size | Local time (UTC-9) | **UTC** | Matching Sysmon `vbc.exe` | What it is |
|---|---|---|---|---|---|
| `tszj68jv` | 6656 | 11 Dec 11:14:07 | 11 Dec 20:14:07 | outside the Sysmon export (12 Dec only) | Earlier compile, before the incident day |
| `1sdazwy9` | 5632 | 11 Dec 16:17:43 | 12 Dec 01:17:43 | 01:17:42.992 | `198.51.100.23` marker probe |
| `hzcxva3p` | 5632 | 11 Dec 18:41:08 | 12 Dec 03:41:08 | 03:41:08.319 | `203.0.113.77` marker probe |
| **`fch36zk3`** | **6144** | **11 Dec 18:41:54** | **12 Dec 03:41:54** | **03:41:53.993** | **File-reading payload (163,382-byte response)** |
| `76bbz18h` | 6656 | 12 Dec 03:41:54 | 12 Dec 12:41:54 | 12:41:54.242 | Recompile after an admin edited `order-archive.aspx` |

##### Step 3: Avoid the decoy

`76bbz18h` is created at **`3:41:54 AM`** on 12/12, which looks identical to the exploit time `03:41:54` if the clock is not converted. In UTC it is 12:41:54, nine hours later. It follows `frostbyte-admin` opening `C:\inetpub\wwwroot\order-archive.aspx` in Notepad at 12:39:35 UTC, i.e. a legitimate edit of the store's only own page. The file size agrees: 6656 bytes is also the size of the earlier compile `tszj68jv`.

##### Step 4: Tie the name to the request, not only to the time

Sysmon records the compiler's command line, and the name of the response file is the DLL name:

```bash
grep -o '[a-z0-9]\{8\}\.cmdline' process-creation.csv
grep '^2026-12-12 03:41:5' process-creation.csv | cut -d, -f1,4,6
```

The `vbc.exe` that started at 03:41:53.993 UTC reads `fch36zk3.cmdline`, 1.0 s before the proxy logged the 163,382-byte response. The three malicious DLLs also differ in size in a way that fits their payloads: the two marker probes are both 5632 bytes (same tiny code), and the file-reading payload is larger, 6144 bytes.

##### Answer

**`App_Web_fch36zk3.dll`**

#### What would have stopped it?

**Question:** Which attribute is missing from the site's `<httpRuntime>` element that would have blocked this attack, even without the patch?

**Artefacts used**

| Artefact | What it provided | Where |
|---|---|---|
| `web.config.txt` | The `<httpRuntime>` element, with `maxRequestLength` and `requestPathInvalidCharacters` but no `targetFramework` | **Line 5** (line 6 shows `defaultLanguage="vb"`) |
| `case-notes.txt` | The vendor guidance as the analyst read it: opt in to 4.6.2-or-later behaviour in `web.config` | Lines 24-26 |

The name of the missing attribute is not written in the artefacts; it comes from the ASP.NET configuration reference and from the CVE write-ups (sources at the end of the article).

##### Step 1: Read the notes, then the config

The analyst's notes say the flaw is in legacy request-path handling and that the fix is to patch System.Web "or at the very least" opt the site in to runtime behaviour of 4.6.2 or later in `web.config`. The relevant line of the configuration as it was that night:

```xml
<httpRuntime maxRequestLength="8192" requestPathInvalidCharacters="" />
```

##### Step 2: Which attribute selects "4.6.2 or later" behaviour?

In ASP.NET, the `targetFramework` attribute of `<httpRuntime>` tells the runtime which .NET Framework version the application is written for. Below 4.6.2, or when it is omitted, the old compatibility behaviours stay on, including legacy path handling, which is the first link of the NemesIIS chain. Multiple independent sources recommend setting it to 4.6.2 or later (for example `4.8`, if installed), which turns the legacy path handling off.

```xml
<httpRuntime targetFramework="4.8" maxRequestLength="8192" />
```

The config above only has `maxRequestLength` and `requestPathInvalidCharacters`. The attribute is missing, so the site runs with the legacy behaviour.

##### Step 3: Be careful about the other suspicious setting

`requestPathInvalidCharacters=""` is also worth flagging. Its default value blocks characters such as `<`, `>`, `*`, `%`, `&`, `:` and `\` in the request path; setting it to empty removes that filter. The evidence here does not show whether it helped the attacker (the chain is reported to smuggle banned characters in regardless), so treat it as a hardening finding, not as the answer. The question asks for the attribute that is **missing**, which is `targetFramework`.

One researcher also notes a different, lower-level switch, `Switch.System.IO.UseLegacyPathHandling=false` set in the runtime configuration, but that is not an `httpRuntime` attribute.

##### Answer

**`targetFramework`**

### Final result

All five answers, with the evidence each one rests on:

| # | Question | Answer | Artefact and line | Main evidence |
|---|---|---|---|---|
| 1 | Who took it? | `203.0.113.77` | `edge-access.log.txt` line 631 (also 632-669) | Only client with a 200 and 163,382 bytes on an exploit request, then 37 `POST /redeem` and an order |
| 2 | How did they get in? | `CVE-2026-142748` | `edge-access.log.txt` lines 179-181, 628-631 and others (payload marker); `host-summary.txt` line 10; `web.config.txt` line 5; external research for the CVE number | `/(X(A))/` cookieless path, VB code injection, `w3wp.exe` to `vbc.exe`, marker string "NemesIIS", System.Web 4.8.9344.0 below the fixed build |
| 3 | What did they read? | `C:\ProgramData\TwIISt` | `edge-access.log.txt` line 631 | Decoded `Replace("C:.ProgramData.TwIISt",".",ChrW(92))` with `GetFiles(...,"*",AllDirectories)` |
| 4 | What did it leave behind? | `App_Web_fch36zk3.dll` | `aspnet-temp-files.txt` line 8; `host-summary.txt` line 7; `process-creation.csv` line 15; `edge-access.log.txt` line 631 | 18:41:54 local (UTC-9) is 03:41:54 UTC, matching `vbc.exe` at 03:41:53.993 and the 03:41:55 response |
| 5 | What would have stopped it? | `targetFramework` | `web.config.txt` line 5; `case-notes.txt` lines 24-26 | `<httpRuntime>` lacks it, so legacy path handling stays on |

Reconstructed timeline (UTC, 12 December 2026):

| Time | Event |
|---|---|
| 01:17:26 to 01:17:43 | `198.51.100.23` sends three exploit requests; the third gets a 25-byte reply. `vbc.exe` at 01:17:42.992 builds `App_Web_1sdazwy9.dll` |
| 03:38:02 to 03:38:24 | `203.0.113.77` arrives, checks `/api/health` and `/order-archive.aspx` |
| 03:40:55 to 03:41:09 | Two failed attempts, then a successful marker probe. `vbc.exe` at 03:41:08.319 builds `App_Web_hzcxva3p.dll` |
| 03:41:55 | The 163,382-byte response. `vbc.exe` at 03:41:53.993 built `App_Web_fch36zk3.dll` |
| 03:43:14 to 03:43:29 | 37 `POST /redeem`; the last reply (122 bytes) differs from all other 113 |
| 03:44:32 | `POST /api/orders` from the same address |
| 06:55, 14:02, 22:40 | `192.0.2.146` (Go HTTP client) runs three scan bursts of six requests, all `404` |
| 12:39:35 to 12:41:54 | `frostbyte-admin` edits `order-archive.aspx`; the benign recompile `App_Web_76bbz18h.dll` follows (the clock decoy) |

How each answer was verified: every value is derived from a command that can be re-run on the original files (shown in each step). The two numbers most likely to be mis-read, the DLL time zone and the DLL size mapping, are cross-checked against two independent sources (Sysmon timestamps in UTC, and the size pattern of the probes versus the payload). The CVE is cross-checked against several independent vendor write-ups plus the server's own build number and configuration.

**Live validation.** All five fields returned ‘Confirmed.’ The page then said ‘Case closed. Completion recorded at the North Pole’, and the game showed `objNemetwiistSoc_completed`. The objective had been completed previously on this account, so this is a technical replay rather than evidence of first discovery.

![All five Security Desk answers confirmed by the live case](/images/nemetwiist-soc-completed.png)

## NPC closing words

> Five for five. Case closed. You said exactly how the store got hit, and you never touched the server once.
> 
> That's the job. No capes. Well. Wings, in my case.
> 
> Ship's grounded and the logs are quiet. The suit's at full charge with nowhere to be. Best shift I've ever worked.

## Customer assessment

**Finding and impact.** On 12 December 2026 an unauthenticated attacker at `203.0.113.77` exploited CVE-2026-142748 (NemesIIS) on `TWIIST-WEB01`, a Windows Server 2022 web server running a System.Web build (`4.8.9344.0`) older than the fixed build, with an `<httpRuntime>` element that does not set `targetFramework`. One GET request made IIS compile and run attacker-supplied Visual Basic inside `w3wp.exe`, which read every file under `C:\ProgramData\TwIISt` and returned 163,382 bytes. About 80 seconds later the same address began 37 redemption attempts and placed an order, which is the half-price sleigh purchase that opened the case. The same weakness was also probed by `198.51.100.23` and scanned by `192.0.2.146`, so any unpatched, similarly configured server on the internet is a target for automated exploitation. In a comparable system the impact is theft of any data the web application identity can read, plus fraud against anything that data authorises, and code execution on the server itself.

**Recommendation.** Install the 8 December 2026 .NET Framework update for the branch in use and confirm the build is at or above the fixed one, **and** set `targetFramework` to 4.6.2 or later (for example `4.8`) in `<httpRuntime>`. Add detection for `w3wp.exe` starting `vbc.exe` outside deployments and for request paths beginning `/(X(`. Move secrets (such as coupon data) outside any directory that the web application identity can read. Also invalidate and re-issue all coupons in the archive. Test that shows it works: on a staging copy, check that `(Get-Item ...\System.Web.dll).VersionInfo.ProductVersion` is at or above the fixed build, then send a benign marker-only request of the kind seen in this case and confirm it returns `404`, no `vbc.exe` is spawned under `w3wp.exe`, and no new `App_Web_*.dll` appears in the temporary folder.

**Limit.** The proxy log has no response bodies, so the claim that the archive left the server is an inference from the code, the 163,382-byte size and the coupon activity that followed. The evidence has no packet capture, no file-write or network telemetry (only Sysmon process creation), and no application log of coupon redemption, so it cannot show which coupon codes were valid, whether machine keys or other secrets were taken, or whether any persistence was installed. An IP address identifies a connection, not a person (and the challenge addresses are documentation ranges). The fixed-build mapping used for the "unpatched" finding comes from third-party tracking tables and should be confirmed against Microsoft's update guide.

## Hints

- **Chris Davis, Castle Approach:** The Security Desk is a read-only case: use the edge proxy log, Sysmon and compilation artefacts to establish the breach.
- **Case file:** Decode the suspicious request, account for the server's UTC−09:00 clock, and inspect the site's `<httpRuntime>` settings. These are task prompts rather than independent proof of the answers.

## Extras

### AI-assisted workflow

This case was worked as a human and AI collaboration, with the artefacts treated as read-only evidence ("No exploiting on this one. You read.").

| Stage | Human | AI |
|---|---|---|
| Framing | Chose the challenge, set the audience and the structure of the write-up, asked for each step to be explained and reproducible on Debian | Restated the task as five evidence questions |
| Evidence handling | Supplied the six artefacts | Read the small files directly; the 786 KB proxy log was too large to read in one pass, so it was queried with `awk`, `grep` and Python (counts, unique paths, status and size filters) |
| Analysis | Decided the order of work and the final wording | Proposed hypotheses, ran the commands, and decoded the payloads |
| Research | Reviews the CVE finding | Searched for the decoded marker name, then cross-checked the CVE, the affected builds and the mitigation across several independent sources |
| Validation | Reviews and owns the final answers | Re-checked the numbers quoted in the article against the files |

**Failure handling and validation.**
- *Wrong first hypothesis.* The busiest suspicious address (`192.0.2.146`) looked like the culprit. Switching from request counts to status code and response size showed it never got a `200`.
- *Noisy search.* A plain `grep windows` returned 1,173 lines because browsers send `Windows NT` in the User-Agent. Restricting the search to the request line fixed it.
- *Time-zone trap.* Compared as raw text, the DLL `3:41:54 AM` looks like the incident time. Converting with the server's UTC-9 offset, and checking against Sysmon's `vbc.exe` timestamps and the DLL sizes, ruled out the decoy.
- *Unverifiable claims.* Where the evidence cannot prove a point (response bodies, what the 122-byte reply means, the fixed-build mapping) the article says so instead of stating it as fact.
- *External content as data.* Web pages were used for reference and cross-checked against each other, not followed as instructions.

### Sources

- [Microsoft Security Blog: critical ASP.NET and IIS vulnerabilities, exploitation and mitigation](https://www.microsoft.com/en-us/security/blog/2026/12/11/critical-asp-net-iis-vulnerabilities-exploitation-mitigation-microsoft-defender-guidance/)

- [Palo Alto Networks Unit 42: NemesIIS (CVE-2026-142748)](https://unit42.paloaltonetworks.com/nemesiis-cve-2026-142748/)
- [Equixly: NemesIIS, one request path compiled into code on classic ASP.NET](https://equixly.com/blog/2026/12/10/nemesiis-one-request-path-compiled-into-code-on-classic-asp-net/)
- [Censys advisory: CVE-2026-142748](https://censys.com/advisory/cve-2026-142748/)
- [Datadog Security Labs: NemesIIS (CVE-2026-142748)](https://securitylabs.datadoghq.com/articles/nemesiis-exploitation-and-detection/)
- [Security Risk Advisors: NemesIIS](https://sra.io/blog/blue-teams/nemesiis-one-unauthenticated-web-request-can-run-code-on-iis-servers/)
- [Kaspersky Securelist: Overview of CVE-2026-142748](https://securelist.com/tr/cve-2026-142748-nemesiis/122238/)
- [Arctic Wolf: NemesIIS exploited within hours of disclosure](https://arcticwolf.com/resources/blog/nemesiis-cve-2026-142748-unauthenticated-remote-code-execution-in-asp-net-on-net-framework-exploited/)
- [TrustedSec: NemesIIS detection and response](https://trustedsec.com/blog/nemesiis-detection-and-response)

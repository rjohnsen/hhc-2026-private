+++
title = '3D Printer'
date = 2026-11-30T10:34:41+01:00
draft = false
weight = 17
description = 'Recovering both HomeForge administrator factors from a diagnostic USB capture and stopping a compromised print farm.'
summary = 'Keyboard and printer telemetry in one maintenance capture defeated the intended separation between a password and a model-derived second factor.'
tags = ['HHC2026']
categories = ['Challenge']
showTableOfContents = true
showReadingTime = true
+++

{{< katex >}}

![Piney Sappington](/characters/3d-printer-pineysappington.png)

## Objective

| Difficulty | Description |
| ---------- | ----------- |
| 4/5 | Help Piney Sappington in the Subterranean Chamber stop a print farm that won't stop printing. Its admin panel is locked behind two-factor, and the emergency stop is behind that. |

## NPC mission statement

> Psst! Over here. Piney Sappington. Keep your voice down... the printers can hear you. Probably.
>
> This is the HomeForge print farm. It prints day and night, and nobody will tell me what. That's the juiciest kind of secret.
>
> The dashboard says five printers. Five! But I've heard whispers there's more to this fleet than it's letting on.
>
> Find out what it's hiding, then hit the big red emergency stop. And tell me everything after. Mum's the word, of course.

## Solution

This challenge combines web reconnaissance, firmware triage, USB packet analysis, HID decoding and G-code visualisation. The individual clues are not especially useful on their own. The solution appears when they are treated as observations from the same system and followed in sequence.

The analysis below uses `curl`, `jq`, `file`, `strings`, Wireshark/TShark, Python 3 and Matplotlib. Wireshark is sufficient for inspecting the capture manually; TShark makes the extraction reproducible from the command line. Every filter and script operates on the downloaded `MFA.pcapng`, so the credential and MFA findings can be reproduced without relying on screenshots alone.

### Initial observations

The HomeForge landing page presents an industrial print cluster. Four ordinary printers are actively printing, while a fifth device named `MFA` is stalled.

![HomeForge reports four printers and one MFA device](/images/3d-printer-1.png)

That distinction matters. MFA is presented as if it were another printer, but its name and location in the Security Operations Center suggest that it serves an authentication function. The first working hypothesis was therefore:

> The MFA device may contain, display or print the second factor required by the administrator interface.

The navigation exposed three immediate areas for investigation:

| Route | Observation | Initial value |
| ----- | ----------- | ------------- |
| `/changelog` | Firmware history and download links | Possible source disclosure or embedded secrets |
| `/maintenance` | Printer controls and diagnostic captures | Potential access to device telemetry |
| `/admin` | Username and password form | Confirms that credentials are the first factor |

The administrator page did not disclose whether the second factor was a TOTP, a recovery code or something device-specific.

![The first administrator authentication stage](/images/3d-printer-7.png)

The task was therefore not simply to guess a password. I needed to identify the system's hidden component, recover the first authentication factor, determine how the second factor was generated, and preserve enough evidence to reproduce both findings.

### Mapping the exposed application

I began with the routes linked from the user interface and the JSON endpoint used to populate the device list:

```console
$ curl -s https://printer.2026.holidayhackchallenge.com/api/devicelist | jq
{
  "devices": [
    "Printer1",
    "Printer2",
    "Printer3",
    "Printer4",
    "MFA",
    "Maintenance"
  ]
}
```

The response contained the five visible entries, but also a device named `Maintenance`. This was the additional fleet member hinted at by Piney. Querying its feed metadata led to a video that was not linked from the normal dashboard:

```console
$ curl -s https://printer.2026.holidayhackchallenge.com/api/feed/Maintenance | jq
{
  "device": "Maintenance",
  "feed": "/static/Maintenance.mp4"
}
```

The important point is not merely that another endpoint existed. The API and the rendered dashboard exposed different views of the same inventory. The API response was therefore the stronger source for determining how many devices the application actually knew about.

Reviewing `Maintenance.mp4` revealed credentials displayed in the recording:

![Maintenance credentials exposed in the hidden video feed](/images/3d-printer-2.png)

```yaml
Username: maintenance
Password: t3T9cBZ8X7vmh3JP
```

These credentials authenticated to `/maintenance`. They did not grant administrator access, but they changed the maintenance page from a reconnaissance target into an evidence source.

### Firmware triage

The changelog listed firmware versions 1.1.9, 1.2.2 and 1.2.4. The current 1.2.4 ARM image was downloadable, so I performed a quick strings-oriented triage before committing to deeper reverse engineering:

```console
$ file firmware_arm.1.2.4.bin
firmware_arm.1.2.4.bin: ELF 32-bit LSB executable, ARM, EABI5 ...

$ strings -a firmware_arm.1.2.4.bin | grep -Ei \
  'admin|password|secret|printer|maintenance|api/'
```

The binary contained useful route and configuration strings, including `/api/devicelist`, references to `Printer-A` and `Printer-B`, and values such as `OrbitalWorkshopWiFi` and `SuperSecret123`. None of those values authenticated to the administrator interface.

This was a useful negative result. Strings in a firmware image establish that the values are present in the binary; they do not establish that the web application uses them as current credentials. The exposed API and maintenance feed produced stronger, directly testable evidence, so I returned to the live application rather than treating an interesting firmware string as the solution.

### Acquiring the USB diagnostic capture

After maintenance authentication, the application listed the five managed devices and offered a USB diagnostic capture for each one.

![Maintenance Center with the printer diagnostic links](/images/3d-printer-3.png)

The candidate paths were predictable:

```text
/net/Printer1.zip
/net/Printer2.zip
/net/Printer3.zip
/net/Printer4.zip
/net/MFA.zip
```

The four ordinary printer captures were unavailable. `MFA.zip`, however, downloaded successfully:

```console
$ curl -O https://printer.2026.holidayhackchallenge.com/net/MFA.zip
$ unzip -l MFA.zip
Archive:  MFA.zip
  Length      Date    Time    Name
---------  ---------- -----   ----
 26255080  2026-05-21 23:50   MFA.pcapng

$ unzip MFA.zip
Archive:  MFA.zip
  inflating: MFA.pcapng
```

The archive provided a packet capture rather than a ready-made authentication code. The next question was therefore what kinds of USB traffic it contained.

### Profiling the USB traffic

I first enumerated USB endpoint addresses and transfer directions instead of searching blindly through individual packets:

```console
$ tshark -r MFA.pcapng \
    -Y 'usb.endpoint_address' \
    -T fields -e usb.endpoint_address \
  | sort | uniq -c | sort -nr
```

The same check can be performed in Wireshark by opening **Statistics → Endpoints → USB** and then filtering one endpoint at a time. The most useful display filters were:

```text
usb.endpoint_address == 0x81
usb.endpoint_address == 0x85
usb.endpoint_address == 0x02
usb.endpoint_address == 0x86
```

USB endpoint addresses also encode direction. Bit 7 is set for device-to-host traffic, which explains the `0x8x` addresses. It is clear for `0x81` and `0x85`, while `0x02` is host-to-device. Direction alone does not identify the protocol, so I also inspected payload shape and content: endpoint `0x81` carried fixed-size keyboard reports, `0x85` carried pointer-like reports, and `0x02` decoded as printable G-code.

Inspection of the endpoint traffic produced the following source profile:

| Endpoint | Direction | Observed data | Assessment |
| -------- | --------- | ------------- | ---------- |
| `0x81` | Device to host | Eight-byte HID reports | USB keyboard |
| `0x85` | Device to host | Pointer reports | USB mouse |
| `0x02` | Host to device | ASCII `G0`, `G1`, `G92` and `M` commands | G-code sent to a printer |
| `0x86` | Device to host | Textual acknowledgements and status | Printer responses |

Two independent evidence streams were now present in the same capture:

1. Keyboard reports could reveal what an operator typed.
2. Printer instructions could reveal what the MFA device produced.

This supported a more precise hypothesis: the keyboard stream might contain the administrator credentials, while the printed geometry might represent the second factor.

### Recovering the administrator credentials

USB HID keyboards do not transmit characters. They transmit reports containing modifier bits and usage IDs. For a standard boot-protocol keyboard, the report is eight bytes long:

| Byte | Meaning |
| ---- | ------- |
| 0 | Modifier bitmap, including Shift |
| 1 | Reserved |
| 2–7 | Up to six simultaneous key usage IDs |

I extracted the reports from endpoint `0x81`:

```console
$ tshark -r MFA.pcapng \
    -Y 'usb.endpoint_address == 0x81 && usb.capdata' \
    -T fields -e usb.capdata > keyboard.txt
```

In Wireshark, selecting one matching packet and expanding **USB URB → Leftover Capture Data** exposes the same bytes. A report such as `00:00:13:00:00:00:00:00` means that no modifier is active and usage ID `0x13` is pressed. Under the USB HID usage table, `0x13` maps to `p`. A following all-zero report releases the key. Repeating that conversion reconstructs the keystroke stream.

A small decoder mapped the usage IDs to keys, applied Shift when the modifier byte required it, ignored release reports, and handled Backspace by removing the previously decoded character:

```python
#!/usr/bin/env python3

KEYS = {
    **{i + 4: chr(ord("a") + i) for i in range(26)},
    30: "1", 31: "2", 32: "3", 33: "4", 34: "5",
    35: "6", 36: "7", 37: "8", 38: "9", 39: "0",
    40: "\n", 42: "<BACKSPACE>", 44: " ",
}

decoded = []
previous = set()

for line in open("keyboard.txt", encoding="ascii"):
    report = bytes.fromhex(line.strip().replace(":", ""))
    if len(report) != 8:
        continue

    shift = bool(report[0] & 0x22)
    pressed = {key for key in report[2:] if key}

    for key in pressed - previous:
        value = KEYS.get(key, "")
        if value == "<BACKSPACE>":
            if decoded:
                decoded.pop()
        elif shift:
            decoded.append(value.upper())
        else:
            decoded.append(value)

    previous = pressed

print("".join(decoded))
```

Handling Backspace was essential. The capture recorded an operator correcting input; a decoder that only concatenated visible keypresses would preserve both the mistake and the replacement, producing an invalid credential.

The decoder keeps a `previous` set for another reason: a key can remain present across several captured reports while it is held down. Decoding only usage IDs newly added to the report prevents one physical press from being emitted several times. The modifier mask `0x22` covers left and right Shift.

The corrected keyboard stream revealed:

```yaml
Username: printadmin
Password: p54sa2mvhlqgkxj1
```

These values passed the first stage at `/admin`. Successful authentication did not yet prove that the entire decoded stream was correct, but it independently validated the username and password at the system that consumed them.

### Extracting the G-code

The second evidence stream was endpoint `0x02`. Its payloads contained ordinary printer commands. They could be extracted with TShark and converted from hexadecimal to bytes:

```console
$ tshark -r MFA.pcapng \
    -Y 'usb.endpoint_address == 0x02 && usb.capdata' \
    -T fields -e usb.capdata > printer-payloads.txt

$ xxd -r -p printer-payloads.txt > printer-stream.bin
$ strings -a printer-stream.bin > MFA.gcode
```

`tshark` emits the payloads in packet order. `xxd -r -p` reverses the hexadecimal representation into the original byte stream, while `strings` removes non-printable framing data. Before plotting anything, I checked the result directly:

```console
$ grep -E '^(G0|G1|G92|M[0-9]+)' MFA.gcode | head
$ grep -Ec '^G1 ' MFA.gcode
```

This establishes that the file contains a sustained printer job rather than a few coincidental strings.

Representative commands looked like this:

```gcode
G92 E0
G1 X42.540 Y91.280 Z0.200 E0.0312
G1 X43.017 Y90.744 E0.0581
G1 X43.611 Y90.352 E0.0847
```

The relevant semantics are compact:

| Command or field | Meaning used in the reconstruction |
| ---------------- | ---------------------------------- |
| `G0` / `G1` | Move the tool head to a new position |
| `X`, `Y` | Position on the print bed |
| `Z` | Layer height |
| `E` | Extruder position |
| `G92 E0` | Reset the extruder coordinate |

A movement command does not necessarily draw part of the model. The head also travels between printed regions. I therefore rendered a line only when the X/Y position changed and the extruder value increased. This separated extrusion paths from non-printing travel moves.

The state tracking is necessary because G-code commonly omits coordinates that have not changed. A command containing only a new X value inherits the previous Y, Z and E values. `G92` is also handled separately because it changes the coordinate state without moving the print head. Treating either case incorrectly distorts the reconstructed geometry.

### Reconstructing the printed model

The following script tracks the current machine state, groups extrusion segments by Z layer and renders the geometry with Y inverted for normal screen coordinates:

```python
#!/usr/bin/env python3

import re
from collections import defaultdict
import matplotlib.pyplot as plt

position = {"X": 0.0, "Y": 0.0, "Z": 0.0, "E": 0.0}
layers = defaultdict(list)

for raw in open("MFA.gcode", encoding="utf-8", errors="ignore"):
    command = re.match(r"^(G0|G1|G92)\b", raw)
    if not command:
        continue

    values = {
        axis: float(value)
        for axis, value in re.findall(
            r"([XYZE])(-?(?:\d+(?:\.\d*)?|\.\d+))", raw
        )
    }

    if command.group(1) == "G92":
        position.update(values)
        continue

    target = position | values
    extruding = (
        "E" in values
        and target["E"] > position["E"]
        and (target["X"], target["Y"]) != (position["X"], position["Y"])
    )

    if extruding:
        layers[target["Z"]].append(
            (position["X"], position["Y"], target["X"], target["Y"])
        )

    position = target

for z, segments in sorted(layers.items()):
    alpha = 1.0 if z == max(layers) else 0.06
    for x1, y1, x2, y2 in segments:
        plt.plot((x1, x2), (-y1, -y2), color="black", alpha=alpha,
                 linewidth=0.35)

plt.axis("equal")
plt.axis("off")
plt.savefig("3d-printer-6.png", dpi=200, bbox_inches="tight")
```

The low-opacity lower layers retain the outline of the model, while the upper extrusion paths preserve the characters. The result is unambiguous:

![MFA code reconstructed from the captured G-code](/images/3d-printer-6.png)

```text
7694-3018
```

This is a useful distinction between extraction and interpretation. The packet capture did not contain an explicit field named `mfa_code`. It contained printer instructions. The code became visible only after the movement and extrusion semantics were reconstructed.

If the result appears mirrored or upside down, that does not invalidate the extraction. Printer coordinates use the machine's origin, while screen coordinates normally increase downwards on the Y axis. Inverting Y, rotating the plot or changing the viewing direction only changes presentation; the sequence of characters remains the same.

### Completing both authentication stages

The evidence now provided both required factors:

```yaml
Username: printadmin
Password: p54sa2mvhlqgkxj1
MFA code: 7694-3018
```

The username and password opened the MFA form. Submitting `7694-3018` opened the **Administrative Control Center**, where the emergency operation was exposed as a single red button.

The authentication sequence was:

1. Open `/admin` and submit `printadmin` with `p54sa2mvhlqgkxj1`.
2. Confirm that the application advances to `/admin/mfa`; this validates the first factor.
3. Submit `7694-3018` in the field named `code`.
4. Confirm that the browser reaches `/admin/dashboard`; this validates the second factor.
5. Submit the emergency-stop form to `/admin/shutdown`.

![The authenticated Administrative Control Center](/images/3d-printer-8.png)

Inspection of the form showed that the button issued a state-changing request:

```html
<form action="/admin/shutdown" method="POST">
  <button type="submit">EMERGENCY STOP</button>
</form>
```

I activated the emergency stop. The server returned:

```text
Emergency Stop Engaged
CLUSTER HALTED
All print operations have been terminated.
Shutdown authorized by rjohnsen.
```

### Final result

The print farm was stopped successfully. The result was verified at three separate boundaries:

| Boundary | Verification |
| -------- | ------------ |
| First factor | HomeForge accepted `printadmin` and the recovered password |
| Second factor | HomeForge accepted the G-code-derived value `7694-3018` |
| Objective | `/admin/shutdown` returned `CLUSTER HALTED` and named `rjohnsen` as the authorising user |

The core failure was not one isolated credential leak. A publicly reachable diagnostic workflow collected several trust domains into one USB capture. Keyboard telemetry exposed the first factor, while printer telemetry encoded the second factor. Once the hidden maintenance device supplied access to that capture, the separation intended by two-factor authentication no longer provided meaningful protection.

The investigation also illustrates a broader lesson: diagnostic data should be analysed according to what it can observe, not according to the label placed on the download. A file described as an MFA printer capture contained input from a keyboard, a mouse and a printer. The capture boundary was wider than the security boundary.

## Customer assessment

**Finding and impact.** One diagnostic capture crossed two intended authentication boundaries: keyboard activity revealed the administrator password and printer telemetry supplied the second factor. The shutdown response naming rjohnsen verifies the consequence in the simulated print farm. The central issue is the co-location and accessibility of both factors, not merely a weak password.

**Recommendation.** Restrict diagnostic capture to authorised maintenance sessions, minimise or redact credential-bearing telemetry, remove captures after use and rotate exposed credentials. Use an MFA method that is bound to the live administrator session rather than a reusable value recoverable from device output. Test that a user with diagnostic access cannot reconstruct either factor.

## NPC closing words

> Ooh! Every nozzle stopped at once! Listen to that quiet... that's the sound of a secret coming out.
>
> I peeked at the job queue. Antenna mounts. Power frames. Housings with little fins. Thousands of them.
>
> Nobody puts fins on something that's staying on the ground. I'm just saying. Quietly.
>
> And the MFA model had "Frost" stamped on the bottom. Somebody likes signing their work. You didn't hear it from me.
>
> The farm's stopped. I kept one of the finned thingies. For evidence. Don't tell anyone.

## Hints

These hints were recorded in the game badge. Each title opens its original record.

**[Read the Firmware](https://2026.holidayhackchallenge.com/badge?section=hint&id=hint3dPrinter1)** · *From Piney Sappington*

> The firmware behind a device often names APIs the dashboard never shows you. Pull it apart and read what it says about itself.


**[Watch and Listen](https://2026.holidayhackchallenge.com/badge?section=hint&id=hint3dPrinter2)** · *From Piney Sappington*

> A hidden device might have its own camera feed, and whatever passes over its wires can be captured. Between what you see and what you capture, a credential is bound to show up.
<!-- Optional: ## Extras -->

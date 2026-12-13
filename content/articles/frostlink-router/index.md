+++
title = 'FrostLink Router'
date = 2026-12-02T08:33:22+01:00
draft = false
weight = 21
description = 'Investigating a satellite relay through SPI flash acquisition, firmware reconstruction and offline FLNK traffic decryption.'
summary = 'From a simulated hardware extraction bench to an encrypted satellite beacon: a controlled firmware investigation with evidence at each step.'
tags = ['HHC2026']
categories = ['Challenge']
showTableOfContents = true
showReadingTime = true
+++

{{< katex >}}

![Tangle Coalbox](/characters/frostlink-router-tangelcoalbox.png)

## Objective

| Difficulty | Description |
| ---------- | ----------- |
| 4/5 | Tangle Coalbox is working a case on a strange router in the King's Chamber. Get inside it, find out what it's been broadcasting, and enter the flag in your badge. The router opens after five completed challenges and a full chat with Tangle. |

## NPC mission statement

> Name's Tangle Coalbox. I work cases. This one's a router: plain plastic box, nice and innocent, and it's lying to everybody in this chamber.
>
> The banner says "FrostLink Ground Router." So Jack's outfit keeps a box on the ground, too. And that antenna? Busiest witness I've ever met.
>
> Here's the thing, rookie. This case stays sealed until you've closed five others. Prove you can work a scene, then come back and we'll crack it.
>
> Once you're in, find out what that box has been saying all this time. Good hunting.

## Solution

### Initial observations

The objective is to find out what the router has been broadcasting. Getting access to the device is therefore a means to an end, not the end itself. I approached this as an investigation with three questions: what can I recover from the device, what does the recovered software tell me about its behaviour, and can I verify that behaviour at runtime?

I used ChatGPT as an analytical assistant throughout this challenge, including firmware-format analysis, interpretation of Linux metadata, protocol analysis and offline decryption of the packet capture. I carried out the hardware simulation, Kali commands, firmware uploads, SSH session and badge submission myself. The screenshots below are from that investigation, not a recreated walkthrough.

The GateXOR launcher provisions a dedicated challenge instance for two hours. It provides a web endpoint and a separate SSH endpoint (`104.198.225.142:22` in my instance). These addresses are instance-specific; use the values supplied by your own launcher.

![GateXOR challenge instance](/images/frost-link-router-1.png)

The web portal identifies the device as a FrostLink Ground Router, model FLGR-147, running `frostlink-fw-v2.2.3.bin`. It exposes firmware extraction and flashing, along with indicators for the satellite link and SSH service. Both were initially UP.

![Factory firmware portal](/images/frost-link-router-2.png)

The two-hour limit is another reason to acquire the firmware early. Static analysis can continue independently of the running instance once the relevant evidence is available locally.

### Acquiring the firmware

Clicking **Extract Firmware** does not immediately download a file. Instead, it opens a simulated hardware extraction bench with a USB-TTL adapter, JTAG harness, SOIC-8 clip with CH341A programmer, jumper wires and screwdriver.

![Hardware extraction bench](/images/frost-link-router-3.png)

UART can provide access to a serial console; JTAG can expose debugging facilities; direct flash reading can recover the stored firmware without depending on a functioning operating system. The instruction to dump the flash made the last approach particularly relevant.

I selected the screwdriver and removed all four screws to expose the PCB.

![Removing the enclosure screws](/images/frost-link-router-4.png)

![Exposed PCB](/images/frost-link-router-5.png)

The eight-pin chip in the upper-right corner is marked `25Q128`. This is consistent with a 128-Mbit SPI NOR flash device (16 MiB). The marking near one corner indicates pin 1. The PCB also exposes a four-pin header and a ten-pin header, consistent with the UART and JTAG alternatives offered by the bench.

I attached the SOIC-8 clip, rotated it until its orientation matched pin 1 and selected 3.3 V. I chose the lower voltage as a precaution in the simulation; on real hardware the voltage must be determined from the exact component datasheet, not guessed from the available options. I then selected **Read Flash** and downloaded the result once the interface reported `DUMP COMPLETE`.

![Successful SPI flash acquisition](/images/frost-link-router-6.png)

### Understanding the firmware container

The first bytes displayed by the extraction bench were already interesting: `FRST` followed shortly by `hsqs`. The latter is the little-endian SquashFS magic. ChatGPT inspected the downloaded firmware and independently recalculated its SHA-256 and CRC32 during preparation of this writeup.

```bash
sha256sum frostlink-fw-v2.2.3.bin
xxd -l 32 frostlink-fw-v2.2.3.bin
```

```text
156e71824002c053de2f7320329362701abe46b904ba892978b027a2c7dfd3ce

00000000: 4652 5354 5616 bc00 056e 71b2 0100 0000
00000010: 6873 7173 8e08 0000 53a7 b869 0000 0400
```

| Offset | Bytes | Interpretation | Value |
| --- | ---: | --- | --- |
| `0x00` | 4 | Container magic | `FRST` |
| `0x04` | 4 | Little-endian payload length | 12,326,486 |
| `0x08` | 4 | Little-endian CRC32 | `0xB2716E05` |
| `0x0C` | 4 | Presumed format version | 1 |
| `0x10` | Variable | SquashFS payload | `hsqs` |

The file is 12,326,502 bytes, exactly 16 bytes larger than the declared payload. Although the bench reports a 16 MB dump, the downloaded artifact is the firmware container, not a full padded 16 MiB flash image.

The following independent check makes the interpretation testable rather than relying on a plausible-looking header:

```python
from pathlib import Path
import struct
import zlib

image = Path('frostlink-fw-v2.2.3.bin').read_bytes()
magic, size, checksum, version = struct.unpack_from('<4sIII', image)
payload = image[16:]
assert magic == b'FRST'
assert size == len(payload)
assert checksum == zlib.crc32(payload) & 0xffffffff
assert payload.startswith(b'hsqs')
print(magic, size, hex(checksum), version)
```

CRC32 detects accidental corruption; it is not a digital signature. At this point I knew how the container was structured, but not yet whether the portal imposed additional restrictions when flashing it.

### Extracting and identifying the operating system

The header is separate from the filesystem. I retained the original firmware and worked on the extracted payload:

```bash
dd if=frostlink-fw-v2.2.3.bin of=frostlink-rootfs.squashfs bs=16 skip=1
sudo unsquashfs -d frostlink-rootfs frostlink-rootfs.squashfs
```

![Extracting the SquashFS root filesystem](/images/frost-link-router-7.png)

Extraction produced 1,831 regular files, 128 directories, 230 symbolic links and one device node. I used root privileges on Kali to preserve ownership and special file types. I treated the recovered software as data and did not execute unknown binaries on my workstation.

The second challenge hint explicitly mentions filesystem metadata. My initial hypothesis was that extended attributes or Linux capabilities might be involved. I tested that hypothesis before modifying anything:

```bash
sudo getcap -r frostlink-rootfs 2>/dev/null
sudo getfattr -R -d -m - frostlink-rootfs 2>/dev/null
unsquashfs -s frostlink-rootfs.squashfs
```

![Original SquashFS parameters](/images/frost-link-router-8.png)

The superblock explicitly reports `Xattrs are not stored`. Neither of the first two commands returned findings. Rather than forcing the evidence to fit the hypothesis, I moved on to the metadata that was actually present.

| Property | Original filesystem |
| --- | --- |
| Format | SquashFS 4.0 |
| Compression | XZ, x86 BCJ filter |
| Block and dictionary size | 262144 bytes |
| NFS exportable | Yes |
| Fragments | 96 |
| Inodes | 2190 |
| UID/GID table entries | 1 |
| Extended attributes | Not stored |

```bash
sudo tree -L 2 frostlink-rootfs
cat frostlink-rootfs/etc/openwrt_release
cat frostlink-rootfs/etc/device_info
sudo tree -apug frostlink-rootfs/opt/frostlink
sudo cat frostlink-rootfs/rom/note
sudo ls -la frostlink-rootfs/etc/init.d/
sudo ls -la frostlink-rootfs/etc/rc.d/
```

![Operating system and FrostLink application files](/images/frost-link-router-9.png)

![Startup links and metadata inventory](/images/frost-link-router-10.png)

The router runs OpenWrt 24.10.6, revision `r29141-81be8a8869`, for x86_64. BusyBox, musl, UCI, procd and Dropbear are familiar components. The interesting deviation from an ordinary installation is `/opt/frostlink/`.

| File | Observed mode | Purpose |
| --- | --- | --- |
| `announce-mgmt-ip` | 0755 | Management address announcement |
| `frostlinkd` | 0755 | Python relay daemon |
| `frostlink_proto.py` | 0644 | Protocol codec |
| `clients.conf` | 0644 | Recipient routing table |
| `satellite.conf` | 0644 | Relay configuration |
| `uplink.key` | 0644 | Raw symmetric key |

### Understanding the relay and its protocol

I identified the file types and read the service definitions before looking at the protocol code:

```bash
sudo file frostlink-rootfs/opt/frostlink/*
sudo cat frostlink-rootfs/etc/init.d/frostlink
sudo cat frostlink-rootfs/etc/init.d/frostlink-announce
sudo cat frostlink-rootfs/opt/frostlink/frostlink_proto.py
```

![FrostLink service definitions](/images/frost-link-router-11.png)

The startup links `S98frostlink-announce` and `S99frostlink` point to their respective scripts in `/etc/init.d`. The latter launches `/opt/frostlink/frostlinkd` through procd with respawn enabled. `PYTHONDONTWRITEBYTECODE=1` prevents Python from creating bytecode caches at runtime.

The protocol implementation was delivered as Python source code, including both encoding and decoding functions. There was no need to reverse engineer a native binary or attack the cipher itself.

| Offset | Length | Field |
| --- | ---: | --- |
| `0x00` | 4 | Magic `FLNK` |
| `0x04` | 2 | Version, little-endian unsigned integer |
| `0x06` | 2 | Message type, little-endian unsigned integer |
| `0x08` | 8 | Unix timestamp, little-endian unsigned integer |
| `0x10` | 16 | Initialization vector |
| `0x20` | Variable | AES-256-CBC encrypted UTF-8 JSON |

The structure is expressed directly in the source as `struct.Struct('<4sHHQ16s')`. The 32-byte header is followed by PKCS#7-padded ciphertext. The protocol defines telemetry (`0x01`), command (`0x02`) and beacon (`0x03`) messages. Each decoded JSON object is expected to contain a recipient; `ALL` denotes a broadcast.

```bash
sudo cat frostlink-rootfs/opt/frostlink/frostlinkd
sudo cat frostlink-rootfs/opt/frostlink/clients.conf
sudo cat frostlink-rootfs/opt/frostlink/satellite.conf
sudo stat frostlink-rootfs/opt/frostlink/uplink.key
```

![Relay configuration and key metadata](/images/frost-link-router-13.png)

The configuration identifies `wlan0` as the uplink, `wlan1` as the downlink, UDP port 9477 and relay identity `FL-00147`.

| Recipient | Downlink destination |
| --- | --- |
| `jfrost-tablet` | `10.148.0.10:9477` |
| `icecam-07` | `10.148.0.11:9477` |
| `thermostat-b2` | `10.148.0.12:9477` |

The daemon binds a UDP socket to `0.0.0.0:9477` by default. The configured interface names describe the intended topology, but the Python implementation does not explicitly bind the socket to those interfaces. Routing is left to the operating system.

{{< mermaid >}}
flowchart TD
    A["Satellite uplink (wlan0)"] --> B["Receive FLNK datagram"]
    B --> C["Validate header and decrypt AES-256-CBC using uplink.key"]
    C -->|Invalid packet| X["Drop packet"]
    C -->|Valid JSON| D{"Resolve recipient"}
    D -->|ALL| E["Select all configured clients"]
    D -->|Known client| F["Select matching client address"]
    D -->|Unknown client| X
    E --> G["Re-encrypt for each destination using the same key and a fresh IV"]
    F --> G
    G --> H["Forward UDP datagram via client downlink (wlan1)"]
{{< /mermaid >}}

The most important finding is not that AES-CBC is weak. It is that the device distributes the symmetric key inside the firmware, uses it for both directions and implements no visible message authentication tag or MAC in the FLNK codec. The key file is 32 bytes and has mode `0644`. Anyone able to obtain the firmware obtains the material needed to interpret a matching capture.

### Establishing a reconstruction baseline

Before making changes, I wanted to know whether the filesystem could survive a round trip through extraction and reconstruction. Otherwise, if the modified firmware failed to boot, I would have two competing explanations: my change or the reconstruction itself.

There were no regular files with SUID or SGID bits in the extracted tree:

```bash
sudo find frostlink-rootfs -type f -perm /6000 -ls
sudo stat frostlink-rootfs/dev/console
sudo find frostlink-rootfs -type l -printf '%p -> %l\n'
sudo find frostlink-rootfs -type f -executable -printf '%m %p\n'
```

![Checking special permission bits](/images/frost-link-router-12.png)

The `/dev/console` entry is a character device with major/minor numbers 5:1 and mode `0600`. The symlinks, executable bits, numeric ownership and special file types are all meaningful. The executable inventory also revealed `tcpdump`, which would later be useful for network analysis.

I built an unmodified baseline using the parameters observed in the original superblock:

```bash
sudo mksquashfs frostlink-rootfs frostlink-baseline.squashfs \
  -comp xz -b 262144 -Xdict-size 262144 -Xbcj x86 \
  -no-xattrs -noappend -nopad
unsquashfs -s frostlink-baseline.squashfs
```

![Baseline SquashFS construction](/images/frost-link-router-14.png)

| Property | Original | Rebuilt |
| --- | ---: | ---: |
| Payload bytes | 12,326,486 | 12,197,486 |
| Inodes | 2190 | 2190 |
| Regular files | 1831 | 1831 |
| Directories | 128 | 128 |
| Symlinks | 230 | 230 |
| Device nodes | 1 | 1 |
| Fragments | 96 | 96 |

The compressed representation differs by 129,000 bytes. That alone does not imply that the reconstructed filesystem has lost information. To test semantic equivalence, I extracted the rebuilt image and compared its metadata and regular file hashes:

```bash
sudo unsquashfs -d frostlink-baseline-rootfs frostlink-baseline.squashfs
sudo find frostlink-rootfs -printf '%y %m %U:%G %P %l\n' | sort > baseline-original.txt
sudo find frostlink-baseline-rootfs -printf '%y %m %U:%G %P %l\n' | sort > baseline-rebuilt.txt
diff -u baseline-original.txt baseline-rebuilt.txt
```

![Comparing extracted filesystem metadata](/images/frost-link-router-15.png)

```bash
sudo bash -c 'cd frostlink-rootfs && find . -type f -exec sha256sum {} + | sort' > original-sha256.txt
sudo bash -c 'cd frostlink-baseline-rootfs && find . -type f -exec sha256sum {} + | sort' > rebuilt-sha256.txt
diff -u original-sha256.txt rebuilt-sha256.txt
```

![Comparing file content hashes](/images/frost-link-router-16.png)

Neither comparison produced differences. I separately verified the device numbers because the earlier inventory did not record them:

```bash
sudo stat -c '%F %a %u:%g %t:%T' \
  frostlink-rootfs/dev/console frostlink-baseline-rootfs/dev/console
```

![Verifying character device metadata](/images/frost-link-router-17.png)

Both entries returned `character special file 600 0:0 5:1`. I did not perform the proposed exhaustive timestamp comparison; therefore this is not a claim of byte-for-byte or complete metadata equivalence. It is a verified baseline for the properties tested.

### Rebuilding the firmware container and validating the baseline

I used a small Python script to reconstruct the FRST container around the baseline SquashFS payload. The script calculates the payload size and CRC32, preserving the observed fourth header field of 1.

```python
import struct
import zlib
from pathlib import Path

payload = Path('frostlink-baseline.squashfs').read_bytes()
header = struct.pack('<4sIII', b'FRST', len(payload),
                     zlib.crc32(payload) & 0xffffffff, 1)
Path('frostlink-baseline.bin').write_bytes(header + payload)
```

```bash
python3 rebuild_firmware.py
xxd -l 96 frostlink-baseline.bin
sha256sum frostlink-baseline.bin
tail -c +17 frostlink-baseline.bin | cmp - frostlink-baseline.squashfs
```

![Reconstructed FRST baseline header](/images/frost-link-router-18.png)

The baseline container was 12,197,502 bytes with CRC32 `0xC5CF972C`. I flashed it through the challenge portal. The device rebooted into CUSTOM firmware and both SAT LINK and SSH reported UP.

![Successful baseline firmware boot](/images/frost-link-router-19.png)

This is stronger evidence than simply producing a valid SquashFS file. It demonstrates that the portal accepts this reconstructed container and that the reported services survive the boot. It does not establish that every possible validation check is absent.

### Establishing management access

I next examined the existing authentication configuration. The firmware had Dropbear password authentication and root password authentication enabled, with root using `/bin/ash`. The other listed accounts used `/bin/false`. The server host keys were present, but no `authorized_keys` file was found. The root shadow entry had a password hash rather than an empty or visibly locked password field.

![Dropbear configuration and account inventory](/images/frost-link-router-20.png)

![Checking account and authorized-key status](/images/frost-link-router-21.png)

The challenge explicitly permits firmware modification to establish access. I chose a dedicated ED25519 key pair for the lab instance rather than password cracking, and worked in a separate copy of the verified baseline. I configured the public key as the sole intended file addition, leaving the private key on Kali. No private key or passphrase is included in this writeup.

![Dedicated challenge key generation](/images/frost-link-router-22.png)

![Public-key file permissions](/images/frost-link-router-23.png)

![Confirming the intended filesystem difference](/images/frost-link-router-24.png)

The directory comparison reported only the new `authorized_keys` file under `/etc/dropbear`. Its mode was `0600` and its owner was root. I used the same reconstruction parameters as before. The resulting SquashFS image contained one additional regular file and inode, while the directory, symlink, device and fragment counts remained unchanged.

![Modified SquashFS image statistics](/images/frost-link-router-25.png)

The custom container used the same observed header format. The new payload was 12,197,642 bytes, the CRC32 was `0x29E9D396`, and the complete container was 12,197,658 bytes.

![Modified firmware container verification](/images/frost-link-router-26.png)

I uploaded the resulting `frostlink-custom.bin` to my dedicated instance. Both status indicators remained UP after reboot.

![Custom firmware running](/images/frost-link-router-27.png)

Finally, I connected to the challenge SSH endpoint with the dedicated key. The BusyBox shell and subsequent `id` output confirmed root access. The SSH client also issued a warning about the absence of post-quantum key exchange; this was unrelated to the successful authentication or FLNK encryption.

![Successful root SSH session](/images/frost-link-router-28.png)

### Verifying the network hypothesis at runtime

The static analysis predicted a UDP relay on port 9477. I now had the opportunity to test that prediction directly on the challenge device.

```bash
id
ip addr show
ip route show
ps w | grep frostlink
tcpdump -D
netstat -lnup
```

![Runtime network interfaces, routing and socket inventory](/images/frost-link-router-29.png)

| Interface | Observed IPv4 address | Role |
| --- | --- | --- |
| `eth0` | `192.168.76.15/24` | Management |
| `wlan0` | `10.147.0.2/24` | Satellite uplink |
| `wlan1` | `10.148.0.1/24` | Client downlink |

The `hwsim0` interface is consistent with a simulated wireless environment. The Python daemon was running as root (PID 1390 in this instance), listening on `0.0.0.0:9477`. This confirms the static analysis of the listening socket, rather than merely inferring it from configuration.

I captured traffic on the uplink to avoid collecting redundant copies of messages forwarded to multiple clients:

```bash
tcpdump -i wlan0 -nn -s 0 -c 10 'udp port 9477'
tcpdump -i wlan0 -nn -s 0 -w /tmp/frostlink-uplink.pcap 'udp port 9477'
```

![Capturing satellite uplink packets](/images/frost-link-router-30.png)

The first observation showed regular traffic from `10.147.0.1:55712` to `10.147.0.2:9477` with UDP payloads of 144 bytes. I stopped the second capture after 20 packets, with no kernel drops, and transferred it to Kali using SCP. All activity was confined to the dedicated challenge instance.

### Offline packet analysis and decryption

I provided the PCAP, recovered `uplink.key` and `frostlink_proto.py` to ChatGPT for offline analysis. The original packet capture has SHA-256:

```text
a3214eb050f6f3cdd8004002a04277d653ebd8c3490db93e07a500e7591dac30
```

The first packet begins with `FLNK`, version 1 and message type 1. Its timestamp is 1796200240 and its IV is `8f600c304bd518f74b39a7649dab6327`. Its 144-byte UDP payload consists of a 32-byte header and 112 bytes of ciphertext (seven AES blocks).

The original codec exposes `load_key()` and `decode()`. ChatGPT used the `cryptography` library instead of PyCryptodome in its environment, implementing the same AES-CBC and PKCS#7 operations. The analysis was rerun during preparation of this article against the original capture and key. Every packet decrypted into a valid JSON object.

For clarity, the essential operation is shown below as an offline example using a single already extracted FLNK datagram. It does not require any connection to the router:

```python
# Using the original challenge codec, with PyCryptodome installed:
from frostlink_proto import load_key, decode

# datagram is the UDP application payload from the local capture.
# The key is the original 32-byte lab key, not its hex representation.
key = load_key('uplink.key')
packet = decode(key, datagram)
print(packet.msg_type, packet.payload)
```

The actual analysis parsed the PCAP global header and individual packet records, then Ethernet, IPv4 and UDP headers to isolate each application payload. It checked the FLNK magic and version, read the IV at offset `0x10`, decrypted the bytes after offset `0x20`, validated the padding and parsed the resulting JSON.

| Message type | Count |
| --- | ---: |
| Telemetry (`0x01`) | 17 |
| Command (`0x02`) | 0 |
| Beacon (`0x03`) | 3 |
| Unique IVs | 20 |
| Decryption failures | 0 |

The captured telemetry includes coordinates, signal strength (`rssi`), a satellite identifier and a `targets` field. For example, packet 1 contains:

```json
{
  "sat_id": "FL-00147",
  "recipient": "icecam-07",
  "lat": 89.54642,
  "lon": 20.34286,
  "rssi": -71,
  "targets": 360
}
```

The `targets` values vary in this capture rather than increasing monotonically. Tangle's closing dialogue describes an increasing counter as part of the story; I distinguish that narrative from the packet evidence rather than treating it as a measured property of this sample.

### Final result

Packet 2 contains the first beacon, addressed to `ALL`:

```json
{
  "sat_id": "FL-00147",
  "recipient": "ALL",
  "status": "NOMINAL",
  "directive": "frostlink{c0ld_w4r_in_the_c10uds}"
}
```

The same directive appears in packets 10 and 17, with different IVs and timestamps spaced 30 seconds apart. This repeat observation supports the conclusion that the directive is being periodically broadcast, rather than being an isolated message.

The recovered flag is `frostlink{c0ld_w4r_in_the_c10uds}`. I submitted it in the badge and it was accepted. Tangle's closing dialogue below records the outcome; a separate badge screenshot is unnecessary.

### What made the investigation work

The interesting part of this challenge is the chain of trust boundaries. Physical access exposes firmware. The firmware exposes a protocol implementation and symmetric key. The reconstruction test establishes that the firmware portal accepts a changed image. Management access provides the telemetry needed to answer the original question. None of these observations alone would have answered it.

From a defender's perspective, CRC32 is not an adequate authenticity control. Signed firmware with a protected trust anchor, carefully managed device-specific keys, authenticated encryption, restricted management access and controlled physical debug interfaces would address different parts of the observed chain. The absence of a visible MAC in the codec is distinct from the failure to protect key material; fixing one does not automatically fix the other.

The baseline experiment was especially useful. It converted a potentially ambiguous boot failure into a controlled comparison, and demonstrated why a firmware investigation should account for file metadata as well as file contents. That is the part of this challenge I would carry into other investigations.

## Customer assessment

**Finding and impact.** The firmware image disclosed the relay implementation and decryption material needed to recover a repeated satellite directive from captured traffic. Acceptance of the recovered flag verifies the challenge result, while the recurring packet content supports the broadcast interpretation.

**Recommendation.** Do not embed a shared, recoverable fleet key in extractable firmware. Use device-specific keys or hardware-backed protection where the deployment permits it, rotate exposed material, and authenticate firmware updates with a clear trust root. In review, compare file metadata as well as contents: the article's reconstruction shows why a bootable replacement image can still behave differently. The server-side fleet design was outside the available evidence.

## NPC closing words

> Decrypted. Nice work, gumshoe. The beacon's running a "directive," and the packets are addressed to icecam-07 and... jfrost-tablet. J. Frost. Tablet. Write that down.
>
> Every packet carries a sat_id. I've got a few theories about what "sat" stands for. I don't like any of them.
>
> And there's a counter called targets that only ever goes up. In my line of work, that's never good news.
>
> We can read FrostLink now. What it's for is still an open case, and I don't close cases on a hunch.
>
> A cockpit. So the router talks for the ship. sat_id: satellite. And targets means exactly what I was afraid it meant. Case is open, kid. Let's go shut it down.

## Hints

These hints were recorded in the game badge. Each title opens its original record.

**[The Flash Remembers](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintRouter1)** · *From Tangle Coalbox*

> The firmware living on the flash chip is the real router, header and all. Extract it, and look for what it validates before it trusts a new image.

**[Give Yourself a Key](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintRouter2)** · *From Tangle Coalbox*

> Once you can modify what's inside, you can also modify who's allowed in. From there, listen to what crosses the wire, and look for what's decrypting it.

**[Same Files, Different Story](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintRouter4)** · *From Tangle Coalbox*

> A router rebuilt by hand can boot and still wake up missing something it had before. The files may be identical and still not be the same: a filesystem remembers more about each file than its contents. Compare the image you built with the one you took apart.

**[One Key, Many Envelopes](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintRouter3)** · *From Tangle Coalbox*

> The traffic is encrypted, but whatever decrypts it on the router side needs the same key you do. Everything after that is just patience and a packet capture.


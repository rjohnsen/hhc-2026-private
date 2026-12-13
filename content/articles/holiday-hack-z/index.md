+++
title = 'Holiday Hack Z: Freezer Dream Tournament'
date = 2026-11-22T09:56:08+01:00
draft = false
weight = 5
description = 'Reverse engineering a Godot web game, recovering its save-file signing key, and exploiting trusted combat statistics in a signed Tournament save.'
summary = 'A reproducible walkthrough of Godot PCK extraction, HHZ save-file decoding, HMAC-SHA256 re-signing, and server-verified combat-stat manipulation on the path to Jack Frost.'
tags = ['HHC2026']
categories = ['Challenge']
showTableOfContents = true
showReadingTime = true
+++

{{< katex >}}

![Garland Candlesticks](/characters/freezer-dream-garlandcandlesticks.png)

## Objective

| Difficulty | Description |
| ---------- | ----------- |
| 3/5 | Garland Candlesticks is listening by the oasis in front of the pyramid. Tell Garland about your long trek across the Snohara Desert, the nap in a snowdrift, and that extraordinary tournament dream. Play Holiday Hack Z: Freezer Dream Tournament and show how it ends. |

## NPC mission statement

> That's the match from your dream? The one you couldn't win, no matter how well you fought? Hmm. Perhaps the rules weren't as fair as they seemed.
>
> Your save had a signature? I would have taken a closer look at what checks it before deciding those rules are unbreakable.

## Solution

The challenge looks like a turn-based fighting game, but the clues suggest that the intended attack surface is not combat timing. A boss fight described as *mathematically unwinnable* is a reason to inspect the game's assumptions, not to practise combos.

Two hints set the direction:

> Whatever checks your save's signature ships inside the game itself. A packaged web game keeps its assets somewhere extractable.

> If a boss fight feels mathematically unwinnable, it probably is. Look at what the game trusts about your save data, not at your combo timing.

My working hypothesis was straightforward: if the web client can read a signed save, the validation logic must be available somewhere in the code or assets it receives. Recover that implementation, reconstruct the save format, and test whether the game trusts values inside a correctly signed file.

### Initial observations

I opened [Holiday Hack Z: Freezer Dream Tournament](https://hhz.2026.holidayhackchallenge.com/) in **Vivaldi** and inspected the page with Developer Tools (`F12`). The Network panel showed a Godot web export rather than a conventional JavaScript application. The relevant downloads included:

```text
HHZ-Tournament.js
HHZ-Tournament.wasm
HHZ-Tournament.pck
statemanagers.pck
HHZ-Tournament.resource-packs.json?v=700
HHZ-Tournament.pack-fetch.js
```

The smaller resource manifest listed additional PCK files for the UI, fighters, and shared battle assets. Importantly, **the manifest was not a complete inventory of what the game downloaded**. The independently loaded `statemanagers.pck` was missing from our initial resource-pack inventory.

To enumerate loaded resources in Vivaldi's Console:

```javascript
console.table(
  performance.getEntriesByType('resource')
    .map(r => r.name)
    .filter(u => /\.(js|wasm|pck|json)(\?|$)/i.test(u))
);
```

![Vivaldi Network panel with HHZ-Tournament.pck and other files visible](/images/freezer-dream-5.png)

We initially spent time examining the WASM binary and several resource packs. That revealed an unusual Godot packaging setup and custom GDScript-related constants, but did not identify the save-signature routine. The small `statemanagers.pck` was the useful lead. This was a good reminder to favour evidence-led asset discovery over assuming the largest binary must contain the answer.

### Investigation

#### 1. Extracting the state-manager package

The game exposes the package directly:

```bash
curl -fL \
  https://hhz.2026.holidayhackchallenge.com/statemanagers.pck \
  -o statemanagers.pck
```

This PCK has a standard `GDPC` header, format version 3, and an **unencrypted** directory and file contents. I used a small Python extractor to parse the header, locate the directory, and write the indexed files to disk. The extractor is available as [extract_pck.py](/resources/freezer-dream/extract_pck.py). Download it to the working directory before running the following command.

```bash
python3 extract_pck.py statemanagers.pck -o extracted
find extracted/autoloads -maxdepth 1 -type f -print
```

The package exposes four GDScript files:

```text
extracted/autoloads/audio_bus_manager.gd
extracted/autoloads/save_file_manager.gd
extracted/autoloads/settings_manager.gd
extracted/autoloads/ui_sfx_manager.gd
```

The most relevant one was `save_file_manager.gd`. It implemented save encoding, decoding, format validation and the browser download bridge.

```bash
grep -nE 'SAVE_MAGIC|SIGNING_KEY|encode_save|decode_save|hmac' \
  extracted/autoloads/save_file_manager.gd
```

![PCK extraction](/images/freezer-dream-6-1.png)

![Encode save and decode save](/images/freezer-dream-6-2.png)

#### 2. Recovering the save-file format

The source code documents the format and implements it directly:

```gdscript
## Binary save format (base64 text on disk):
##   Header: HHZ\x01 (magic) + 1-byte schema version + 4-byte LE payload length
##   Payload: zlib-compressed JSON
##   Trailer: 64-byte hex HMAC-SHA256 signature over payload bytes

const _SIGNING_KEY := "SaNtA-sNoWbAlL-jAcK-fRoSt-2026!"
```

This was the decisive finding. The key was not something to brute-force or derive from a hash. **The game shipped it to the browser.**

The save layout, after Base64 decoding, is:

| Offset | Length | Content |
| ------ | ------ | ------- |
| `0x00` | 4 bytes | Magic `48 48 5A 01` (`HHZ\x01`) |
| `0x04` | 1 byte | Schema version (`01`) |
| `0x05` | 4 bytes | Compressed payload length, little-endian |
| `0x09` | Variable | zlib-compressed JSON |
| Following payload | 64 bytes | ASCII lowercase hex HMAC-SHA256 |

The HMAC is calculated over **the compressed payload only**. The header is not part of the HMAC input.

```python
signature = hmac.new(
    signing_key,
    compressed_payload,
    hashlib.sha256
).hexdigest()
```

This also explained two previous errors: `payload length mismatch` meant the envelope did not match the actual byte count; `invalid signature` meant the HMAC was calculated over the wrong bytes or with the wrong key.

The practical consequence is that anyone with the distributed game assets can create a new payload and sign it exactly as the client would. The HMAC checks whether bytes match a key; it cannot establish that those bytes represent an authorised game state when the client also has the key.

#### 3. Reproducing the format in Python

I built [hhz_save_tool.py](/resources/freezer-dream/hhz_save_tool.py) using only the Python standard library. It validates the HMAC before decompressing the payload, reads the JSON, and can encode modified JSON into a new `.hhz` file.

```bash
python3 hhz_save_tool.py decode save.hhz -o save.json
python3 hhz_save_tool.py verify save.hhz
```

Example output:

```text
Valid HMAC-SHA256 signature; schema=1
Wrote save.json
```

Encoding is equally simple:

```bash
python3 hhz_save_tool.py encode modified.json -o modified.hhz
python3 hhz_save_tool.py verify modified.hhz
```

The encoder reconstructs the header, compresses the JSON using zlib, generates the HMAC over those compressed bytes, and Base64-encodes the completed binary envelope. It also performs a decode-and-verify round trip after generating the save.

![Decode an original save, inspect JSON, and verify its HMAC-SHA256 signature](/images/freezer-dream-7.png)

#### 4. Finding the correct game mode

Our first experiments were not all successful. Changing `total_wins` and `pve_wins` in a menu save passed signature verification, but did not produce a tournament victory. A synthetic Arcade save with `saved_game_mode = "arcade"` opened the fighter-selection screen. It did not restore a legitimate active battle.

A later attempt to rewrite tournament indices and claim completed matches failed with the server response:

```json
{"error":"Battle identity mismatch","ok":false}
```

That was useful evidence: the server did not simply trust every field of an imported save. It maintained battle/run identity checks, and arbitrary progression edits were not a reliable way to skip matches.

We also discovered that **Arcade and Tournament are distinct modes**. Vivaldi's Network panel showed the difference in their `/api/pve` requests:

```json
{"difficulty":"tactical","expanded":false,"fighter_id":"santa","mode":"arcade","op":"new"}
```

```json
{"difficulty":"tactical","expanded":false,"fighter_id":"santa","mode":"pve","op":"new"}
```

Tournament, the mode named in the objective, uses `mode: "pve"`, with `saved_game_mode: "pve"` in its save data. Its initial opponents included Luigi, Fr0sty8org and Icecracker.

![A rejected attempt to continue a mismatched battle](/images/freezer-dream-2.png)

#### 5. Modifying combat statistics, not victory flags

The server's legitimate `/api/pve` response exposed the data model for a fighter. Unlike my early guesses (`hp`, `attack`), the actual health and energy fields were `health`, `max_health` and `energy`. The runtime also exposed `base_melee_damage`, `base_ranged_damage` and `super_damage`.

The save JSON contained a nested `player_character_state` object. I preserved the legitimate Tournament structure and modified the player's statistics rather than rewriting the roster or claiming victories that had never happened.

For a **genuine Tournament checkpoint**, decode the exported save and run the accompanying [modify_save.py](/resources/freezer-dream/modify_save.py) tool. Unlike the earlier experiments with victory counters, this tool edits only the player's combat attributes. It verifies that the checkpoint belongs to Tournament (`saved_game_mode = "pve"`) and that a fighter has actually been selected.

Download [hhz_save_tool.py](/resources/freezer-dream/hhz_save_tool.py) and [modify_save.py](/resources/freezer-dream/modify_save.py) into your working directory, then run:

```bash
python3 hhz_save_tool.py decode tournament-save.hhz -o tournament.json
python3 modify_save.py tournament.json
python3 hhz_save_tool.py encode tournament.json -o tournament-hacked.hhz
python3 hhz_save_tool.py verify tournament-hacked.hhz
```

The modifier sets `health` and `max_health` to `9999`, `energy` to `100`, and `base_melee_damage`, `base_ranged_damage` and `super_damage` to `9999`. It preserves the actual opponent roster, the match history, the progression counters and the existing save owner token. Values may also be specified on the command line using `--health`, `--damage` and `--energy`.

**Important:** The tool requires a real Tournament checkpoint with a non-empty `player_character_state`. A save exported from the main menu is not sufficient.

Import the generated file with **Load Save File**. Unlike a manually forged victory counter, these changes were accepted by the server in a legitimate battle. The visual interface displayed Santa with **9,999 HP**, and the server's combat log recorded an actual `magic_hit` for **9,999 damage**:

```json
{"actor":"player","damage":9999,"target":0,"type":"magic_hit"}
```

More importantly, the server returned both `save_imported: true` and `progression.modified_save_imported: true`, and recorded a won battle with the opponent's health reduced to zero. That is stronger evidence than a client-side HP bar alone.

![The imported save gives Santa 9,999 HP](/images/freezer-dream-3.png)

#### 6. Saving progress between Tournament fights

We initially thought returning to the title screen was necessary to save. That produced menu saves containing an empty `player_character_state`, which made restoration unnecessarily confusing.

The real checkpoint appears **after a Tournament victory**, on the next-fight screen, where **Save Progress** is available. This writes a meaningful Tournament save containing the current fighter, the opponent roster, the match history and the next fight.

![The Save Progress option appears between Tournament fights](/images/freezer-dream-4.png)

We compared five saves to understand the progression:

| Checkpoint | `pve_wins` | `is_final_fight` | Key observation |
| ---------- | ---------: | --------------- | --------------- |
| Menu | 0 | `false` | No active fighter state |
| After Luigi | 1 | `false` | Fr0sty8org is next |
| After Fr0sty8org | 2 | `false` | Icecracker is next |
| After Icecracker | 3 | `true` | Final stage; Astro Troll and Jack Frost are listed |
| After Astro Troll | 3 | `true` | Jack phase active; Jack Frost is next |

One subtlety mattered: the save exported by the game retained the inflated HP, but omitted our custom damage fields. They had to be added again whenever we re-signed a later checkpoint. This explains why preserving and editing the **latest legitimate checkpoint** is safer than constructing a synthetic save from scratch.

#### 7. Preparing the Jack Frost checkpoint

The save produced after the Astro Troll encounter was particularly useful. It already contained a consistent history and a legitimate final-fight structure:

```json
{
  "saved_game_mode": "pve",
  "is_final_fight": true,
  "final_jack_phase_active": true,
  "final_jack_intro_pending": true,
  "final_enemy_ids": ["astrotroll", "jackfrost"],
  "pve_opponent_index": 1
}
```

In that save, Astro Troll's stored health was zero and Jack Frost's health was 120. We did **not** need to forge a `battle_id`, invent a `run_id`, or modify the tournament outcome flags. We already had a real checkpoint immediately before Jack.

The same modifier handles the Jack Frost checkpoint. When `final_jack_player_start_state` exists, it updates that nested state as well as `player_character_state`, while keeping the legitimate final-fight progression intact:

```bash
python3 hhz_save_tool.py decode jack-checkpoint.hhz -o jack.json
python3 modify_save.py jack.json
python3 hhz_save_tool.py encode jack.json -o jack-hacked.hhz
python3 hhz_save_tool.py verify jack-hacked.hhz
```

The tool also checks that the separately stored Jack start state is present when `final_jack_phase_active` is true. It does **not** forge a battle identity, claim an unearned victory or modify server-side completion flags.

The resulting modified save successfully loaded into **the Jack Frost encounter** in our test. This is the last independently observed step at the time of writing; a successful import is not, by itself, proof of winning the encounter or earning the challenge completion flag.

![Jack Frost fight](/images/freezer-dream-10.png)


### Final result

The working exploit is **client-controlled combat state authenticated with a key distributed to the same client**. By extracting the cleartext state manager, reproducing the binary save envelope and generating a correct HMAC-SHA256 signature, I was able to make the server accept inflated health and attack statistics. In one observed `/api/pve` response, the server itself logged a `magic_hit` of **9999 damage** and reported `progression.modified_save_imported: true`.

The experiment also established a useful boundary: arbitrary progression edits produced `Battle identity mismatch`. The reliable approach was to preserve a legitimate Tournament checkpoint, modify combat statistics and let the game update the progression naturally.

The modified final checkpoint successfully launched the Jack Frost encounter, and a Tournament victory screenshot is included below. 

![Tournament victory shown in the game](/images/freezer-dream-12.png)

<!-- OPTIONAL FINAL EVIDENCE: Add a Network > /api/pve > Response screenshot
showing the actual Jack/completion flags once captured. Do not invent values. -->

## Customer assessment

**Finding and impact.** The client package supplied the save-format logic and HMAC key; a correctly re-signed save with inflated combat statistics changed server-observed damage. The server did reject inconsistent battle identity, so the demonstrated weakness is narrower than unrestricted save editing.

**Recommendation.** Keep battle state and signing authority on the server, or verify imported statistics against server-held progression and bounded rules. Bind a save to its player, checkpoint and version. A regression test should preserve a legitimate battle identity while changing health or damage and require rejection. The observed 9999-damage response is stronger evidence than a locally edited save alone.

## NPC closing words

> You won the whole tournament? Even that last match? Oh, I wish I could have seen your face when it happened!
>
> So that's how your freezer dream ends. Quite a tale to bring back from the Snohara Desert. Santa and Alabaster in a fighting tournament... I won't forget that in a hurry.
>
> Well, you're awake, you're here, and you've earned a rest by the oasis. Next time, let's leave the sleeping-in-a-snowdrift part out of the adventure, shall we?
>
> Back for another round? You really are determined to get the most out of that nap. Tell me if the dream changes!

## Hints

These hints were recorded in the game badge. Each title opens its original record.

**[A Fair Fight Isn't Coming](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintHHZ1)** · *From Garland Candlesticks*

> If a boss fight feels mathematically unwinnable, it probably is. Look at what the game trusts about your save data, not at your combo timing.


**[The Signature Lives Nearby](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintHHZ2)** · *From Garland Candlesticks*

> Whatever checks your save's signature ships inside the game itself. A packaged web game keeps its assets somewhere extractable.

## Extras

### Tools and reproducibility

All three Python tools use only the standard library and are available directly from this site:

- [extract_pck.py — Godot PCK extractor](/resources/freezer-dream/extract_pck.py)
- [hhz_save_tool.py — HHZ save decoder, encoder and HMAC verifier](/resources/freezer-dream/hhz_save_tool.py)
- [modify_save.py — Tournament combat-stat modifier](/resources/freezer-dream/modify_save.py)

These tools work with the reader's own exported checkpoint. The workflow does not depend on downloading a pre-forged save or using another player's owner token. An existing, legitimate Tournament checkpoint is still required.

### Security observations

The tests demonstrate three distinct trust decisions:

| Control | Observed behaviour |
| ------- | ------------------ |
| Save integrity | A correct HMAC-SHA256 is required for import. |
| Battle identity | Inconsistent progression or battle identity can be rejected with `Battle identity mismatch`. |
| Combat attributes | Modified `health` and damage attributes were accepted and used in server-side combat calculations. |

The flaw was not that the server accepted *every* modified value. Rather, the HMAC key was shipped to the client and the server treated some client-supplied, correctly signed combat attributes as authoritative. An HMAC can detect modifications by parties without the key; it cannot establish authenticity if the party supplying the data also possesses the signing key.


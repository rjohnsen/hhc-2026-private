+++
title = 'Holiday Hack Z: Freezer Dream Tournament'
date = 2026-11-22T09:56:08+01:00
draft = true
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

This PCK has a standard `GDPC` header, format version 3, and an **unencrypted** directory and file contents. I used a small Python extractor to parse the header, locate the directory, and write the indexed files to disk. The extractor is included in the accompanying `scripts/extract_pck.py`.

```bash
python3 scripts/extract_pck.py statemanagers.pck -o extracted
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

<!-- SCREENSHOT TO CAPTURE: screenshots/06-extracted-gdscript.png
     Show the PCK extraction in a terminal followed by the actual key and
     encode_save/decode_save implementation in a code editor. Do not substitute
     an AI summary for the original source evidence. -->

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

I built `scripts/hhz_save_tool.py` using only the Python standard library. It validates the HMAC before decompressing the payload, reads the JSON, and can encode modified JSON into a new `.hhz` file.

```bash
python3 scripts/hhz_save_tool.py decode save.hhz -o save.json
python3 scripts/hhz_save_tool.py verify save.hhz
```

Example output:

```text
Valid HMAC-SHA256 signature; schema=1
Wrote save.json
```

Encoding is equally simple:

```bash
python3 scripts/hhz_save_tool.py encode modified.json -o modified.hhz
python3 scripts/hhz_save_tool.py verify modified.hhz
```

The encoder reconstructs the header, compresses the JSON using zlib, generates the HMAC over those compressed bytes, and Base64-encodes the completed binary envelope. It also performs a decode-and-verify round trip after generating the save.

<!-- SCREENSHOT TO CAPTURE: screenshots/07-save-format-verification.png
     Terminal: decode an original save, show selected JSON fields, then
     encode and verify a modified file. Keep only a few meaningful lines. -->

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

<!-- SCREENSHOT TO CAPTURE: screenshots/08-tournament-pve-request.png
     Network > Payload: a legitimate Tournament request with mode="pve".
     Include the relevant Response fields in the same capture if legible. -->

#### 5. Modifying combat statistics, not victory flags

The server's legitimate `/api/pve` response exposed the data model for a fighter. Unlike my early guesses (`hp`, `attack`), the actual health and energy fields were `health`, `max_health` and `energy`. The runtime also exposed `base_melee_damage`, `base_ranged_damage` and `super_damage`.

The save JSON contained a nested `player_character_state` object. I preserved the legitimate Tournament structure and modified the player's statistics rather than rewriting the roster or claiming victories that had never happened.

For a **genuine Tournament checkpoint**, decode the exported save and run:

```bash
python3 scripts/hhz_save_tool.py decode tournament-save.hhz -o tournament.json

python3 - <<'PY'
import json
from pathlib import Path
p = Path('tournament.json')
data = json.loads(p.read_text(encoding='utf-8'))
assert data['saved_game_mode'] == 'pve', 'Expected a Tournament save'
assert data['player_character_id'] == 'santa', 'This example uses Santa'
state = data['player_character_state']
assert state['id'] == 'santa', 'Unexpected player state'
state.update({
    'health': 9999,
    'max_health': 9999,
    'energy': 100,
    'base_melee_damage': 9999,
    'base_ranged_damage': 9999,
    'super_damage': 9999,
})
p.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8')
PY

python3 scripts/hhz_save_tool.py encode tournament.json -o tournament-hacked.hhz
python3 scripts/hhz_save_tool.py verify tournament-hacked.hhz
```

Import the generated file with **Load Save File**. Unlike a manually forged victory counter, these changes were accepted by the server in a legitimate battle. The visual interface displayed Santa with **9,999 HP**, and the server's combat log recorded an actual `magic_hit` for **9,999 damage**:

```json
{"actor":"player","damage":9999,"target":0,"type":"magic_hit"}
```

More importantly, the server returned both `save_imported: true` and `progression.modified_save_imported: true`, and recorded a won battle with the opponent's health reduced to zero. That is stronger evidence than a client-side HP bar alone.

![The imported save gives Santa 9,999 HP](/images/freezer-dream-3.png)

<!-- SCREENSHOT TO CAPTURE: screenshots/09-server-confirmed-damage.png
     Vivaldi Network > Response showing state.runtime.player.base_melee_damage=9999,
     result.log magic_hit damage=9999, phase="won", and modified_save_imported=true.
     Crop to the important fields; redact session tokens/cookies. -->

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

To reproduce the final modification, decode that checkpoint:

```bash
python3 scripts/hhz_save_tool.py decode jack-checkpoint.hhz -o jack.json
```

Then edit the player state, including the separately stored start state for the Jack phase:

```bash
python3 - <<'PY'
import json
from pathlib import Path
p = Path('jack.json')
data = json.loads(p.read_text(encoding='utf-8'))
assert data['saved_game_mode'] == 'pve'
assert data['is_final_fight'] is True
assert data['final_jack_phase_active'] is True
assert data['final_enemy_ids'] == ['astrotroll', 'jackfrost']
assert data['player_character_id'] == 'santa'
for name in ('player_character_state', 'final_jack_player_start_state'):
    state = data[name]
    assert isinstance(state, dict) and state, f'{name} is missing'
    state.update({
        'health': 9999,
        'max_health': 9999,
        'energy': 100,
        'base_melee_damage': 9999,
        'base_ranged_damage': 9999,
        'super_damage': 9999,
    })
p.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8')
PY

python3 scripts/hhz_save_tool.py encode jack.json -o jack-hacked.hhz
python3 scripts/hhz_save_tool.py verify jack-hacked.hhz
```

The resulting modified save successfully loaded into **the Jack Frost encounter** in our test. This is the last independently observed step at the time of writing; a successful import is not, by itself, proof of winning the encounter or earning the challenge completion flag.

![Jack Frost fight](/images/freezer-dream-10.png)


### Final result

The working exploit is **client-controlled game state with a client-distributed HMAC key**. The save signature protected the file against accidental modification, but it could not establish that the signed statistics were trustworthy. By extracting the cleartext state manager, reconstructing the save envelope, and generating a new valid signature, we made the server accept inflated HP and damage values.

The investigation also identified a genuine boundary: the server rejected inconsistent battle identities and fabricated progression. The reliable route was to keep a real Tournament checkpoint intact, alter combat statistics, and let the game advance its own history.

At the latest verified checkpoint, the modified save launched the final Jack Frost fight. **The server-side Jack victory and `hhc_completion` status have not yet been independently captured for this writeup.** Before marking the challenge complete, the final `/api/pve` response should show the appropriate Jack verification flags and completion state, and the in-game NPC interaction should confirm the result.

<!-- REQUIRED FINAL EVIDENCE: screenshots/11-jack-server-verification.png
     Capture actual /api/pve Response after defeating Jack. Include
     progression.challenge_hacked_jack_verified, jack_defeated_verified,
     hhc_completion and any required follow-on conditions. Do NOT fabricate values. -->

![Tournament won!](/images/freezer-dream-12.png)


## NPC closing words

> You won the whole tournament? Even that last match? Oh, I wish I could have seen your face when it happened!
>
> So that's how your freezer dream ends. Quite a tale to bring back from the Snohara Desert. Santa and Alabaster in a fighting tournament... I won't forget that in a hurry.
>
> Well, you're awake, you're here, and you've earned a rest by the oasis. Next time, let's leave the sleeping-in-a-snowdrift part out of the adventure, shall we?
>
> Back for another round? You really are determined to get the most out of that nap. Tell me if the dream changes!

## Extras

The accompanying `scripts/` directory contains the tested PCK extractor and the save encoder/decoder. Both are standard-library Python scripts; no third-party packages or pre-forged save files are required.

For publication, retain the evidence for the rejected progression edit as well as the successful combat-stat manipulation. Together they distinguish a narrowly exploitable trust boundary from the misleading claim that the server accepts any modified game state.


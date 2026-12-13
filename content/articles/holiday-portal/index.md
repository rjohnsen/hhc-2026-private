+++
title = 'Holiday Portal'
date = 2026-11-25T10:14:55+01:00
draft = false
weight = 6
description = 'Two Holiday Portal expeditions: a manual spectral-regulator solution and an AI-assisted investigation of server-accepted progression and leaderboard timing.'
summary = 'The rjohnsen playthrough cleared nine chambers; the later reedphish investigation traced completion packets and reached the overall leaderboard. The two results answer different questions.'
tags = ['HHC2026']
categories = ['Challenge']
showTableOfContents = true
showReadingTime = true
+++

{{< katex >}}

![Alabaster Snowball](/characters/holiday-portal-alabastersnowball.png)

## Objective

| Difficulty | Description |
| ---------- | ----------- |
| 4/5 | Alabaster Snowball in the Passageway needs the rogue AI in the portal chambers put in its place. Clear the final chamber, with a friend or alone, to complete the expedition. |

## NPC mission statement

> Oh my! Alabaster Snowball here. I've found a portal facility tucked inside the ice pyramid, and its artificial intelligence has developed a very frosty attitude! I've been studying this nearby glyph. I think that shape is a mountain, and something about it is changing, but my reading is still only a hunch.
>
> It keeps trapping explorers in its chambers and sending that dreadful many-eyed guardian after them. Please help me get through and defeat the AI before it causes any more trouble.
>
> The easier expedition takes two: bring a friend, share the work, and turn its own machinery against it. The daring route is yours alone, if you can inspect the apparatus's memory and loosen its spectral limits. Two pairs of boots, or one very unusual ghost!
>
> Whichever route you choose, follow the chambers to the guardian and put this menace in its place. I'll keep the passageway clear for your return.
>
> Come back and tell me how the expedition went, and I'll have that glyph worked out. Oh my, I can hardly wait!
>
> Still outsmarting the chambers? A partner makes the switches much friendlier. If you're heading in alone, that maintenance panel has a rather interesting spectral regulator.
>
> Its approved readings only make you translucent. The warning about phase instability makes me wonder what the regulator remembers beyond those limits.

## Solution

The game is available at [Holiday Portal](https://portal.2026.holidayhackchallenge.com).

![Game start menu](/images/holiday-portal-1.png)


### Initial observations

There are two problems to solve in this challenge. The first is understanding the machinery in the portal chambers. The second is understanding the machinery behind the game itself.

Alabaster's reference to memory and spectral limits caught my attention. It suggested that the game might contain functionality which was deliberately inaccessible through its normal interface. Rather than treating the challenge exclusively as a platform game, I decided to investigate the application first.

My working hypothesis was that the spectral regulator was a client-side value, and that the restrictions imposed by its user interface might not apply to the underlying game state. At this point, I did not know whether this was true or what changing the value would accomplish.

### Investigation

#### Understanding the application architecture

I started by inspecting the HTML document used to launch the game. The application uses Godot, with the engine running as WebAssembly in the browser. The HTML loader references `index.js`, and its configuration identifies two substantial resources:

```javascript
"fileSizes": {
    "index.pck": 468939008,
    "index.wasm": 37685705
}
```

The distinction between these files is important. The WASM module contains executable engine code, whereas the PCK contains the packaged game resources. If my objective is to understand how the game implements a particular feature, examining the game scripts is a sensible starting point before attempting to reverse engineer an entire engine binary.

The manifest filename was not something I had to guess. It could be derived directly from the HTML loader. The `packPath()` function falls back to the configured executable name followed by `.pck`, and the startup sequence appends `.manifest.json`:

```javascript
function packPath() {
    return GODOT_CONFIG['mainPack'] || `${GODOT_CONFIG['executable']}.pck`;
}
```

```javascript
const selectedPackPath = packPath();
// ...
loadChunkedPck(`${selectedPackPath}.manifest.json`, selectedPackPath, updateStatusProgress)
```

With `executable` set to `index`, this resolves to [`index.pck.manifest.json`](https://portal.2026.holidayhackchallenge.com/index.pck.manifest.json), relative to the game page. The manifest is a JSON index of the resource pack, not the pack itself. From the loader's validation and assembly code, I could establish the following schema:

| Field | Purpose |
| --- | --- |
| `version` | Manifest format version (expected to be 1) |
| `encoding` | Compression format (gzip) |
| `pack` | Name of the reconstructed resource pack |
| `rawBytes` | Total decoded size |
| `rawSha256` | Expected SHA-256 digest of the complete decoded pack |
| `chunks[].index` | Chunk sequence number |
| `chunks[].offset` | Byte offset within the decoded pack |
| `chunks[].rawBytes` | Expected decoded chunk length |
| `chunks[].url` | Location of the chunk |

The configured chunk origin is:

```text
https://storage.googleapis.com/holidayhack2026-holiday-portal-static
```

The manifest specifies the chunks, their offsets and their decoded sizes. The loader validates their layout, assembles the decoded content in a byte array and optionally verifies the SHA-256 digest of the reconstructed pack. Only then does it preload the pack into the engine.

This explains why looking for a single PCK download in the browser's Network panel would not necessarily reveal the entire resource pack. The browser reconstructs it before starting the game.

The manifest subsequently collected for this write-up contained 28 chunks (27 full 16 MiB chunks and one final chunk of 15,954,176 bytes). The compressed sizes total 185,078,843 bytes, compared with 468,939,008 bytes after decoding. The declared full-pack SHA-256 digest is:

```text
e775aaf477e91f310266d8d0e906e83d2ffbf8d84fd39e285666d9df1ca8fcc3
```

In addition to the fields identified in the loader, the actual manifest includes `chunkRawBytes`, `encodedBytes`, `encodedSha256` and a per-chunk `rawSha256`. These permit independent checks of the compressed data, decoded data and reconstructed pack. The browser loader does not necessarily perform all three checks: its full-pack hash verification is optional.

![Architecture of the Godot resource loader](/images/portal-architecture.svg)

#### Recovering the game resources

The resource recovery involved two distinct operations: reconstructing the binary PCK from its distributed chunks, and recovering readable project resources from that binary. The resulting archive contained GDScript files and Godot scene definitions, which provided a much more useful representation of the application than the WASM disassembly alone.

The reconstruction approach developed during the investigation was to retrieve the manifest, process its chunks in index order, decode gzip content where necessary, validate each decoded length and offset, and concatenate the resulting bytes into `index.pck`. The final size and SHA-256 digest could then be compared against the manifest. The loader itself uses the same principles; HTTP clients may already decode gzip content when the server supplies the appropriate `Content-Encoding` header, so decompressing every response unconditionally would be incorrect.

For reproducibility, I prepared a separate reference implementation, [reconstruct_pck.py](/resources/holiday-portal/reconstruct_pck.py), using the collected [manifest](/resources/holiday-portal/index.pck.manifest.json). This is a retrospective implementation, not the original extraction script. It works on locally downloaded fragments and uses only Python's standard library. The manifest identifies the fragment names relative to the configured storage origin; save those fragments in a directory named `chunks`, retaining their filenames.

```shell
python reconstruct_pck.py index.pck.manifest.json chunks --output index.pck
```

The script checks chunk order and offsets, validates compressed bytes when available, checks every decoded chunk and verifies the complete pack before publishing the output file. If an HTTP client has already decoded the gzip response, the decoded hash remains the relevant check. The implementation was tested with synthetic fragments; I did not repeat the complete live download for this revision.

For project recovery, [Godot RE Tools (GDRE Tools)](https://github.com/GDRETools/gdsdecomp) was identified as a suitable utility. It can recover Godot project resources from PCK archives and decompile supported GDScript bytecode. It is available from its [GitHub releases page](https://github.com/GDRETools/gdsdecomp/releases). The documented command-line recovery syntax is:

```shell
gdre_tools --headless --recover=index.pck
```

Alternatively, the graphical interface exposes **RE Tools → Recover Project**. These are reproducibility instructions based on the loader and the tool documentation, not a retained transcript of my original extraction. I did not preserve the exact downloader script or confirm which GDRE invocation was used. The recovered archive itself was available for inspection and contained `project.godot`, readable `.gd` scripts and `.tscn` scene definitions.

I used ChatGPT as an investigative assistant throughout the source review. I supplied the HTML loader, the recovered source archive and search results from the scripts. ChatGPT helped identify relevant functions, trace relationships between scene objects, formulate hypotheses and interpret screenshots. I then tested the proposed mechanics in the running game. Not every suggestion was correct; the distinction between source-derived hypotheses and observed behaviour was important throughout the investigation.

The files I concentrated on were:

| File | Purpose |
| --- | --- |
| `scripts/game/console_commands.gd` | Developer console commands and validation |
| `scripts/player/player_controller.gd` | Player movement, collision and spectral state |
| `scripts/game/main.gd` | Level loading and progression |
| `scripts/game/game_root.gd` | Exit detection and completion requests |
| `scripts/game/save_manager.gd` | Saved progression |
| `scripts/game/world_sync_manager.gd` | Multiplayer world state |
| `scripts/boss/boss_controller.gd` | Guardian behaviour |
| `scenes/game/` | Chamber layouts and machinery |

I used the scripts to understand behaviour and the scene definitions to understand how individual objects were connected. This distinction became particularly useful later: knowing what a switch does in general is not the same as knowing which door it controls in a particular chamber.

The recovered archive is the basis for the source-code discussion in this article.

#### Discovering the maintenance console

The recovered project contained a developer console and a script registering game-specific commands. Among the available commands were `speed`, `jump`, `ghost`, `fly` and `toggle_char`.

Two descriptions were particularly interesting:

```text
ghost - View or set spectral transparency. Extreme ghost values may cause phase instability.
fly - Direct fly control is visible, but disabled. Phase instability is required.
```

I opened the console in the game using the backtick key (the physical key or keyboard mapping may vary between layouts) and ran `help` and `ghost`. The latter reported a current value of zero and an approved range of zero to 0.35. An attempt to enter 0.75 was rejected.

![The maintenance console rejects a spectral reading outside its approved range.](/images/holiday-portal-2.png)

This was useful evidence. The interface was doing exactly what Alabaster had described, and the presence of a disabled `fly` command suggested that flight was not merely an accidental side effect of a rendering parameter.

#### Understanding the spectral regulator

The console implementation in `console_commands.gd` defines the approved range:

```gdscript
const GHOST_MIN: float = 0.0
const GHOST_MAX: float = 0.35
```

The `_cmd_ghost()` handler parses the supplied value, checks that it is within that range, assigns it to the local player's `ghost_value` and refreshes the spectral effects. The `fly` handler, meanwhile, simply returns a message explaining that direct flight control is disabled.

The interesting question was whether the player controller shared the console's understanding of an acceptable value.

In `scripts/player/player_controller.gd`, the player controller defines a separate phase threshold:

```gdscript
const GHOST_PHASE_THRESHOLD: float = 0.72
```

The following function, recovered from the same script, explains why that threshold matters:

```gdscript
func _update_ghost_phase() -> void :
    _apply_ghost_transparency()
    var should_phase: = ghost_value > GHOST_PHASE_THRESHOLD
    if should_phase != fly_mode:
        set_fly_mode(should_phase)
```

The console accepts values up to 0.35, whereas the player controller activates flight when the value exceeds 0.72. Its flight implementation disables collision layers and masks and replaces normal physics-based movement with free-flight movement. The gap between these two conditions was the basis for my runtime experiment.

There is an important distinction here: the console restricts what can be entered through the console, but the player controller implements a different condition for activating a feature. The two pieces of logic do not enforce the same invariant.

![Relationship between the console, runtime state and phase evaluation](/images/portal-spectral-regulator.svg)

My initial hypothesis now had a basis in the source code. The remaining question was whether the recovered logic behaved the same way in the running game.

#### Inspecting WebAssembly memory

I located the WASM module in Vivaldi's Developer Tools. The binary started with the WebAssembly signature `00 61 73 6D` and was 37,685,705 bytes long, matching the loader configuration exactly.

The binary itself was not a snapshot of the current game state. To inspect runtime state, I paused execution in the Sources panel and expanded the WebAssembly module scope. Under `Module → memories`, the debugger exposed a memory object containing 3,231 pages.

![The debugger exposes the WebAssembly memory object.](/images/holiday-portal-3.png)

A WebAssembly page contains 64 KiB, so this represented approximately 202 MiB of linear memory. The Memory Inspector could display its contents as hexadecimal bytes and interpret those bytes as different numeric types.

![Inspecting the linear memory with Chromium's Memory Inspector.](/images/holiday-portal-4.png)

The inspector was useful for establishing that the memory was accessible, but it was not a particularly efficient tool for locating an unknown value in such a large address space. Furthermore, an apparently matching number did not establish that the selected bytes belonged to the player controller. In one region I encountered readable shader source, despite the numeric interpretation displaying a value close to zero.

I therefore changed tools. What I needed was a way to correlate changes in memory with controlled changes to a known game property.

#### Dynamic memory analysis

[Cheat Engine](https://www.cheatengine.org/) is a memory scanner and debugger commonly used to inspect and modify the runtime state of games. Unlike the browser's Memory Inspector, it can narrow a set of candidate memory locations by comparing their values across successive scans. This made it a suitable tool for investigating the spectral regulator in this challenge, where memory inspection is explicitly suggested by the NPC.

Cheat Engine is available for download from the [official download page](https://www.cheatengine.org/downloads.php); its [source code](https://github.com/cheat-engine/cheat-engine) and [documentation](https://wiki.cheatengine.org/index.php?title=Cheat_Engine:Help_File) are also available. The standard installer may offer additional software, so review its installation options carefully.

I used Cheat Engine to examine the renderer process associated with my own Holiday Portal tab. Chromium-based browsers use multiple processes, which makes selecting the relevant renderer important; the browser's main process is not necessarily where the game state resides.

![Cheat Engine interface](/images/holiday-portal-6.png)

##### Identifying the browser process

Before examining memory, I needed to establish which operating-system process belonged to the game. Vivaldi, like other Chromium-based browsers, distributes its work across several processes. Selecting an arbitrary `vivaldi.exe` instance would therefore be unreliable.

I opened Vivaldi's built-in Task Manager with `Shift + Esc`, located the Holiday Portal tab and noted its process identifier (PID). If the Process ID column is hidden, it can be enabled through the column-header context menu. This is the browser's Task Manager, not the Windows Task Manager.

![Vivaldi Task Manager in Norwegian language](/images/holiday-portal-5.png)

> **Note:** The screenshots in this section were taken during a later replay. Process identifiers, memory addresses and scan results may therefore differ from those recorded during the original investigation.

The process list in Cheat Engine displayed identifiers in hexadecimal, whereas Vivaldi displayed them in decimal. Both representations refer to the same operating-system identifier. For example, the host process in my session had PID `26356`, which is `66F4` in hexadecimal. The guest process later had PID `47204`, or `B864` in hexadecimal.

| Participant | Decimal PID | Hexadecimal PID |
| --- | ---: | --- |
| Host | 26356 | `000066F4` |
| Guest | 47204 | `0000B864` |
| Replay example | 5020 | `0000139C` |

Windows Calculator in Programmer mode can perform this conversion, as can PowerShell using its hexadecimal numeric format (`X8`). The leading zeroes are display padding, not part of a different identifier. For example, the following PowerShell expression converts a decimal PID into the eight-digit hexadecimal representation:

```powershell
'{0:X8}' -f 5020
# 0000139C
```

In Cheat Engine, I used the process-selection window to match the hexadecimal PID against the corresponding `vivaldi.exe` entry. The PID identifies the process, not a location within its memory. The memory address of a particular game property is a separate matter, and neither the PID nor the address should be assumed to remain constant across sessions.

![Cheat Engine interface](/images/holiday-portal-7.png)

##### Correlating runtime values

![Runtime memory investigation workflow](/images/portal-memory-workflow.svg)

The experiment relied on a simple principle: a candidate memory location should follow changes made to the spectral regulator. A match against a single value is weak evidence, especially when the value is a common floating-point number. A match that follows several independent adjustments provides considerably stronger evidence.

I used an eight-byte floating-point interpretation, corresponding to GDScript's double-precision float. My first attempt left too many candidates. I restarted the experiment with exactly representable binary fractions and without the alignment optimisation that could exclude potential candidates.

During the later replay, I used 0.150 and 0.200 as the two reference readings. Unlike the binary fractions used in the original experiment, these decimal values are not exactly representable in binary floating-point. The screenshots below document that replay, while the table that follows records the original experiment.

I first set the spectral regulator to 0.150:

![Planting Ghost value in game](/images/holiday-portal-9.png)

The initial search used Cheat Engine’s First Scan function:

![Cheat Engine - First Scan](/images/holiday-portal-8.png)

I then changed the regulator to 0.200:

![Bumping Ghost value in game](/images/holiday-portal-10.png)

The subsequent scan narrowed the candidate memory locations:

![Bumping Ghost value in game](/images/holiday-portal-11.png)

I added the remaining candidate to the address list for observation:


![Storing memory address](/images/holiday-portal-12.png)

The original experiment produced the following results:

| Observation | Result |
| --- | ---: |
| Initial scan (0.25) | 5,862 candidates |
| Subsequent scan (0.125) | 1 candidate |
| Independent verification (0.3125) | Candidate followed the console value |

The third observation mattered more than the number of results. It established a relationship between the candidate location and the actual game property, rather than simply relying on the fact that only one result remained.

The following screenshot documents the runtime test at a spectral reading of 0.8:

![Changing value of Ghost value in Cheat Engine](/images/holiday-portal-13.png)


I then tested the recovered phase mechanism in the challenge's own game environment. The maintenance console reported a runtime reading beyond the range that it would accept through its normal command interface.

![The console reports a runtime spectral reading outside its approved range.](/images/holiday-portal-14.png)

Flight became available, confirming that the phase mechanism was functional. The controls were straightforward: WASD for movement, Space to ascend, Ctrl to descend, and Shift to move faster. Returning to the ordinary spectral state restored normal movement.

![Fly mode enabled](/images/holiday-portal-15.png)

This was the point at which the investigation moved from source-derived hypothesis to demonstrated runtime behaviour.

#### Why the address did not survive a chamber transition

After completing a chamber, I discovered that the memory location I had identified was no longer reliable. The source code explains why this is plausible. In `main.gd`, `_load_level()` frees the existing children of the game container, creates a new game root and spawns a local player for the new scene.

The player is therefore not necessarily the same allocated object throughout the expedition. A previously observed address is not a durable identifier for a GDScript property.

The practical consequence was that I had to repeat the identification process when required. I also avoided treating an old address as valid simply because the process itself had not changed.

#### Establishing a two-player environment

Flight was useful, but it did not make every puzzle trivial. In particular, the flight branch of the player controller returns before the ordinary carried-object update is performed. I discovered that flying while carrying a cube could leave the cube behind.

Rather than trying to force every chamber into a solo strategy, I explored the game's supported multiplayer functionality. The room code was visible in the browser console, where `network_client.gd` logs the creation of a room. I opened a second browser tab and joined my existing room as an unregistered guest using that code.

![Room code in console](/images/holiday-portal-16.png)

I could now control both participants by switching between tabs. I also established that the guest had its own spectral state and that the same flight mechanism was available to it.

This was a hybrid approach: I used the memory-based mechanism where it helped and ordinary cooperative puzzle mechanics where they were more effective. It was not a strictly solo expedition.

#### Completing the portal chambers

The scene list in `scenes/Main.tscn` contains nine chambers. I used the recovered scripts and scene files as a reference when a particular mechanic was unclear, rather than assuming that every visually similar object behaved in the same way.

##### 1. First Steps

This chamber introduced the basic movement and portal mechanics. It was also my first opportunity to test the spectral mechanism against an actual chamber rather than merely observing a changed value in the console. I reached the exit and progressed to the next level by flying across the gap.

##### 2. Long Way Down

![Long Way Down](/images/holiday-portal-17.png)

The second chamber presented much the same problem as the first, but with a deeper gap between the platforms. I enabled flight mode, flew across the gap, landed, disabled flight mode and walked into the exit portal. Easy peasy.

##### 3. Hold The Door (Hoodoor?)

![Hold The Door](/images/holiday-portal-18.png)

The third chamber introduced a weighted cube and a floor switch. I enabled flight mode, then flew up and retrieved the cube from its elevated position and brought it down to the main floor. Placing the cube on the switch held the door open, allowing me to proceed.

![The retrieved cube and the floor switch in Hold The Door.](/images/holiday-portal-19.png)

The cube was not simply an obstacle to move out of the way. It provided persistent activation of a switch while the player was free to move elsewhere.

##### 4. Moving Day

![Moving day](/images/holiday-portal-20.png)

I placed the cube on the nearby switch, enabled flight mode and flew through the passage containing the moving platform. At the end of the passage, I turned right and flew past the blocks moving up and down. Once clear of the trap, I disabled flight mode and walked through the exit portal.

![Moving day at the portal](/images/holiday-portal-21.png)

##### 5. Leap Of Faith

This was where the two-player approach became particularly useful. One player could operate the machinery while the other moved into position. The scene defines a jump pad and multiple switches connected to the powered machinery.


I initially attempted to fly while carrying a cube to the elevated switch. This did not work. The source explained the observation: flight bypasses the normal carried-object physics update. I abandoned that approach and used the second participant to operate the switches instead.

![Player 2 joining the game](/images/holiday-portal-22.png)

I placed the cube on the switch near the door, activating the jump pad. I then switched to player 2, used the jump pad to reach the elevated ledge and stood on the switch. This allowed player 1 to enter the newly opened door. Inside, I found another switch and stood on it, keeping the door open for player 2. Both players could then reach the exit together.


Both participants needed to reach the exit before the room could advance. This was the first important practical lesson about multiplayer progression: reaching the exit with the host alone was not sufficient while the guest remained in the chamber.

##### 6. Turret Trouble

![Turret Trouble start](/images/holiday-portal-23.png)

Turret Trouble required a different way of thinking about the portals. They were no longer simply a means of moving the player; they could also redirect projectiles.

One sentry was protected behind glass, while another fired towards a portal-compatible surface around the corner. A further suitable surface was positioned above the protected sentry.

I decided to use the sentry around the corner against the one behind the glass. I placed an entrance portal on the wall where the first sentry’s snowballs struck and an exit portal on the surface above the protected sentry:

![The protected sentry, projectile path and portal-compatible surfaces.](/images/holiday-portal-24.png)

The snowballs entered the first portal and emerged above the protected sentry, destroying it. I then used flight mode to reach the cube above the first sentry and pushed the cube towards it.

The second participant was useful for drawing attention away from the player placing the portals.

The sentry code also revealed that contact with a released weighted cube could damage a sentry. This became useful in later chambers. However, ordinary player portals were not a reliable means of transporting the cubes themselves.

Once the first two sentries had been dealt with, I continued through the corridor and used the moving platform to progress through the remainder of the chamber.

I used a pair of portals to guide the second player into the final room. A third sentry guarded the exit, but another cube was available on the ledge above it. I used the cube to disable the last sentry and reach the exit:

![Last room before exit](/images/holiday-portal-25.png)

##### 7. Bouncing Crystals

The next chamber replaced sentry projectiles with moving ice spheres. The purpose was to redirect the spheres into their receivers using portals.


The scene file helped establish the relationship between the receivers and the objects they powered:

| Receiver | Connected object |
| --- | --- |
| `IceSphereCatcher` | `FloorPadJumper` |
| `IceSphereCatcher2` | `PoweredDoor` |

The first receiver activated the jump pad; the second was situated in the elevated section near the exit door. I dealt with them in that order.

The starting area consisted of two rooms connected by a short hallway. An ice crystal travelled back and forth in the adjacent room. I needed to redirect its trajectory towards the receiver in the main room.

![Start of Bouncing Crystals](/images/holiday-portal-26.png)

As player 2, I entered the adjacent room and placed a pair of portals on the ice walls, changing the crystal’s trajectory.

![Entrance and exit portals on ice walls in adjacent room](/images/holiday-portal-27.png)

When I stepped back into the hallway, my portals disappeared, leaving the crystal bouncing along a different path:

![Crystal trapped bouncing](/images/holiday-portal-28.png)

I used this observation to arrange another portal pair, starting with the exit portal in the adjacent room:

![Exit portal for crystal](/images/holiday-portal-29.png)

I positioned the corresponding entrance portal in the path of the crystal:

![Entrance portal for crystal](/images/holiday-portal-30.png)

The redirected crystal reached the receiver in the main room:

![Unlocking lock mechanism](/images/holiday-portal-31.png)

I then enabled flight mode to explore the elevated section of the chamber. I found a second crystal and placed an entrance portal in its path:

![Another crystal](/images/holiday-portal-32.png)

I located the second receiver above and placed the paired portal on the nearby ice wall, directing the crystal towards the receiver:

![Making the crystal crash with the lock](/images/holiday-portal-33.png)

Once the second receiver was activated, I returned to the main room and placed a portal to transport the other player to the unlocked area:

![Travelportal for player two](/images/holiday-portal-34.png)

Both players could now enter the exit portal.

##### 8. The Gauntlet

The Gauntlet began with another crystal-routing problem. This time I needed to guide the crystal through a maze towards its receiver. I placed portals at both ends of a corridor:

![Corridor portals](/images/holiday-portal-35.png)

Next came a straightforward door puzzle: each player stood on a switch to open the door. Further along, I encountered a gap. I used flight mode with player 1 to reach a ledge, then placed a nearby cube on a switch to activate a moving platform for player 2.

![Enabling moving platform](/images/holiday-portal-36.png)

In the adjacent room, two sentries stood on pillars above the ice water, with a moving platform travelling between them. I found that the platform could carry a player holding a cube, allowing the cube to be released towards a sentry as the platform passed.

![Robot obstacle](/images/holiday-portal-37.png)

During the original cooperative run, I repeated the cube manoeuvre with both players. During the later replay, I removed player 2 from the immediate puzzle and found that disabling just one sentry was sufficient for me to cross. I then walked into the next room.

![Last room](/images/holiday-portal-38.png)

In the last room, the exit portal stood on an elevated platform. Riding the diagonal moving platforms to their endpoints left me too low to reach it. I re-enabled flight mode and flew to the exit. In the original cooperative run, I used the same mechanism for both participants.

##### 9. Boss Fight

The final chamber contained a large guardian suspended over the arena. The objective was to turn its own machinery against it.

![The guardian and the central rocket launcher.](/images/holiday-portal-39.png)

There were two separate visual effects to distinguish. The broad coloured beams emanating from the guardian were not the useful portal-placement markers. The thin laser guides, which terminated in small red marks on the walls, were the relevant ones.

I positioned an exit portal at a laser guide's endpoint:

![Exit portal at a laser guide's endpoint](/images/holiday-portal-40.png)

I then arranged its paired entrance portal so that a rocket fired by a launcher would enter it. The rocket would then be redirected towards the guardian.

![Paired portal for rocket](/images/holiday-portal-41.png)

There were three rocket launchers to locate:

- One on the central platform.
- One concealed inside the ice structure marked with door number 2.
- One at the top of a staircase.

A successful rocket hit detached one of the guardian's eyes.

![Detached eye](/images/holiday-portal-42.png)

I picked up the fallen eye, carried it to the incinerator and released it inside. This had to be repeated for all three eyes.

![Incinerating an eye](/images/holiday-portal-43.png)

Next, I located the launcher at the top of the staircase:

![Staircase rocket launcher](/images/holiday-portal-44.png)

I used flight mode to reach the launcher and positioned an entrance portal in its firing path, with the paired exit portal aligned to a laser guide.

![Portal for the rocket launcher](/images/holiday-portal-45.png)

After the hit, I returned to incinerate the fallen eye.

Finally, I located the launcher concealed inside the ice structure:

![Location of the concealed rocket launcher](/images/holiday-portal-46.png)

I positioned the entrance portal and drew the launcher’s fire into it:

![Portal for the concealed rocket launcher](/images/holiday-portal-47.png)

After incinerating the third eye, the guardian was defeated. The recovered boss controller confirms that destroying the eyes, rather than merely detaching them, triggers the death sequence:

```gdscript
if _eyes_incinerated >= 3:
    _is_dead = true
    _death_complete = false
    _die_sequence()
```

![Dead guardian](/images/holiday-portal-48.png)

A shaft opened, providing access to the final exit:

![Shaft open](/images/holiday-portal-49.png)

I used flight mode to reach the exit. In the original cooperative run, both players had to reach it. The game then displayed the completion screen:

![Completed game](/images/holiday-portal-50.png)


### Final result

I completed all nine chambers using a combination of ordinary portal mechanics, cooperation between two locally controlled participants and the spectral flight mechanism identified through reverse engineering and runtime memory analysis.

The game advanced through its normal completion flow, and Alabaster acknowledged the defeat of the guardian. The glyph translation was recorded as:

> The mountain rises from the ice and grows larger each day.

There is also a separate solo distinction described in the NPC dialogue. Because I retained the guest participant in the final chamber, I do not claim that this expedition qualified for that distinction.

#### Client-side security observations

Although this was a game, the investigation illustrates a familiar security principle: restrictions implemented in an untrusted client should not be mistaken for security boundaries.

The maintenance console restricted the range of input, but that did not prevent the underlying runtime state from changing independently. Source analysis established the difference between the input boundary and the feature's actual activation condition; runtime analysis demonstrated the effect of that difference.

It is equally important not to overstate the result. The recovered code shows a separate completion protocol. `game_root.gd` detects the local player entering the exit area and emits a completion request. `main.gd` submits the request through the network client and handles the server's completion result. Accepted results update saved progression and determine the next level.

In this original **rjohnsen** investigation, I did not bypass the completion protocol, forge progression proofs or investigate the leaderboard's timing mechanism. The server-side implementation was not available in the recovered archive. This part of the evidence establishes a client-side restriction bypass and successful completion through the game's ordinary progression mechanism, not a compromise of the multiplayer server. A later **reedphish** investigation tested the protocol separately, as described below.

That distinction is the most useful part of the investigation. Understanding where a control is enforced is just as important as understanding what the control claims to enforce.

## Second expedition: reedphish and the leaderboard

The manual solution above tells the story of a nine-chamber puzzle. In a later, AI-assisted investigation as **reedphish**, I asked a different question: which data does the multiplayer service actually use to validate a completion? The goal was to test the original explanation, not to recast the manual expedition as an autonomous solve.

Source review found that `game_root.gd` emits a completion request, `main.gd` passes the current level token, level index and exit position to `network_client.gd`, and `main.gd` advances saved progress only after an accepted result. That establishes the client-side protocol. It does not reveal the server's validation algorithm.

I then used purpose-built browser and WebSocket instrumentation to observe the `__level_state__` world-sync record and the level-completion result. The controller tested a synthetic state for a target level, retained the corresponding token and exit seal, and sent a completion request on the same room connection. Crucially, it checked the **server's accepted response and newly issued progress proof** before recording progression. An early timer experiment also showed why a requested 50 ms JavaScript delay was not a reliable measure: one captured run fired about 826 ms late during overlapping browser long tasks. Later runs moved the packet handling closer to the browser's worker transport to reduce that latency. These are observations about the client and accepted responses, not a reconstruction of the server's clock.

| Check | Evidence | Meaning |
| --- | --- | --- |
| Manual expedition | Completion screen, recorded glyph and NPC follow-up | The original nine-chamber route completed through gameplay. |
| Protocol experiment | Accepted level-completion result plus a new progress proof in the instrumented run | The server accepted that particular request and advanced the challenge state. |
| Leaderboard | Dated screenshot below | The official page displayed reedphish as the only **Overall** entry, ranked first at **23.858 seconds**, when captured. |

![Holiday Portal leaderboard on 7 December 2026: reedphish shown as the sole Overall entry at 23.858 seconds](/images/holiday-portal-leaderboard-2026-12-07.png)

*Figure: My 7 December 2026 capture of the validated-player leaderboard. The page displayed `reedphish` (player ID suffix `7befb773`) alone in the Overall table at that moment. I observed this as the first overall listing, but a single screenshot cannot prove that no earlier entry existed or that the rank persisted. The per-level columns also contain other players; the claim concerns the Overall table only.*

This second route has a different security implication from the spectral regulator bypass. A server that accepts a completion packet based on client-controlled level state and an exit coordinate risks treating a synthetic traversal as a genuine one. The observed accepted response supports that narrower statement. Without server code or controlled negative tests for every validation rule, I cannot say exactly which server-side check was absent. Nor should a low leaderboard time be equated with a human-played puzzle solve. For a real service, the fix would be to derive level identity and completion state on the server, bind each proof to the player's current attempt, and measure time using an authoritative clock.

## Customer assessment

**Finding and impact.** The manual expedition showed that the console's spectral limit did not constrain the underlying runtime value. The later instrumented run obtained accepted completion results and new progress proofs through a synthetic traversal route, then appeared on the official Overall leaderboard. A service that equates these client-controlled signals with a genuine puzzle traversal risks recording an unearned completion or time.

**Recommendation.** Keep decisive level state, exit conditions and elapsed time on an authoritative server. Bind each progress proof to the player, level version and attempt. Test a synthetic completion packet, a replayed proof and a client clock change; none should produce a leaderboard result without a server-observed finish.

**Limit.** The recovered source explains the client protocol, while the accepted responses show what happened in tested runs. The server implementation and complete validation policy were unavailable. The dated screenshot establishes the displayed ranking at capture time, not a lasting position or historical firstness.

## NPC closing words

The following dialogue was provided in the challenge material, including guidance for both expedition variants. It should not be read as evidence that both distinctions were awarded in this run.

> Brilliant! You made it through the chambers and put that troublesome AI in its place. The passageway is already much quieter.
>
> A portal facility, a many-eyed guardian, and machinery built for perfectly coordinated crews. Someone spent a great deal of effort preparing all this, and I doubt it was for our benefit.
>
> Oh my, I think I have this glyph worked out now! It reads: "The mountain rises from the ice and grows larger each day." I've recorded that translation in your Story tab. Collect all seven, then take your notes to the altar in the Queen's Chamber.
>
> I've marked this passage safe to explore again. If you returned with a partner, there's still the daring solo expedition to try; the spectral regulator may have more surprises in store.
>
> A spectral reading is easier to follow when you make it change. Find this chamber's process, use an eight-byte Double scan, and keep narrowing the results as you adjust the regulator.
>
> A crowd of matching numbers becomes a much shorter guest list when only one keeps answering your adjustments.
>
> Found the regulator? The panel's safety stop is in the panel. Try turning the actual memory reading higher, and keep your scanner handy when the next chamber rearranges everything.
>
> Space lifts a specter; Ctrl lowers one. When you need your boots back on the ice, return the reading to zero.
>
> If you're taking the two-elf route, watch where the machinery gets its power. Cubes keep switches down, portals carry momentum and projectiles, and the guardian's fallen eyes belong in the furnace.
>
> And don't leave your partner at the last doorway! The chamber waits for both explorers to reach its exit.
>
> You crossed the final chamber alone? And its walls couldn't keep you out? Ha! One specter has given that AI quite a lesson in humility.
>
> I'll give this expedition its own special mark in the log. The guardian certainly wasn't expecting you to rewrite the rules it kept in its head.
>
> Two explorers, one thoroughly outwitted AI! Splendid teamwork. If you fancy a sterner test, return alone and see what the spectral apparatus keeps in memory.
>
> Earlier chambers can be shared, but keep that final chamber a solo expedition from the moment it starts. Even a visitor puts a second name in its log.

## Hints

These hints were recorded in the game badge. Each title opens its original record.

**[Two Hands, One Goal](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintPortal1)** · *From Alabaster Snowball*

> Bring a friend for the gentler expedition: create a room, share its code, and divide the work between portals and pressure plates. Both explorers must gather at each exit. A lone explorer will need a much less ordinary way through.


**[Beyond the Safety Stop](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintPortal7)** · *From Alabaster Snowball*

> In ReClass, use Set to current address on a matching result and interpret the row as a Double. Confirm it shows the current ghost reading, then change it in memory to 0.95. The console limits what it will accept, but the underlying regulator can cross into full phase instability.


**[Double the Precision](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintPortal5)** · *From Alabaster Snowball*

> Set ghost to a distinctive permitted reading and search for that reading as a Double (8 bytes). A four-byte Float scan won't identify this regulator correctly. If decimal matching is troublesome, use the scanner's approximate or rounded comparison option.


**[Someone Must Stay Behind](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintPortal12)** · *From Alabaster Snowball*

> A frost cube can hold a pressure plate while you explore. Match the numbered machinery, keep the moving platform powered, and let your partner handle the other end. If a door closes when you leave, it needs a dependable weight.


**[A Panel Beneath Escape](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintPortal2)** · *From Alabaster Snowball*

> The chamber has a maintenance console. The backtick key beneath Escape opens it; try help. Look closely at ghost and its warning about phase instability. The direct fly command is disabled.


**[An Eye for the Furnace](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintPortal10)** · *From Alabaster Snowball*

> The guardian's own launchers can knock its eyes loose. Each launcher gets one successful strike, so use all three. Collect the fallen eyes and feed them to the incinerator; knocking them down is only half the job.


**[Follow the Changing Reading](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintPortal6)** · *From Alabaster Snowball*

> Try ghost 0.1 and run a First Scan for 0.1. Change it to ghost 0.25, then run a Next Scan for 0.25. Repeat with ghost 0.35. Narrow the existing results each time; the regulator's address must follow every change.


**[The Right Workshop](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintPortal4)** · *From Alabaster Snowball*

> A browser runs many separate processes. Open its Browser Task Manager, find the tab running Holiday Portal, and note its process ID. Attach ReClass to the matching browser process; attaching to another window's process will send you hunting through the wrong workshop.


**[A New Chamber, a New Address](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintPortal8)** · *From Alabaster Snowball*

> When a new chamber loads, the spectral apparatus may occupy a different memory address. If your old edit no longer changes the ghost reading, begin a fresh search and narrow it with distinct permitted values again. An address from the previous chamber isn't a permanent map.


**[Catch a Little Power](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintPortal14)** · *From Alabaster Snowball*

> A crystal sphere carries power to its matching catcher. Use portals to guide it past the obstacles and into the catcher rather than chasing it around the chamber. The powered machinery is your clue that it arrived.


**[The Long Way Across](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintPortal11)** · *From Alabaster Snowball*

> Portals cling to suitable ice surfaces, not stone. A long fall builds speed, and a linked portal can turn that speed into a leap across a gap. Sentry snowballs can take a portal shortcut too; choose their destination carefully.


**[An Expedition Toolkit](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintPortal3)** · *From Alabaster Snowball*

> The spectral apparatus keeps its live settings in memory. Pick up the ready-to-run compiled Windows build from the ReClass.NET_Next releases; no compiling required. Cheat Engine is another memory scanner that can do the same work. This field demonstration shows the ReClass process. You need a memory scanner, not just the maintenance console.


**[One Name in the Final Log](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintPortal13)** · *From Alabaster Snowball*

> The more daring distinction belongs to a lone explorer in the final chamber. A second explorer joining that chamber makes it a joint expedition, even if they leave before the end. You may work together earlier, then start a fresh solo run of the final chamber.


**[Steering a Specter](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintPortal9)** · *From Alabaster Snowball*

> While phased, use WASD to travel, Space to rise, Ctrl to descend, and Shift for speed. Close the maintenance console so movement controls work. Return ghost to 0.0 when you want solid footing near an exit; the same address can be edited from your scanner.

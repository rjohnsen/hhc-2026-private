+++
title = 'Holiday Portal'
date = 2026-11-25T10:14:55+01:00
draft = true
description = 'Reverse engineering a Godot WebAssembly game, investigating its spectral regulator and completing nine portal chambers.'
summary = 'From a restricted developer console to runtime memory analysis and a two-player expedition through the portal facility.'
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

The loader retrieves `index.pck.manifest.json` and downloads the resource pack in chunks. The configured chunk origin is:

```text
https://storage.googleapis.com/holidayhack2026-holiday-portal-static
```

The manifest specifies the chunks, their offsets and their decoded sizes. The loader validates their layout, assembles the decoded content in a byte array and optionally verifies the SHA-256 digest of the reconstructed pack. Only then does it preload the pack into the engine.

This explains why looking for a single PCK download in the browser's Network panel would not necessarily reveal the entire resource pack. The browser reconstructs it before starting the game.

#### Recovering the game resources

I reconstructed and unpacked the resource pack and obtained a collection of GDScript files and Godot scene definitions. The recovered source archive provided a much more useful representation of the application than the WASM disassembly alone.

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

The recovered archive is the basis for the code excerpts in this article. I did not retain a complete command transcript of the original resource extraction, so I have not attempted to reconstruct one from memory.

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

In `player_controller.gd`, the spectral property is declared as a floating-point value. The same script defines a separate phase threshold. The player controller evaluates the spectral state and toggles flight when the phase condition changes. Its flight implementation disables collision layers and masks and replaces normal physics-based movement with free-flight movement.

There is an important distinction here: the console restricts what can be entered through the console, but the player controller implements a different condition for activating a feature. The two pieces of logic do not enforce the same invariant.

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

I used Cheat Engine to examine the renderer process associated with my own Holiday Portal tab. Chromium-based browsers use multiple processes, which makes selecting the relevant renderer important; the browser's main process is not necessarily where the game state resides.

The experiment relied on a simple principle: a candidate memory location should follow changes made to the spectral regulator. A match against a single value is weak evidence, especially when the value is a common floating-point number. A match that follows several independent adjustments provides considerably stronger evidence.

I used an eight-byte floating-point interpretation, corresponding to GDScript's double-precision float. My first attempt left too many candidates. I restarted the experiment with exactly representable binary fractions and without the alignment optimisation that could exclude potential candidates.

| Observation | Result |
| --- | ---: |
| Initial scan | 5,862 candidates |
| Subsequent scan after changing the regulator | 1 candidate |
| Independent verification using another approved reading | Candidate followed the console value |

The third observation mattered more than the number of results. It established a relationship between the candidate location and the actual game property, rather than simply relying on the fact that only one result remained.

I then tested the recovered phase mechanism in the challenge's own game environment. The maintenance console reported a runtime reading beyond the range that it would accept through its normal command interface.

![The console reports a runtime spectral reading outside its approved range.](spectral-verification.png)

Flight became available, confirming that the phase mechanism was functional. The controls were straightforward: WASD for movement, Space to ascend, Ctrl to descend, and Shift to move faster. Returning to the ordinary spectral state restored normal movement.

This was the point at which the investigation moved from source-derived hypothesis to demonstrated runtime behaviour.

#### Why the address did not survive a chamber transition

After completing a chamber, I discovered that the memory location I had identified was no longer reliable. The source code explains why this is plausible. In `main.gd`, `_load_level()` frees the existing children of the game container, creates a new game root and spawns a local player for the new scene.

The player is therefore not necessarily the same allocated object throughout the expedition. A previously observed address is not a durable identifier for a GDScript property.

The practical consequence was that I had to repeat the identification process when required. I also avoided treating an old address as valid simply because the process itself had not changed.

#### Establishing a two-player environment

Flight was useful, but it did not make every puzzle trivial. In particular, the flight branch of the player controller returns before the ordinary carried-object update is performed. I discovered that flying while carrying a cube could leave the cube behind.

Rather than trying to force every chamber into a solo strategy, I explored the game's supported multiplayer functionality. The room code was visible in the browser console, where `network_client.gd` logs the creation of a room. I opened a second browser tab and joined my existing room as an unregistered guest using that code.

I could now control both participants by switching between tabs. I also established that the guest had its own spectral state and that the same flight mechanism was available to it.

This was a hybrid approach: I used the memory-based mechanism where it helped and ordinary cooperative puzzle mechanics where they were more effective. It was not a strictly solo expedition.

#### Completing the portal chambers

The scene list in `scenes/Main.tscn` contains nine chambers. I used the recovered scripts and scene files as a reference when a particular mechanic was unclear, rather than assuming that every visually similar object behaved in the same way.

##### 1. First Steps

This chamber introduced the basic movement and portal mechanics. It was also my first opportunity to test the spectral mechanism against an actual chamber rather than merely observing a changed value in the console. I reached the exit and progressed to the next level.

##### 2. Long Way Down

The second chamber introduced a larger traversal problem. The flight capability made navigation easier. My notes do not preserve the precise route I took through these first two chambers, so I have not invented a sequence of portal placements for them.

##### 3. Hold The Door

The third chamber introduced a weighted cube and a floor switch. I retrieved the cube from its elevated position and brought it down to the main floor. Placing the cube on the switch held the door open, allowing me to proceed.

![The retrieved cube and the floor switch in Hold The Door.](hold-the-door.png)

The cube was not simply an obstacle to move out of the way. It provided persistent activation of a switch while the player was free to move elsewhere.

##### 4. Moving Day

Moving Day introduced moving platforms and the distinction between portal-compatible ice platforms and stone platforms. A weighted cube and switch were part of the machinery controlling the chamber. I used the level's traversal mechanics to reach the exit; the exact sequence of platform transfers was not retained in my notes.

##### 5. Leap Of Faith

This was where the two-player approach became particularly useful. One player could operate the machinery while the other moved into position. The scene defines a jump pad and multiple switches connected to the powered machinery.

![The starting area, with a cube positioned on a switch.](leap-of-faith.png)

I initially attempted to fly while carrying a cube to the elevated switch. This did not work. The source explained the observation: flight bypasses the normal carried-object physics update. I abandoned that approach and used the second participant to operate the switches instead.

Both participants needed to reach the exit before the room could advance. This was the first important practical lesson about multiplayer progression: reaching the exit with the host alone was not sufficient while the guest remained in the chamber.

##### 6. Turret Trouble

Turret Trouble required a different way of thinking about the portals. They were no longer simply a means of moving the player; they could also redirect projectiles.

One sentry was protected behind glass, while another fired towards a portal-compatible surface around the corner. A further suitable surface was positioned above the protected sentry.

![The protected sentry, projectile path and portal-compatible surfaces.](turret-trouble.png)

I placed a portal where the firing sentry's projectiles struck the wall and paired it with a portal above the protected sentry. This redirected the incoming projectiles towards the target. The second participant was useful for drawing attention away from the player placing portals.

The sentry code also revealed that contact with a released weighted cube could damage a sentry. This became useful in later chambers. However, ordinary player portals were not a reliable means of transporting the cubes themselves.

Once the first two sentries had been dealt with, I continued through the corridor and used the moving platform to progress through the remainder of the chamber.

##### 7. Bouncing Crystals

The next chamber replaced sentry projectiles with moving ice spheres. The purpose was to redirect the spheres into their receivers using portals.

![The first receiver and the jump pad in Bouncing Crystals.](bouncing-crystals.png)

The scene file helped establish the relationship between the receivers and the objects they powered:

| Receiver | Connected object |
| --- | --- |
| `IceSphereCatcher` | `FloorPadJumper` |
| `IceSphereCatcher2` | `PoweredDoor` |

I redirected the first sphere into its receiver, activating the jump pad. The second receiver was situated in the elevated section near the exit door, rather than in the starting room. I completed the second part of the puzzle and brought both participants to the exit.

##### 8. The Gauntlet

The Gauntlet contained a particularly awkward section: two sentries on separate pillars over an expanse of ice water, moving platforms, jump pads and weighted cubes.

![The sentry pillars, moving platform and weighted cubes.](the-gauntlet.png)

My first attempts involved carrying a cube onto a jump pad. The cube was repeatedly taken out of my hands. This was not a timing problem. The player controller's `apply_jump_boost()` explicitly drops a carried object and returns before applying the boost.

The solution was considerably simpler once I stopped trying to use the jump pads. I boarded the moving platform with a cube, waited until I passed a sentry and released the cube towards it. I repeated the manoeuvre with the second participant to deal with the other sentry.

The final traversal section contained two platforms moving diagonally through a deep room. Riding a platform to its lower endpoint left me below the elevated exit, and my attempts to jump directly from the moving platforms did not provide sufficient reach.

![The last traversal section of The Gauntlet.](gauntlet-final.png)

Rather than spending more time on an unverified jumping strategy, I used the already established flight mechanism for both participants and reached the exit. This was also practical confirmation that flight was not exclusive to the registered host.

##### 9. Boss Fight

The final chamber contained a large guardian suspended over the arena. The objective was to turn its own machinery against it.

![The guardian and the central rocket launcher.](boss-fight.png)

There were two separate visual effects to distinguish. The broad coloured beams emanating from the guardian were not the useful portal-placement markers. The thin laser guides, which terminated in small red marks on the walls, were the relevant ones.

I positioned an exit portal at a laser guide's endpoint and arranged its paired entrance portal so that a rocket fired by a launcher would enter it. The rocket would then be redirected towards the guardian.

There were three rocket launchers to locate:

- One on the central platform.
- One concealed inside the ice structure marked with door number 2.
- One at the top of a staircase.

A successful rocket hit detached one of the guardian's eyes. I picked up the fallen eye, carried it to the incinerator and released it inside. This had to be repeated for all three eyes.

The distinction between damaging the guardian and defeating it was important. The boss controller tracks the number of incinerated eyes and starts the final death sequence when that count reaches three. Simply knocking the eyes loose was not enough.

Once the guardian was defeated, a shaft opened. I used flight to bring both participants up the shaft and into the final exit portal. The expedition was complete.

### Final result

I completed all nine chambers using a combination of ordinary portal mechanics, cooperation between two locally controlled participants and the spectral flight mechanism identified through reverse engineering and runtime memory analysis.

The game advanced through its normal completion flow, and Alabaster acknowledged the defeat of the guardian. The glyph translation was recorded as:

> The mountain rises from the ice and grows larger each day.

There is also a separate solo distinction described in the NPC dialogue. Because I retained the guest participant in the final chamber, I do not claim that this expedition qualified for that distinction.

#### Security considerations

Although this was a game, the investigation illustrates a familiar security principle: restrictions implemented in an untrusted client should not be mistaken for security boundaries.

The maintenance console restricted the range of input, but that did not prevent the underlying runtime state from changing independently. Source analysis established the difference between the input boundary and the feature's actual activation condition; runtime analysis demonstrated the effect of that difference.

It is equally important not to overstate the result. The recovered code shows a separate completion protocol. `game_root.gd` detects the local player entering the exit area and emits a completion request. `main.gd` submits the request through the network client and handles the server's completion result. Accepted results update saved progression and determine the next level.

I did not bypass this protocol, forge progression proofs or investigate the leaderboard's timing mechanism. The server-side implementation was not available in the recovered archive. My evidence establishes a client-side restriction bypass and successful completion through the game's ordinary progression mechanism, not a compromise of the multiplayer server.

That distinction is the most useful part of the investigation. Understanding where a control is enforced is just as important as understanding what the control claims to enforce.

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

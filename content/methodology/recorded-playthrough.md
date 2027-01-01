---
title: "Recorded Story Mode playthrough"
description: "Five playable recordings of the rjohnsen4 campaign, with objective coverage, live interventions and verification limits"
date: 2027-01-01
showTableOfContents: true
---

{{< lead >}}Five recordings follow a fresh Story Mode player from Orientation to Santa. The difficult moments show how the analyst and Codex diagnosed the live game, corrected the agent and checked the result.{{< /lead >}}

## Who played, and what the videos prove

The recorded player was **rjohnsen4**. My original manual investigations and writeups used **rjohnsen**. Development and rehearsal of the AI-assisted engine also used **reedphish**, **rjohnsen1**, **rjohnsen2** and **rjohnsen3**. Those accounts helped test routes and solvers; their earlier achievements are not presented as fresh completions by rjohnsen4.

In the Holiday Portal segment, the name **Reedphish** appears in the challenge interface. That visible label should not be mistaken for evidence that the Story campaign switched players. The recorded campaign used rjohnsen4; the Portal's displayed name is a separate observation. The [earlier reedphish leaderboard investigation](/articles/holiday-portal/#second-expedition-reedphish-and-the-leaderboard) is also a separate run.

This was a **reference-assisted** playthrough. Codex used the manual writeups, challenge adapters and live responses to guide the game. The videos show a working browser run and the human–AI repair loop; they do not show an agent independently discovering every solution. The verification checks were kept separate: a technical challenge response, an NPC conversation, a Story objective marker and the endgame record can disagree. The commentary below comes from the contemporaneous agent run and badge checks; it does not assign timestamps to footage that has not been independently indexed frame by frame.

| Part | Recorded objectives or ending | What to watch for |
| --- | --- | --- |
| [1](#part-1--the-first-five) | Orientation, Holiday Hack Hero, Sorting, SARIF, DTMF | The first five Story gates and their follow-up checks. |
| [2](#part-2--out-to-the-pyramid) | Santa's Game of Ice, Holiday Hack Z, CLI Whetstone, Holiday Portal, 3D Jigsaw Pyramid | Five varied challenge surfaces along the pyramid route. |
| [3](#part-3--through-the-gallery) | Reversing Introduction, Buffer Overflow, 5n4ck3y, SQL Injection, Race Condition | Five technical investigations before the glyph and command areas. |
| [4](#part-4--the-command-chain) | The Eight Glyph, Kubernetes Introduction, 3D Printer, Cold Trail, Prishing | Session attribution and temporary-instance handovers required live diagnosis. |
| [5](#part-5--grounding-frostlink) | FrostLink Router, NemetwIISt, NemetwIISt: Security Desk, FrostLink Sabotage, End Game | Firmware analysis, a bonus-case caveat, a repaired safety-control bug and Santa's ending. |

## Part 1 — The first five

{{< playthrough-video id="uQ7YNRyTfRU" title="Part 1: Orientation, Hero, Sorting, SARIF and DTMF" >}}

The route begins with [Orientation](/articles/holiday-hack-orientation/) and proceeds through [Holiday Hack Hero](/articles/holiday-hack-hero/), [the Shared Responsibility Sorting Game](/articles/the-shared-responsibility-sorting-game/), [SARIF](/articles/sarif/) and [DTMF](/articles/dtmf/). The agent checked challenge results and NPC follow-up instead of treating a selected terminal or an old badge as a new solve. DTMF's accepted result survived a slow return from the badge page; the lifecycle handling was subsequently corrected so that this delay could not erase an accepted result.

## Part 2 — Out to the pyramid

{{< playthrough-video id="yEGty31M0ek" title="Part 2: Ice, Holiday Hack Z, Whetstone, Holiday Portal and Jigsaw" >}}

This segment covers [Santa's Game of Ice](/articles/santas-game-of-ice/), [Holiday Hack Z](/articles/holiday-hack-z/), [CLI Whetstone](/articles/cli-whetstone/), [Holiday Portal](/articles/holiday-portal/) and [3D Jigsaw Pyramid](/articles/3d-jigsaw-pyramid/). Ice needed its visible *Begin Relight the Toyshop* control activated before the solver could continue. The Portal replay belongs to this campaign; it should not be conflated with the earlier reedphish leaderboard result or taken as proof that rjohnsen4 received the same ranking.

## Part 3 — Through the gallery

{{< playthrough-video id="OLrMrzXBodk" title="Part 3: Reversing, Buffer Overflow, 5n4ck3y, SQL Injection and Race Condition" >}}

The five objectives are [Reversing Introduction](/articles/reversing-introduction/), [Buffer Overflow](/articles/buffer-overflow/), [5n4ck3y](/articles/5n4ck3y/), [SQL Injection](/articles/sql-injection/) and [Race Condition](/articles/race-condition/). On the way through the Passageway, the north-arrow movement key failed at a junction while `w` still moved the player. The navigation code learned that observed alternative. The SQL adapter also had to reject a login response that returned to the form instead of establishing an authenticated session. Both corrections were checked against the live route before the segment was counted complete.

## Part 4 — The command chain

{{< playthrough-video id="H5AcCrcxNsw" title="Part 4: Eighth Glyph, Kubernetes, 3D Printer, Cold Trail and Prishing" >}}

[The Eight Glyph](/articles/the-eight-glyph/) and [Kubernetes Introduction](/articles/kubernetes-introduction/) passed their Story checks. [3D Printer](/articles/3d-printer/) exposed an attribution problem: HomeForge returned **CLUSTER HALTED**, but the game's objective marker was absent. A challenge-domain session had survived from an earlier visit, and the authorisation name in the response did not match the current launch name. After resetting only HomeForge's session and replaying the login and stop through the visible form, the Story marker and Piney's closing dialogue appeared. These observations do not isolate which change delivered the badge; the original HTTP 200 alone was insufficient evidence of this player's completion.

[Cold Trail](/articles/cold-trail/) and [Prishing](/articles/phrishing/) each used a temporary GateXOR instance. GateXOR had to retire the preceding instance before provisioning the next one, which outlasted the worker's first wait. The analyst and Codex inspected the launcher, waited for its live target, and resumed the saved solver state. A duplicate launch during Cold Trail caused a task-conflict notice; the original job continued and eventually supplied the instance. Both objectives were counted only after their technical work, Story markers and NPC follow-up were observed.

## Part 5 — Grounding FrostLink

{{< playthrough-video id="vgCCd6LVwb0" title="Part 5: FrostLink Router, both NemetwIISt cases, FrostLink Sabotage and End Game" >}}

[FrostLink Router](/articles/frostlink-router/) needed a temporary instance and local Kali tooling to unpack and rebuild the firmware. The first local attempt could not start WSL; after that environment was made available, a retry found that the firmware had already downloaded and the bench would not issue a second download. The solver was changed to resume from the validated file in the current player scope. It then booted the modified firmware, decoded the uplink, received the Story marker and obtained Tangle's closing dialogue.

For [NemetwIISt](/articles/nemetwiist/), the live terminal opened even though the expected `spokeToJared` marker was missing. The Windows guest needed time to boot before the scoped command-execution check worked. A coupon read from the running challenge was accepted by its storefront and the Story marker appeared. **Jared's fresh dialogue could not be verified**: subsequent clicks produced no completed response and no conversation marker. The agent record preserves that gap instead of claiming an NPC exchange. [NemetwIISt: Security Desk](/articles/nemetwiist-security-desk/) then completed its five evidence questions, Story marker and Chris Davis follow-up.

[FrostLink Sabotage](/articles/frostlink-sabotage/) reached the release chain and repaired the physical control board, yet the emergency stop stayed locked. The retry exposed a code defect: the solver's substring check found “Armed” inside **“Disarmed”** and skipped the two safety switches. A tested whole-word check corrected the state machine. The subsequent live run armed the controls, received the accepted mission result and Story marker, and heard Angel's closing account.

The [ending](/articles/end-game/) required travel to **Castle Approach** and then the in-world `approach-entry` exit: Castle Entry had no unlocked map pin. Entering the room triggered Santa's dialogue and the credits. The game showed separate Santa-contact, game-completion and credits markers. This is the fifth *milestone* in Part 5; it is the narrative ending, not a fifth technical objective.

## Result and evidential limit

At the end of the rjohnsen4 run, the live Story profile showed completion markers for **all 23 objectives in the agent's ordered campaign after Orientation**, plus Orientation's own completion and the three ending markers. The recordings and run checks demonstrate a reference-assisted playthrough with visible failures, corrections and accepted results. They do not establish that every method was discovered without the manual writeups, that every NPC delivered a fresh response, or that an older leaderboard result belongs to this player. The [methodology](/methodology/) and [security assessment](/report/) explain how those boundaries affect the published claims.

---
title: "Technical reverification of six badge imports"
description: "Fresh challenge replays and archived run evidence behind six completed objectives"
date: 2026-12-14
showTableOfContents: true
---

The first agent evidence audit found six objective lifecycle records whose technical-success transition had been **inferred from a completed CTF badge**. That transition established completion in the badge, but it did not show how the challenge was solved. I revisited the underlying evidence and ran four challenges again on 14 December 2026. The other two already had archived technical runs. The [bounded evidence ledger](/resources/agent-technical-reverification.json) links every observation to a SHA-256 digest of its local source record.

This is a provenance correction, not a claim that the badge imports became independent agent discoveries. The lifecycle files retain their original classification; this page records the separate technical checks.

| Objective | Technical evidence beyond the badge | Scope of the claim |
| --- | --- | --- |
| [Holiday Hack Orientation](/articles/holiday-hack-orientation/) | [Fresh HumanCHECK replay](/resources/technical-evidence/objOrientation.json): eight tiles reviewed, none selected, and the challenge displayed its success text. | Visual tile judgement was AI assisted; a pre-existing badge played no part in the technical check. |
| [Buffer Overflow](/articles/buffer-overflow/) | [Fresh platform run](/resources/technical-evidence/objBuffer.json): a new session advanced from 0/9 to 9/9 accepted steps and returned a final message. | The solver contains challenge-specific programmes and known answers. It executed the exploit chain; it did not independently derive every constant. |
| [Holiday Hack Hero](/articles/holiday-hack-hero/) | [Fresh Expert run](/resources/technical-evidence/objHero.json): 402 hits, no misses, 100% accuracy and HTTP 200 with `success` and `challenge_completed`. | The agent used the game's exposed note schedule and hit handler. This is a client-state automation result. |
| [3D Printer](/articles/3d-printer/) | [Fresh HomeForge run](/resources/technical-evidence/objPrinter.json): live capture analysis, both authentication stages and HTTP 200 `CLUSTER HALTED` for reedphish. | The video and printed code were read with visual assistance. The campaign adapter still requires that assistance. |
| [CLI Whetstone](/articles/cli-whetstone/) | [Archived finale](/resources/technical-evidence/objWhetstone.json): `won: true`, 12/12 correct and 60 points against a highest bot score of 29. | The solver used an answer database informed by the manual writeup and live feedback. |
| [Holiday Portal](/articles/holiday-portal/) | [Archived protocol run](/resources/technical-evidence/objPortal.json): a server-accepted level completion, final progress token and visible leaderboard rows. | This record verifies that run. Other levels and timing claims require the separate evidence in the article. |

## Fresh replay method

For Buffer Overflow, the harness checked that the new challenge session started with zero completed steps **before** running the solver. It recorded nine accepted step events and queried the final session state. For Holiday Hack Hero, it selected Expert, ran the note handler against the live schedule, waited for the result scene, and captured the completion response. The badge was already complete, so a badge lookup could not serve as a fresh result.

HumanCHECK presented the same eight non-human characters in a different order between sessions. I checked the actual tile image, selected none and observed the challenge's own confirmation. The image below is from the successful replay.

![HumanCHECK asks for a human; all eight tiles depict game characters, a robot, Santa or a snowman.](/images/agent-verification/orientation-tiles.png)

For HomeForge, the device-list API exposed `Maintenance` beyond the visible printer list. Its video disclosed maintenance access. From a fresh `MFA.zip` download, the capture parser counted **304,117 packets** and decoded **60 keyboard reports**. A corrected username candidate and a unique password from those reports passed the first administrator stage. Rendering **55,317 extrusion segments** revealed the second factor. The resulting MFA submission reached the administrator dashboard, and the emergency-stop POST returned HTTP 200 with `CLUSTER HALTED` and named reedphish as the authorising user.

![Extrusion paths rendered from the live HomeForge diagnostic capture, revealing the printed MFA code.](/images/agent-verification/printer-render.png)

![HomeForge confirms that the emergency stop was engaged by reedphish.](/images/agent-verification/printer-shutdown.png)

The public evidence files contain counts, status checks and hashes. They omit the live browser session, passwords, progress tokens and raw diagnostic capture.

## A verification failure that changed the tool

The first Holiday Hack Hero adapter could return success from a **previously completed badge** as soon as a new Expert song started. That was a false-positive path. During reverification, a narrow timing window also produced a local score below the 95% threshold. A later run hit every note, but an early result-scene read closed the frame before the server answered; its local 100% score was not accepted as proof. The corrected [solver and adapter](/methodology/agent-source/#reverification-revision) wait for a decided result screen **and** a successful response from the completion endpoint. The final run met both conditions.

These failures are useful evidence about the workflow: an agent must know whether it is seeing a prior badge, a local animation, an HTTP response or the official objective state. Each supports a different claim.

## What remains unproven

The six objectives now have technical corroboration outside their imported lifecycle records. This does **not** mean that one unattended command solved all 22 objectives, that every method was discovered without the manual writeups, or that the HomeForge visual work was completed by the deterministic campaign adapter. The strongest defensible description remains **an AI-assisted security investigation with specific automated runs and explicit human validation**.

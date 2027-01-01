---
title: "Agent source appendix"
description: "Purpose, architecture and reviewer instructions for the HHC 2026 Story Mode agent"
date: 2026-12-14
showTableOfContents: true
---

The [HHC 2026 agent repository](https://github.com/rjohnsen/hhc-2026-agent) contains the code used in the [five-part Story Mode playthrough](/methodology/recorded-playthrough/). The [reviewed source snapshot](https://github.com/rjohnsen/hhc-2026-agent/tree/cb7c9e2) fixes the version described here. Codex directed the local tools while the analyst supplied the original writeups, supervised the game, investigated failures and checked results.

## Why the agent exists

The manual investigations established routes and candidate methods for the challenges. The agent tests whether those methods can be turned into repeatable interactions with the live game: finding a terminal, reaching it, executing a specialist, observing the server's answer and checking the Story objective. It also provides a way to challenge the manual route. The Holiday Portal investigation, for example, examined the completion protocol and tested a faster approach instead of simply repeating the original puzzle path.

This is an **AI-assisted, reference-assisted investigation**. The recordings show all 24 Story objective markers and the castle ending, with human–Codex interventions where the engine stalled. They do not establish that the agent discovered every answer independently or completed a fresh campaign unattended from one prompt. The [methodology](/methodology/) and [recording notes](/methodology/recorded-playthrough/) identify the contribution and limits of that run.

## How it works

1. **Observe.** The Node.js CLI attaches to one authenticated Chrome game tab through local CDP and reads the current player, area, NPCs, exits and challenge surfaces.
2. **Navigate.** A world model, verified movement and the unlocked in-game map bring the player to the next objective. Unexpected movement or an ambiguous tab stops the action.
3. **Attempt.** A challenge adapter selects a specialist. Codex can inspect the live response, compare it with a manual writeup and repair a blocked path. The writeup is a reference, not evidence of independent discovery.
4. **Verify.** The agent records the technical response, NPC follow-up and Story marker separately. It does not turn a prior badge or a local animation into a fresh completion claim.
5. **Resume.** Local checkpoints preserve the route and recorded blocks so a later attempt can continue from observed state. The castle ending is checked separately from objective markers.

The deterministic worker can run directly through Node.js; it does not need a model service to move. Codex provided the investigation and control loop during the recordings. Some specialists need live challenge instances or Python and Kali WSL tools. The source readiness audit describes implemented paths, not a guarantee that a new player's full campaign will run unattended.

## Reverification revision

An earlier Holiday Hack Hero verifier could accept a pre-existing completion marker before a new Expert song finished. The corrected solver waits for a fresh result scene and the server's completion response. During reverification, a narrow timing window missed the required accuracy, and another locally perfect result was rejected as evidence because the frame closed before the server replied. The later run met both checks. This illustrates why the agent records the technical response separately from an existing badge; the [technical reverification](/methodology/technical-verification/) gives the bounded evidence.

## Review the implementation

| Review point | Source |
| --- | --- |
| Setup and a bounded Codex demonstration | [Codex and Chrome setup](https://github.com/rjohnsen/hhc-2026-agent/blob/cb7c9e2/docs/CODEX_SETUP.md) |
| Claims and evidence boundaries | `docs/REVIEWER_GUIDE.md` and `AGENTS.md` |
| Borrowed Chrome and challenge tab ownership | `agent/browser-session.cjs` and `agent/tab-scope.cjs` |
| Navigation and Story route | `agent/navigation.cjs`, `agent/map-travel.cjs` and `agent/story-next-target.cjs` |
| Specialist selection and lifecycle checks | `agent/challenge-adapters.cjs` and `agent/objective-lifecycle.cjs` |
| Portal protocol investigation | `portal-*.cjs` and their tests |

From a clean checkout with Node.js and npm, run `npm ci`, `npm test` and `node agent/story-readiness.cjs`. The reviewed snapshot passed **532 of 532 offline tests**. They exercise navigation, browser scoping, specialists, state transitions and failure handling with mocks and fixtures. They do not establish server acceptance, NPC dialogue, a new badge or the ending for another player.

## Evidence and distribution boundary

The public repository contains source, tests, an attributed third-party proof of concept with its licence, and reviewer documentation. Authenticated browser profiles, cookies, local challenge instances, run records and raw progression proofs remain outside Git. The [recordings](/methodology/recorded-playthrough/) and this report provide bounded observations, including the failed routes, retries and unresolved dialogue check.
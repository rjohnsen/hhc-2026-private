---
title: "Agent source appendix"
description: "How to inspect the Story Mode agent, its tests and the limits of the recorded run"
date: 2026-12-14
showTableOfContents: true
---

The agent lives in the separate [HHC 2026 agent repository](https://github.com/rjohnsen/hhc-2026-agent).
The [reviewed source snapshot](https://github.com/rjohnsen/hhc-2026-agent/tree/fc6dfb6)
pins the implementation described here. Codex drove the [recorded playthrough](/methodology/recorded-playthrough/)
through the local agent code, consulting manual writeups and live game feedback.
The analyst supervised the run; Codex diagnosed and repaired blocked routes and
solvers. This was a **reference-assisted Story Mode campaign**, not independent
discovery of every answer or an unattended one-prompt completion.

## Start with the code

| Review point | Main source |
| --- | --- |
| Reviewer setup and claim boundary | [Codex and Chrome setup](https://github.com/rjohnsen/hhc-2026-agent/blob/fc6dfb6/docs/CODEX_SETUP.md), `docs/REVIEWER_GUIDE.md` and `AGENTS.md` |
| Borrowed Chrome connection and challenge tab ownership | `agent/browser-session.cjs` and `agent/tab-scope.cjs` |
| Worker status, deferrals and ordered Story route | `agent/story-runner.cjs`, `agent/story-next-target.cjs` and `agent/story-auto-step.cjs` |
| Specialist selection and separate technical and Story checks | `agent/challenge-adapters.cjs` and `agent/objective-lifecycle.cjs` |
| Portal protocol investigation | `portal-*.cjs` specialists and their tests |

The repository also contains an optional OpenCode `/play-story` command and a local
worker. OpenCode was used in earlier development, not to drive the five recordings.
The worker reports a block independently of model response time. The source
coverage audit
lists paths implemented in code, but does not certify a live player's progress.

## Reproduce the offline checks

From a clean checkout with Node.js and npm:

```text
npm ci
npm test
node agent/story-readiness.cjs
```

The prepared review snapshot passed **532 of 532 offline tests**. These tests
exercise navigation, browser scoping, challenge specialists, state transitions
and failure handling with mocks and fixtures. They do not establish that a
challenge server accepted a result, an NPC replied, a Story badge advanced or
the endgame was reached on a new player. Those are distinct checks in the
[methodology](/methodology/) and [five recordings](/methodology/recorded-playthrough/).

Earlier development checkpoints recorded 32 selected tests and then 234 tests
as more adapters were added. They are historical milestones, not the current
test count. The [technical reverification](/methodology/technical-verification/)
documents a separate set of live checks for six records previously imported
from badge status.

## Reverification revision

An earlier Hero verifier could accept a pre-existing completion marker before
a new song had finished. The revised path waits for a fresh Expert result and
the server's completion response. Its first narrow timing window failed the
accuracy threshold; the later replay reached the accepted result. This is one
example of why the agent records a technical response separately from a badge
that may have existed before the run.

## Evidence and distribution boundary

The review repository contains source, tests, the vendored third-party proof
of concept with its licence, and the reviewer guide. Authenticated browser
profiles, cookies, local challenge instances, run records and raw progression
proofs stay out of Git. The five videos and the published report provide a
bounded view of the campaign, including failures and human corrections.

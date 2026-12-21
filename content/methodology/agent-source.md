---
title: "Agent source appendix"
description: "A guide to the agent repository, historical tests and evidence boundaries"
date: 2026-12-14
showTableOfContents: false
---

The agent code and executable tests are maintained in the separate `HHC2026` repository. This appendix identifies the modules behind the published evidence and the exact historical test commands. The agent repository has no public remote configured yet, so a source link will be added before publication. The tests require the complete agent repository to run.

| Component | Source | Test |
| --- | --- | --- |
| Borrowed browser session | `browser-session.cjs` | Browser ownership and tab selection are described in the [methodology](/methodology/). |
| Objective lifecycle | `objective-lifecycle.cjs` | `Lifecycle tests` |
| CTF campaign | `ctf-campaign.cjs` | `Campaign tests` |
| Challenge adapters | `challenge-adapters.cjs` | `Adapter tests` |
| Optional Godot model inspector | `godot-inspector.cjs` | `Inspector tests` |

The `TAP test output` records **32 passed, 0 failed** on Node.js 26.14.0 on 14 December 2026. The command was:

```text
node --test --test-reporter=tap agent/objective-lifecycle.test.cjs agent/ctf-campaign.test.cjs agent/challenge-adapters.test.cjs agent/godot-inspector.test.cjs
```

The tests exercise evidence gates, badge import provenance, adapter contracts and the optional model-suggestion boundary. They are unit tests of the orchestration code. The [derived objective ledger](/resources/agent-objective-evidence.json) and individual [objective reports](/articles/) distinguish those code checks from observed challenge results and badge completion.

## Reverification revision

Agent commit `48e57f5` added the [technical reverification](/methodology/technical-verification/) and corrected a Holiday Hack Hero false-positive path. The previous verifier could see an already completed badge and return before a new song had finished. The revised solver waits for a fresh Expert result and a successful completion response from the server. Its first narrow timing window missed enough notes to fail the 95% threshold; the accepted replay struck all 402 notes. An intermediate 100% local result was also rejected as evidence when the test closed the frame before the server answered.

| Source | Review point |
| --- | --- |
| `Hero solver` and `tests` | Note scheduling, fresh result scene and server acceptance. |
| `Updated adapter` and `tests` | An old `challenge-complete` label can no longer pass the technical check. |
| `Fresh-run harness` | New sessions for Buffer Overflow, Holiday Hack Hero and HumanCHECK; it never treats a prior badge as a new run. |
| `Printer forensics` and `G-code renderer` | Browser-side capture parsing, HID reconstruction and printable geometry. Visual reading remained an analyst-assisted step. |
| `Evidence-ledger builder` | Checks the six local records and exports bounded, credential-free observations. |

The `complete agent test output` records **234 passed, 0 failed** on 14 December 2026. It checks code paths; the [reverification records](/methodology/technical-verification/) supply the live observations.

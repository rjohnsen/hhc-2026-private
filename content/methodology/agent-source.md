---
title: "Agent source appendix"
description: "A reviewable snapshot of the campaign lifecycle, browser boundary, challenge adapters and optional model inspector"
date: 2026-12-14
showTableOfContents: false
---

This appendix provides a small source snapshot from the separate `HHC2026` agent repository at commit `fe569247e3d9`. It contains five modules and four offline test files. These are selected components of a larger project, so the tests require the complete agent repository to run.

| Component | Source | Test |
| --- | --- | --- |
| Borrowed browser session | [browser-session.cjs](/resources/agent/browser-session.cjs) | Browser ownership and tab selection are described in the [methodology](/methodology/). |
| Objective lifecycle | [objective-lifecycle.cjs](/resources/agent/objective-lifecycle.cjs) | [Lifecycle tests](/resources/agent/objective-lifecycle.test.cjs) |
| CTF campaign | [ctf-campaign.cjs](/resources/agent/ctf-campaign.cjs) | [Campaign tests](/resources/agent/ctf-campaign.test.cjs) |
| Challenge adapters | [challenge-adapters.cjs](/resources/agent/challenge-adapters.cjs) | [Adapter tests](/resources/agent/challenge-adapters.test.cjs) |
| Optional Godot model inspector | [godot-inspector.cjs](/resources/agent/godot-inspector.cjs) | [Inspector tests](/resources/agent/godot-inspector.test.cjs) |

The [TAP test output](/resources/agent/architecture-tests.tap) records **32 passed, 0 failed** on Node.js 26.14.0 on 14 December 2026. The command was:

```text
node --test --test-reporter=tap agent/objective-lifecycle.test.cjs agent/ctf-campaign.test.cjs agent/challenge-adapters.test.cjs agent/godot-inspector.test.cjs
```

The tests exercise evidence gates, badge import provenance, adapter contracts and the optional model-suggestion boundary. They are unit tests of the orchestration code. The [derived objective ledger](/resources/agent-objective-evidence.json) and individual [objective reports](/articles/) distinguish those code checks from observed challenge results and badge completion.

## Reverification revision

Agent commit `48e57f5` added the [technical reverification](/methodology/technical-verification/) and corrected a Holiday Hack Hero false-positive path. The previous verifier could see an already completed badge and return before a new song had finished. The revised solver waits for a fresh Expert result and a successful completion response from the server. Its first narrow timing window missed enough notes to fail the 95% threshold; the accepted replay struck all 402 notes. An intermediate 100% local result was also rejected as evidence when the test closed the frame before the server answered.

| Source | Review point |
| --- | --- |
| [Hero solver](/resources/agent/reverification/hero-solver.cjs) and [tests](/resources/agent/reverification/hero-solver.test.cjs) | Note scheduling, fresh result scene and server acceptance. |
| [Updated adapter](/resources/agent/reverification/challenge-adapters.cjs) and [tests](/resources/agent/reverification/challenge-adapters.test.cjs) | An old `challenge-complete` label can no longer pass the technical check. |
| [Fresh-run harness](/resources/agent/reverification/reverify-completed.cjs) | New sessions for Buffer Overflow, Holiday Hack Hero and HumanCHECK; it never treats a prior badge as a new run. |
| [Printer forensics](/resources/agent/reverification/printer-forensics.cjs) and [G-code renderer](/resources/agent/reverification/render-printer-evidence.cjs) | Browser-side capture parsing, HID reconstruction and printable geometry. Visual reading remained an analyst-assisted step. |
| [Evidence-ledger builder](/resources/agent/reverification/build-reverification-ledger.cjs) | Checks the six local records and exports bounded, credential-free observations. |

The [complete agent test output](/resources/agent/reverification/agent-tests-234.tap) records **234 passed, 0 failed** on 14 December 2026. It checks code paths; the [reverification records](/methodology/technical-verification/) supply the live observations.

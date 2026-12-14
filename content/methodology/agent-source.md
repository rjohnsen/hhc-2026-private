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

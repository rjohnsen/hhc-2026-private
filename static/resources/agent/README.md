# Selected HHC2026 agent source

Source snapshot: `fe569247e3d9` from the separate HHC2026 repository, captured on 14 December 2026. These tracked files were unchanged in that working tree when copied. This is an inspection appendix, not a standalone runnable package: the tests also use other modules in the full agent repository.

## Modules

- [browser-session.cjs](browser-session.cjs): attach to an existing Chrome session and select the expected game tab.
- [challenge-adapters.cjs](challenge-adapters.cjs): challenge contracts and distinct technical and objective verification.
- [ctf-campaign.cjs](ctf-campaign.cjs): CTF objective selection, badge imports and campaign resume.
- [objective-lifecycle.cjs](objective-lifecycle.cjs): guarded transitions and evidence records.
- [godot-inspector.cjs](godot-inspector.cjs): optional local Ollama suggestion, recorded as unexecuted.

## Tests

- [challenge-adapters.test.cjs](challenge-adapters.test.cjs)
- [ctf-campaign.test.cjs](ctf-campaign.test.cjs)
- [objective-lifecycle.test.cjs](objective-lifecycle.test.cjs)
- [godot-inspector.test.cjs](godot-inspector.test.cjs)
- [Test output](architecture-tests.tap): 32 passed, 0 failed on Node.js 26.14.0.

The executed command in the complete source repository was:

```text
node --test --test-reporter=tap agent/objective-lifecycle.test.cjs agent/ctf-campaign.test.cjs agent/challenge-adapters.test.cjs agent/godot-inspector.test.cjs
```

The [objective evidence ledger](../agent-objective-evidence.json) classifies 14 lifecycle records. Its six `badge_import` entries document observed completion state; they do not show that the agent independently solved those objectives.

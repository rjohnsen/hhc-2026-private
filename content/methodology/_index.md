---
title: "Manual investigation, AI development and a recorded Story run"
description: "How the Holiday Hack Challenge 2026 investigations, agent development and recorded campaign were verified"
showTableOfContents: true
---

{{< lead >}}How a security analyst used ChatGPT Daybreak Blue in ChatGPT and Codex, specialist tools and direct verification to investigate the challenge and record a fresh Story Mode campaign.{{< /lead >}}

## Roles and chronology

**rjohnsen** is my manual player identity and the source of the original writeups. As a security analyst, I drove the interfaces, spoke to NPCs, formed hypotheses, ran tools and recorded screenshots. I used **ChatGPT Daybreak Blue** to assist with analysis in several investigations; *manual* describes who controlled and verified the playthrough, not an absence of AI assistance.

**reedphish** is the later AI-assisted player identity. I used **Daybreak Blue in ChatGPT and Codex** to inspect code, develop solvers, automate repeatable interactions and compare alternative methods with the original writeups. A solver using information learned from an existing writeup is not evidence that an agent independently discovered that solution. I identify such a dependency rather than presenting answer submission as autonomous problem solving.

**rjohnsen1**, **rjohnsen2** and **rjohnsen3** were development and rehearsal identities. The five-part [recorded Story Mode playthrough](/methodology/recorded-playthrough/) used a fresh **rjohnsen4** player. The recordings cover the complete objective route and Santa ending with explicit human–Codex interventions where the engine stalled. Codex controlled the browser through the local agent code; OpenCode did not drive these recordings. They are evidence of a reference-assisted campaign, not of independent discovery or an unattended one-prompt solve.

## Investigation loop

1. **Observe the challenge surface.** Record the objective text, relevant dialogue, interface state and available artefacts.
2. **Form a bounded hypothesis.** State what a source file, response, packet capture or screenshot appears to show and what experiment could disprove it.
3. **Execute with a suitable tool.** Use manual interaction, a browser, static analysis or a purpose-built script. The tool selected for one challenge need not fit another.
4. **Validate independently.** Compare local output with a server response, badge state, application behaviour or NPC acknowledgement. Preserve the mismatch when these disagree.
5. **Record limits and revise.** An inaccessible server, expired instance, UI-only signal or failed route is recorded as such. Later evidence may narrow or overturn the initial claim.

This loop matters because the challenges expose several seductive shortcuts: a client can display success before a server accepts it; an AI assistant can repeat a routing marker without being granted a privileged route; a signature can verify while a release identity is wrong; and a recorded grade can differ from the performance that produced it.

{{< mermaid >}}
flowchart LR
    H["Human: scope and hypothesis"] --> A["ChatGPT or Codex: candidate explanation"]
    A --> T["Browser, static analysis or specialist solver"]
    T --> V{"Independent check"}
    V -->|Rejected or incomplete| H
    V -->|Server, badge or observed state| E["Evidence-backed writeup"]
{{< /mermaid >}}

The return arrow is as important as the success path: an attractive explanation that fails a server or UI check becomes a new hypothesis, not a reported result.

## What the agent could and could not do

The Codex project contains a browser session layer, world and objective records, CTF-mode discovery, challenge-specific adapters and verification methods. Adapters distinguish *technical completion* from *objective completion*. For Holiday Portal they also distinguish server-accepted progress from leaderboard registration. The [recorded rjohnsen4 campaign](/methodology/recorded-playthrough/) reached all Story objective markers and the ending, but required live analyst–Codex diagnosis, code changes and retries. The portal scripts and observed runs should therefore not be described as one unattended autonomous campaign command.

**Model boundary.** Daybreak Blue was used by the analyst in ChatGPT and Codex to investigate, write code and challenge explanations. The CTF campaign runner itself is deterministic Node.js and makes no Daybreak Blue call while it runs. A separate, opt-in Godot inspector can ask a local Ollama model to propose browser experiments; it records that suggestion as `executed: false`. A model proposal becomes evidence only after a tool or human performs the experiment and checks the result. The current implementation is therefore an AI-assisted investigation and toolchain, with specific automated challenge runs, rather than a continuously model-driven autonomous campaign.

The working repository contains **14 objective lifecycle records** marked `verified_complete`. All 14 use an observed CTF badge class as objective-completion evidence. **Eight also record a distinct technical result; six explicitly import completion from an authoritative badge observation.** The [derived lifecycle ledger](/resources/agent-objective-evidence.json) preserves that provenance. A subsequent [technical reverification](/methodology/technical-verification/) found separate technical evidence for all six imports: four fresh replays on 14 December and two earlier recorded runs. The new evidence does not rewrite the lifecycle files or establish that every solution was independently discovered. I therefore separate four claims that are easy to conflate:

1. **Proposed method:** a hypothesis, source analysis or plan, labelled as such.
2. **Executed method:** a run trace or reproducible interaction with the challenge.
3. **Accepted technical result:** an application or server response tied to that run.
4. **Completed objective:** badge, official record or NPC/story acknowledgement.

Where only the last row is available, the report claims completion but does not credit an agent with independently deriving the method. An executed method may also have been informed by the manual writeup; the lifecycle record does not establish independence. This distinction matters whenever a previous answer or script supplied a route.

## Selected orchestration cases

| Investigation | Model and analyst contribution | Tool action and independent check | What the evidence permits |
| --- | --- | --- | --- |
| [Holiday Portal](/articles/holiday-portal/#second-expedition-reedphish-and-the-leaderboard) | Daybreak Blue helped trace recovered Godot source; I set the protocol question and reviewed the interpretation. | Browser and WebSocket instrumentation obtained accepted level results and new progress proofs; a dated leaderboard capture showed a registered overall time. | A faster, server-accepted route was demonstrated. The server's full timing and validation rules remain unknown. The lifecycle file is one of the six badge imports, so it is **not** the evidence for the protocol run. |
| [3D Jigsaw Pyramid](/articles/3d-jigsaw-pyramid/) | Source inspection identified exposed result-signing material and a client-side builder. | A signed level-nine result was accepted by the challenge; the lifecycle record contains that technical check and badge completion. | The accepted synthetic result demonstrates a trust-boundary problem. It is not a claim that the nine-level puzzle was assembled by an independent agent. |
| [SQL Injection](/articles/sql-injection/) | The manual writeup established the login and search hypotheses; the later adapter exercised the task API. | The authenticated API returned records for more than one owner; the lifecycle record then checked the badge class. | Cross-user task access was observed. This is a repeatable technical check, not independent discovery of the payload. |
| [FrostLink Sabotage](/articles/frostlink-sabotage/) | Daybreak Blue assisted with hypothesis generation across a long chain; I rejected early wording that merely echoed a privileged route marker. | The later API response recorded `support_route_authorized`; release import and live-state checks established further steps. | Each boundary crossing is supported by its own response. A model's text alone was insufficient to establish authorisation. |
| [DTMF](/articles/dtmf/) | ChatGPT proposed an eight-digit reading; I compared it with the frequency pairs. | Spectrogram inspection supported the digits and the badge accepted the sequence. | The model accelerated analysis; acoustic evidence and acceptance supplied the check. |

The lifecycle ledger's six `badge_import` records are **Buffer Overflow, Holiday Hack Hero, Holiday Hack Orientation, Holiday Portal, 3D Printer and CLI Whetstone**. The [reverification ledger](/resources/agent-technical-reverification.json) now links each to a separate technical observation and a bounded, publishable evidence extract. Buffer Overflow and Holiday Hack Hero were rerun by challenge-specific code; HumanCHECK and 3D Printer required visual analysis; Holiday Portal and CLI Whetstone have archived technical runs. The six imported lifecycle files still do not prove that the campaign adapter performed those investigations. This distinction is central to the autonomy claim.

## Reviewable agent source

The [agent source appendix](/methodology/agent-source/) identifies the modules and tests used for the campaign. The executable agent code is available in the separate [HHC 2026 agent repository](https://github.com/rjohnsen/hhc-2026-agent). The [reviewed commit](https://github.com/rjohnsen/hhc-2026-agent/tree/fc6dfb6) fixes the source version behind this description.

| Source | What a reviewer can inspect |
| --- | --- |
| `Browser session` | Borrowed Chrome connection and tab selection without ownership of the user's browser. |
| `Adapter registry` | Per-challenge discovery, execution and separate technical and objective checks, including explicit specialist-required states. |
| `CTF campaign` | Badge synchronisation and import provenance; completed badge entries are not replayed as newly solved work. |
| `Objective lifecycle` | Allowed state transitions, required evidence and rejection of sensitive evidence fields. |
| `Godot inspector` | The optional local-model suggestion path and its `executed: false` boundary. |

The [agent source appendix](/methodology/agent-source/) explains how to review the current code. Its clean review snapshot passed **532 of 532 offline tests**. The tests check code behaviour; they do not substitute for server acceptance, player badge state or independent discovery.

The most convincing AI contribution is a transparent improvement over a manual route. In [Holiday Portal](/articles/holiday-portal/), the manual account explains the spectral regulator and the nine-chamber expedition. The later investigation examined the completion protocol and constructed fast repeatable runs. The leaderboard capture is evidence of a recorded result, while the recovered client source explains only the client side of the protocol. Neither establishes the server's full timing rules.

The original writeups and agent repo show several distinct AI roles, which earlier report drafts compressed too much. In [DTMF](/articles/dtmf/), two simple ChatGPT exchanges recovered the digits and produced a spectrogram that could be checked against the frequency pairs. In [CLI Whetstone](/articles/cli-whetstone/), ChatGPT assisted HAR and WebSocket analysis and a JavaScript proof of concept. In [Holiday Portal](/articles/holiday-portal/), it helped trace recovered Godot source, while later Codex work tested a faster protocol route. [Race Condition](/articles/race-condition/) used ChatGPT for hypotheses and experiment design, with commands executed directly in the challenge. [Cold Trail](/articles/cold-trail/) used AI for correlation under analyst control. [FrostLink Sabotage](/articles/frostlink-sabotage/) demonstrates why a model's wording must be checked against actual routing and tool results.

## A human correction that changed the report

The first field-guide draft captured only **22 hints** and listed achievement titles without their badge detail. I noticed the omission when comparing the report with the in-game profile and supplied screenshots of the Items panel and the pyramid setting. That review changed both the evidence collection and the visual design.

Codex then attached to the signed-in **reedphish** Chrome tab through the project's borrowed browser-session layer. A generic browser connector was offline and the UI helper could not start, so the existing CDP connection provided a read-only route. The audit opened the badge's Items, Hints, Achievements and Story sections, followed every hint and achievement record, and compared their identifiers with the final pages. The result was **four collected items, 79 hints across 22 objectives, 30 achievements and seven story chapters**. A separately observed FrostShip note from the manual writeup is labelled as such; it is not silently added to the reedphish inventory.

The [Hints index](/field-guide/hints/) now routes readers to the **Hints** section of each objective report. Those sections identify each speaker and link to the corresponding game record. The [Achievements](/field-guide/achievements/) page links all 30 badge records. A local check reconciled **79 of 79 hint identifiers** and **30 of 30 achievement identifiers** against the captured profile. Hugo built the site, and desktop and mobile previews were inspected before committing the report. This was documentation and validation work: no objective answer was submitted during the badge audit.

## Evidence grades

- **Source code, firmware or protocol trace:** establishes a code path or format in the inspected version; it cannot establish that the server accepted a result.
- **Local script output:** establishes what a tool reported in one run; it cannot establish badge completion or server acceptance.
- **Server response and new progress token:** establishes acceptance of that request and progression at that moment; it does not reveal every server rule or guarantee a leaderboard entry.
- **Badge state, NPC dialogue or official record:** establishes visible completion in the relevant mode; it does not explain the exploit chain that produced it.
- **Dated screenshot:** establishes what the interface displayed at capture time; it cannot prove historical firstness or a permanent rank.

## Failure handling and reproducibility

The campaign encountered challenge launch failures, changing browser state, pathfinding around holes in the Subterranean Chamber, and false starts when a CTF badge was selected but the challenge was not open. Those states prompted changes to the browser and navigation tooling; they are not counted as solved objectives. Solvers should record a checkpoint, verify the current challenge and player identity, and resume only from a state supported by the interface or server response.

The source repository holds scripts and tests. Run logs and supporting artefacts remain in the private development workspace. Published articles retain the commands and observations needed to understand a result, while live tokens and instance credentials stay out of Git. The [executive report](/report/) translates the challenge lessons into defensive priorities.

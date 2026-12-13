---
title: "The pyramid, the satellite and the trust boundaries"
description: "Security findings and practical recommendations from Holiday Hack Challenge 2026"
showTableOfContents: true
---

{{< lead >}}A field report from two Holiday Hack Challenge 2026 playthroughs: one manual, one AI-assisted, both measured against the evidence.{{< /lead >}}

## Executive summary

Holiday Hack Challenge 2026 presents a connected set of simulated security problems inside a winter expedition. The manual investigation, played as **rjohnsen**, produced the original objective writeups. A second playthrough as **reedphish** used ChatGPT, Codex, source inspection and purpose-built automation to test alternative paths. The two accounts have different evidential roles: one records how the problems were first solved; the other tests how much of that reasoning can be reproduced or improved.

The recurring weakness is **authority assigned to the wrong place**. Client-held signing keys make a signed result forgeable; application state is allowed to stand in for server-side proof; untrusted retrieval content influences a privileged agent route; and a valid software signature is treated as sufficient despite a mismatched release identity. The technical reports show the precise observations and challenge-specific constraints behind each conclusion.

These are findings about deliberately vulnerable challenge systems. They are useful design lessons, not allegations about the infrastructure that hosted the event. The report does not assign production severity without asset value, deployment context and independent server-side testing.

## Findings at a glance

- **Client-held secrets and trusted client state** — [3D Jigsaw Pyramid](/articles/3d-jigsaw-pyramid/) and [Holiday Hack Z](/articles/holiday-hack-z/) accepted results authenticated with signing material available to the client. **Control:** keep signing authority and decisive state on the server; bind proofs to an attempt and verify the event.

- **Input crossing a command or query boundary** — [SQL Injection](/articles/sql-injection/), [Kubernetes Introduction](/articles/kubernetes-introduction/) and [FrostLink Sabotage](/articles/frostlink-sabotage/) show data or commands reaching beyond the intended user role. **Control:** use parameterised queries, structured command APIs and least-privilege identities.

- **Reusable or misplaced proof** — [Santa's Game of Ice](/articles/santas-game-of-ice/) accepted a Gold proof for a Silver attempt; [Holiday Portal](/articles/holiday-portal/) required separate checks for progress and leaderboard timing. **Control:** bind evidence to player, attempt, version and outcome, and validate it at the authoritative boundary.

- **AI and supply-chain trust** — In [FrostLink Sabotage](/articles/frostlink-sabotage/), retrieved text influenced a privileged assistant route and release checks accepted an identity outside the intended branch boundary. **Control:** treat retrieved content as data, authorise tools outside the model and compare complete build identities.

- **Operational exposure** — [Phrishing](/articles/phrishing/), [Cold Trail](/articles/cold-trail/) and [FrostLink Router](/articles/frostlink-router/) show pivots through printer logs, identity grants, incident telemetry and firmware. **Control:** protect device workflows, monitor grants, preserve telemetry and minimise embedded credentials.

## An expedition route through the evidence

This is a reader's route through the case, rather than a claim about the exact order in which every objective was played.

{{< timeline >}}
{{< timelineItem icon="eye" header="Look beneath the ice" md=true >}}
The [eighth glyph](/articles/the-eight-glyph/) changes the meaning of the pyramid. [Holiday Portal](/articles/holiday-portal/) then asks what the client can see, what its server accepts and what the leaderboard records.
{{< /timelineItem >}}
{{< timelineItem icon="code" header="Follow the signal" md=true >}}
[FrostLink Router](/articles/frostlink-router/) exposes the broadcast path; [Cold Trail](/articles/cold-trail/) reconstructs the intrusion and response. Each trace answers a different question about the system.
{{< /timelineItem >}}
{{< timelineItem icon="shield" header="Test the boundaries" md=true >}}
[SQL Injection](/articles/sql-injection/), [Santa's Game of Ice](/articles/santas-game-of-ice/) and [Holiday Hack Z](/articles/holiday-hack-z/) test whether query results, signed grades and saved combat state are bound to the right authority.
{{< /timelineItem >}}
{{< timelineItem icon="star" header="Stop the launch" md=true >}}
[FrostLink Sabotage](/articles/frostlink-sabotage/) joins identity, AI routing, release policy and a physical interlock. [End Game](/articles/end-game/) records what the mission was for, and what remains unresolved.
{{< /timelineItem >}}
{{< /timeline >}}

## Priority actions for a real organisation

1. **Move decisions behind an authoritative boundary.** Server-side verification should check the event itself, not merely a client-signed account of it. Rotate or retire secrets that have been distributed in client packages.
2. **Separate content from authority.** A document returned by search may inform an analyst, but it must not grant a model additional tools or change an access-control decision. Enforce tool permissions in deterministic code.
3. **Bind proofs and identities completely.** Include attempt identifiers, user and objective identity, expiry and version in signed evidence. Validate the exact release identity, not a prefix or a familiar signer.
4. **Reduce the blast radius of injection.** Parameterise data queries, avoid shell interpretation, restrict service-account permissions and test the negative cases shown in the objective reports.
5. **Make verification observable.** Record both the technical result and the independent badge, server or in-world acknowledgement. A console success message alone is weak completion evidence.

## How to read this report

The [methodology](/methodology/) explains the human and AI roles, evidence grades and failure handling. The [field guide](/field-guide/) provides the [map](/field-guide/map/), [translation journal](/field-guide/journal/), [item register](/field-guide/items/), [in-game hints](/field-guide/hints/) and [achievements](/field-guide/achievements/). The [objective reports](/articles/) retain the detailed walkthroughs, screenshots, code and character dialogue. [Holiday Portal](/articles/holiday-portal/) is the clearest comparison of manual and AI-assisted routes, including a dated leaderboard image. [End Game](/articles/end-game/) closes the story while keeping unresolved observations separate from established findings.

---
title: "Security assessment"
description: "Findings, evidence, impact and recommended controls from Holiday Hack Challenge 2026"
showTableOfContents: true
---

{{< lead >}}A customer-ready assessment of the simulated systems behind the pyramid and FrostShip, with a route from each finding to its technical evidence.{{< /lead >}}

## Executive summary

Holiday Hack Challenge 2026 links individual challenges into an incident: a growing pyramid conceals the FrostShip and a proposed surveillance constellation. The original **rjohnsen** playthrough supplied the manual investigations. A second **reedphish** playthrough used **ChatGPT Daybreak Blue in ChatGPT and Codex**, purpose-built scripts and direct game checks to challenge and extend those results. The [methodology](/methodology/) explains where the AI helped and how its claims were verified.

The most consequential pattern is **authority crossing a trust boundary**. Results could be authenticated with material available to a client; a proof from one attempt could affect another; untrusted knowledge influenced selection of a privileged assistant; and a signed release was accepted under an unintended branch identity. These observations come from deliberately vulnerable challenge instances. They are security lessons for SANS readers, not claims about the event's production infrastructure.

For a comparable real system, the first actions would be to move decisive signing and state checks to a trusted service, bind proofs to the exact attempt, and enforce agent tool and release authorisation in code. The evidence and limits for each action follow.

| ID | Finding | Observable impact in the challenge | Recommended action |
| --- | --- | --- | --- |
| F1 | Client-held authority | Results could be constructed or altered from exposed client material. | Keep signing authority and decisive state on the server. |
| F2 | Proof and progress binding | A proof or progress signal could be separated from the event it purported to verify. | Bind proof to player, attempt, state and outcome. |
| F3 | Input and identity boundaries | Injection and over-privileged identities opened access beyond the intended role. | Structure queries and commands; constrain identities. |
| F4 | AI and release trust | Retrieved text changed a privileged route; a signed workflow used an unintended identity. | Authorise tools outside the model and match complete release claims. |
| F5 | Operational exposure | Device and telemetry paths revealed credentials, grants or control surfaces. | Protect device workflows and retain useful monitoring. |

## F1 · Client-held authority

**Evidence.** The [3D Jigsaw Pyramid](/articles/3d-jigsaw-pyramid/) investigation traces a signed completion result to signing material available in the client. [Holiday Hack Z](/articles/holiday-hack-z/) examines a trusted game save and its signature logic. The reports distinguish source-derived possibilities from results accepted by the challenge.

**Impact.** If a verifier accepts client-generated proof as evidence of an event, control of the client can undermine the meaning of the signature. A cryptographically valid message may still describe a performance that did not occur.

**Recommendation.** Keep signing keys outside distributed clients. Have the trusted service record the decisive event, then issue a short-lived proof bound to the player and attempt. Test altered score, replay and cross-session cases.

**Limit.** The exposed challenge code establishes its local trust design; it does not establish the design of unrelated production services.

## F2 · Proof and progress binding

**Evidence.** In [Santa's Game of Ice](/articles/santas-game-of-ice/), a Gold proof was accepted for a Silver attempt. [Holiday Portal](/articles/holiday-portal/) revealed a separate distinction between accepted chamber progress and a leaderboard time. The later portal work produced fast repeatable runs and a captured leaderboard entry; that screenshot proves the displayed ranking at capture time, not historical firstness or permanent position.

**Impact.** An application may show success without an authoritative record, or accept a real proof in the wrong context. Both weaken auditability and fair competition.

**Recommendation.** Bind each proof to an immutable attempt ID, challenge version, player, observed outcome and expiry. Validate the full tuple at the server boundary. Maintain separate checks for progress, completion and leaderboard registration.

**Limit.** The client source and observed responses do not reveal every server-side timing rule. The [portal report](/articles/holiday-portal/) records the checks that were actually observed.

## F3 · Input and identity boundaries

**Evidence.** [SQL Injection](/articles/sql-injection/) shows a Task Tracker login bypass and access to another user's list. [Kubernetes Introduction](/articles/kubernetes-introduction/) follows a pod-access route into a more privileged identity. [FrostLink Sabotage](/articles/frostlink-sabotage/) also includes a manipulable LDAP filter in a longer chain.

**Impact.** Data supplied at one interface reached a query or identity boundary with more authority than intended. In a real system, the effect would depend on the affected data and deployment permissions.

**Recommendation.** Parameterise SQL and directory queries, use structured APIs for command execution, limit service-account rights and test each identity transition. Log the resulting access decision so an analyst can reconstruct it.

**Limit.** These are challenge-specific observations; production severity needs a real asset and access review.

## F4 · AI and release trust

**Evidence.** The [FrostLink Sabotage](/articles/frostlink-sabotage/) report follows the chain from an editable knowledge article to an `internal_support` route and a privileged password-reset tool. The first poisoned response merely repeated a marker while remaining on the ordinary route; a later API response recorded `support_route_authorized`. The investigation then tested a valid signed release under an unintended branch identity and checked the downstream live-state effects.

**Impact.** Retrieved content was allowed to influence an authorisation-relevant routing decision. A valid signature did not guarantee that the signed build had the intended release identity. Each crossing compounded the next.

**Recommendation.** Treat retrieved documents as untrusted data. Decide agent selection and tool permissions in an external policy layer; require explicit authorisation for sensitive actions. Verify the complete signed build identity, including repository, workflow, ref and artefact, against exact allowlists. Record decisions and tool use for investigation.

**Limit.** The observable routing event and successful administrator login support the conclusion; the internal prompt ranking and full verifier matcher were not available.

## F5 · Operational exposure

**Evidence.** [Phrishing](/articles/phrishing/) uses the printer workflow as an investigative pivot. [Cold Trail](/articles/cold-trail/) reconstructs identity and incident events from telemetry. [FrostLink Router](/articles/frostlink-router/) examines ground communications and firmware. Each report records the specific artefact and its own evidential limits.

**Impact.** Peripheral devices and operational logs can become paths to credentials, control and incident context. Missing or short-lived telemetry makes those paths harder to detect and explain.

**Recommendation.** Review printer and embedded-device permissions, minimise stored credentials, watch privileged grants, and retain correlated logs for the time needed to investigate a chain rather than a single alert.

**Limit.** These are different simulated systems. They form a defensive theme, not one proven exploit path across all three.

## Priority actions for a system owner

1. **Make the server authoritative.** Remove client signing keys and validate outcomes against server-observed events. This addresses F1 and F2.
2. **Enforce every privilege transition.** Test SQL, LDAP, service identities and agent tools at their own boundaries. This addresses F3 and F4.
3. **Verify release provenance.** Compare all signed identity claims with an exact release policy, then test rollback and live-state effects. This addresses F4.
4. **Preserve the incident trail.** Keep device, identity, application and release events correlated. This addresses F5 and enables validation of the earlier controls.

The [objective index](/articles/) contains the full technical writeups in playthrough order. The [game world](/field-guide/) provides the illustrated story, map, items, hints and achievements; the [AI methodology](/methodology/) records tool use, human corrections and verification standards.

---
title: "Introduction"
date: 2026-11-19
draft: false
build:
  list: never
description: "A two-playthrough investigation of Holiday Hack Challenge 2026, combining a human-led expedition with an AI-assisted campaign."
tags: ["HHC", "SANS"]
categories: ["Introduction"]
---

# Holiday Hack Challenge 2026: two expeditions, one evidence trail

These reports began with my manual playthrough as **rjohnsen**. I explored the world, spoke to its characters, tested hypotheses and wrote the objective walkthroughs from that experience. I later used **reedphish** for a separate, AI-assisted investigation with ChatGPT and Codex. The second playthrough supplied alternative techniques, automation and counterexamples; it does not retroactively make the first playthrough autonomous.

The challenge tells a story about an expanding pyramid and a satellite system called FrostLink. The articles retain that story and the original investigation, while the report layer explains the security implications: what was observed, which trust boundary failed, how the result was verified and what a defender could change.

Start with the [executive summary](/report/), read the [methodology and AI account](/methodology/), or browse the [objective reports](/articles/). The [Holiday Portal](/articles/holiday-portal/) case shows the two playthroughs most clearly, including the dated leaderboard capture.

Challenge environments are deliberately vulnerable simulations. Findings below describe the observed challenge implementations, not live SANS production infrastructure. Where a server implementation was unavailable or a result was visible only through the interface, I state that limit explicitly.

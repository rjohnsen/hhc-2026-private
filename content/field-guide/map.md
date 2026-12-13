---
title: "Expedition map"
description: "The original Holiday Hack Challenge map with the discovered region markers from the badge HTML"
weight: 1
date: 2026-12-13
layout: "atlas"
---

The game's **Map** tab provides fast travel between discovered regions. This page uses the [original ship-state map artwork](https://2026.holidayhackchallenge.com/images/map/hhc26-map-ship.webp) and places the markers at the percentages recorded in the player's saved badge HTML. The background is the game's illustration; the labels are an HTML overlay in this report. Marker proximity on the illustration does not establish a direct route between rooms.

On a phone, swipe across the map to see all the ship areas.

{{< pyramid-map >}}

[Open the unlabelled map image at full size](/images/hhc26-map-ship.webp).

## Markers in the saved badge

| Region | Position in image | Investigative role |
| --- | --- | --- |
| Orientation | 5%, 69% | Arrival and the [first objective](/articles/holiday-hack-orientation/). |
| Castle Entry | 13.6%, 54.5% | Route back to Santa in [End Game](/articles/end-game/). |
| Castle Approach | 22.2%, 63.5% | Exterior approach and the [DTMF investigation](/articles/dtmf/). |
| Pyramid | 33.5%, 58.5% | Entrance to the glyphs and early challenges. |
| Corridor | 54.1%, 55.5% | Main FrostShip travel route after the pyramid changes. |
| Constellation Command | 64.6%, 37% | Launch-control area in [FrostLink Sabotage](/articles/frostlink-sabotage/). |
| Surveillance Station | 70.3%, 46.5% | The transformed Queen's Chamber in [The Eighth Glyph](/articles/the-eight-glyph/). |
| Vestibule | 72.5%, 26.2% | A visited upper-ship marker in the supplied HTML. |
| Cockpit | 82%, 26.2% | A visited upper-ship marker. |
| Satellite Assembly | 62.8%, 88.5% | Satellite production area. |
| Cold Storage | 86.1%, 87.2% | Route to Angel and later FrostLink work. |

An earlier live view showed the marker near the Cockpit as **???**. The saved HTML supplied afterwards identifies it as **Vestibule: Travel here**. This page follows that later, more specific observation; it does not treat the room as undiscovered.

## Inside the pyramid

The regional map does not show every interior room. The seven inscriptions were recorded in the Story tab; their associated elves and challenges are listed in the [translation journal](/field-guide/journal/).

| Room | Reference inscription(s) | Investigative role |
| --- | --- | --- |
| Passageway | 1 and 5 | Entry route and two learned translations. |
| Grand Gallery | 2 and 4 | Two translations and a route towards the Antechamber. |
| Subterranean Chamber | 3 | The jigsaw pyramid and the broken floor that complicates automated pathfinding. |
| Antechamber | 6 | The SQL Injection translation. |
| King's Chamber | 7 | The Race Condition translation. |
| Queen's Chamber | 8 | Angel Candysalt's altar; the final inscription is inferred from the seven references. |

The [eighth-glyph investigation](/articles/the-eight-glyph/) documents the Queen's Chamber's transformation into the Surveillance Station. The [objective index](/articles/) follows the manual playthrough order.

*Map artwork: SANS Holiday Hack Challenge 2026. Marker labels and positions: saved badge HTML supplied by the player.*

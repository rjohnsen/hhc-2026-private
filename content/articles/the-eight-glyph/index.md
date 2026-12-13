+++
title = 'The Eight Glyph'
date = 2026-12-01T10:30:06+01:00
draft = false
weight = 18
description = 'Decoding the eighth glyph through comparative analysis and inspection of the Holiday Hack Challenge game client.'
summary = 'Seven known inscriptions, five unknown meanings, and a hidden spacecraft. A practical exercise in hypothesis testing, semantic analysis and client-side code inspection.'
tags = ['HHC2026']
categories = ['Challenge']
showTableOfContents = true
showReadingTime = true
+++

{{< katex >}}

![Angel Candysalt](/characters/the-eight-glyph-angelcandysalt.png)

## Objective

| Difficulty | Description |
| ---------- | ----------- |
| 1/5 | Angel Candysalt in the Queen's Chamber thinks the seven glyphs around the pyramid can teach you to read the eighth, carved above her altar. Collect all seven translations from the elves beside them, then speak the eighth glyph's meaning at the altar. |

## NPC mission statement

> The name's Angel Candysalt, greatest treasure hunter alive. Self-appointed, but still.
>
> Seven glyphs scattered through the pyramid, and an eighth right above this altar. I recognize some of the same shapes. My theory? Those seven could teach us how to read this one.
>
> The elves beside the other glyphs have been studying them. Help with their challenges, then ask what they've worked out. They can record their translations in your Story tab; bring all seven back and see what you can make of this eighth glyph.
>
> One catch: an elf won't finish their translation until you go back and tell them how their challenge went. Scholars. Always need the whole story.
>
> Then try speaking the translation aloud in front of this altar. A secret phrase for a hidden mechanism? That's my best theory. Couldn't tell you what it'll do, but I'd put a bag of gold on getting a reaction. My own bag, even.
>
> Anyways. Chop chop.
>
> Seven translations in your Story tab, then speak them aloud at this altar. Missing one? Go back to the elf beside that glyph and tell them how it went. I'll be right here. Guarding it. Heroically.
>
> Alabaster and Bubble in the Passageway. Fitzy and Poinsettia in the Grand Gallery. Eve in the Subterranean Chamber. Sparkle in the Antechamber. Rose in the King's Chamber. Chop chop.

## Solution

### Initial observations

By the time I approached this challenge, I had already completed the seven challenges associated with the translations. Completing a challenge, however, is not the same as collecting its translation. As Angel explains, you must return to the respective elf and report how the challenge went.

The challenge is part of the [main Holiday Hack Challenge game](https://2026.holidayhackchallenge.com/). In the Queen's Chamber, the eighth inscription is mounted on the wall above a console. To start the challenge, click the console, not the inscription itself.

![Queen's Chamber before opening the altar](/images/the-eight-glyph-1.png)

*Figure 1. The Queen's Chamber before solving the challenge. The central console opens the altar dialog.*

The dialog, titled **Speak the incantation**, presents the target inscription at the top and a journal of the seven reference inscriptions below. My journal showed that all seven translations had been learned. The reading direction was explicitly stated: left to right.

The problem was not to translate the seven known inscriptions again. They were the reference material. The objective was to establish a vocabulary from that material and use it to interpret a new combination of symbols.

I used ChatGPT as an analytical partner throughout this challenge, both to compare the screenshots and to inspect the JavaScript. Several of our initial interpretations were rejected. Those failures are worth documenting because they illustrate the difference between recognising a symbol and understanding its role in a sentence.

### Investigation

#### Establishing the reference material

The following challenges are associated with the seven translations. I later corroborated these associations in the game client's JavaScript configuration.

| Inscription | Location | Elf | Associated challenge |
| --- | --- | --- | --- |
| 1 | Passageway | Alabaster Snowball | Holiday Portal |
| 2 | Grand Gallery | Fitzy Shortstack | 5n4ck3y |
| 3 | Subterranean Chamber | Eve Snowshoes | 3D Jigsaw Puzzle |
| 4 | Grand Gallery | Poinsettia McMittens | Reversing Introduction |
| 5 | Passageway | Bubble Lightington | Whetstone |
| 6 | Antechamber | Sparkle Redberry | SQL Injection |
| 7 | King's Chamber | Rose Mold | Race Condition |

Rather than try to assign a unique English word to every symbol in the pyramid, I focused on the five symbols required by the altar. The known inscriptions provide the context necessary to distinguish their meanings.

#### Inscription 1 — Passageway

![Reference inscription 1](/images/the-eight-glyph-2.png)

*Figure 2. The altar inscription and the first reference translation.*

> The mountain rises from the ice and grows larger each day.

The mountain, rising columns, frozen ground, repeated marks and horizon establish some of the visual vocabulary. None is a direct match for the five target symbols. This inscription is still useful when comparing the mountain and frozen ground with later references. In particular, the rising columns are not the same symbol as the vessel with an upward arrow.

#### Inscription 2 — Grand Gallery

![Reference inscription 2](/images/the-eight-glyph-3.png)

*Figure 3. The winter vessel inscription.*

> Beneath the mountain, the winter vessel is locked away.

The snowflake surrounded by rays matches the fourth symbol on the altar. Its meaning is **winter**. The plain vessel is a useful contrast to the vessel with an upward arrow in the target inscription; the latter represents a different concept.

#### Inscription 3 — Subterranean Chamber

![Reference inscription 3](/images/the-eight-glyph-4.png)

*Figure 4. Three of the altar's symbols occur in this reference.*

> The artifact reveals the sealed gaze.

The crystal on a pedestal is the **artifact**. The open doorway expresses **reveal** or **open**, while the final circular symbol expresses **gaze**. This gives us three important matches, although their precise grammatical roles still need to be established.

#### Inscription 4 — Grand Gallery

![Reference inscription 4](/images/the-eight-glyph-5.png)

*Figure 5. The vessel, its release and its launch.*

> The vessel is released from the frozen ground and launched into the heavens.

This is the most important reference for the first altar symbol. The vessel with the upward arrow appears in the fourth position and corresponds to **launched**. The open doorway, which we previously interpreted as reveal, is used here to express release. The surrounding words change, but the underlying concept remains recognisable.

#### Inscription 5 — Passageway

![Reference inscription 5](/images/the-eight-glyph-6.png)

*Figure 6. The watchers surrounding Earth.*

> Many watchers surround the Earth without end.

The circular symbol occurs in the second position and corresponds to **watchers**. This supports an interpretation related to observation or watching rather than, for example, a planet or an energy source. Earth has its own distinct symbol in this inscription.

#### Inscription 6 — Antechamber

![Reference inscription 6](/images/the-eight-glyph-7.png)

*Figure 7. The watch opens and its controller gains visibility.*

> When the watch opens, its controller sees the world's hidden secrets.

This inscription is particularly useful because the first two symbols give us the words **watch** and **opens**. Both also appear in the target inscription. Unlike the previous references, this translation provides the exact forms that ultimately worked in the final answer.

#### Inscription 7 — King's Chamber

![Reference inscription 7](/images/the-eight-glyph-8.png)

*Figure 8. The surveilling stars and the ascension of the watcher.*

> The surveilling stars ascend the watcher to ruler of the world.

The circular symbol appears twice, while the vessel with an upward arrow is associated with **ascend**. This reinforces the relationship between launching and ascending, but it also introduces an ambiguity. Knowing that a symbol can be translated as ascend in one context does not mean that it should be translated that way in every context.

#### From vocabulary to hypotheses

Comparing the references gave us five concepts in the correct reading order:

| Position | Visual identifier | Candidate meaning | Supporting inscription(s) |
| --- | --- | --- | --- |
| 1 | Vessel with upward arrow | Launch / ascend | 4, 7 |
| 2 | Crystal on pedestal | Artifact | 3 |
| 3 | Open doorway | Reveal / release / open | 3, 4, 6 |
| 4 | Radiating snowflake | Winter | 2 |
| 5 | Concentric circular motif | Gaze / watcher / watch | 3, 5, 6, 7 |

The vocabulary was reasonably well established. The problem was deciding how these concepts related to one another.

The dialog used the word *incantation*, which initially led us towards interpreting the inscription as an instruction. Other interpretations used the first symbol as a modifier of the artifact. Among the unsuccessful candidates were:

```text
The ascended artifact reveals the winter watcher.
Launch the artifact and reveal the winter watcher.
Ascend the artifact to reveal the winter watch.
Raise the artifact and reveal the winter watcher.
Launch the artifact and reveal the winter surveillance.
The ascending artifact reveals the winter surveillance.
```

The game returned the same error when a translation was rejected:

> Nothing happens. Read the inscription from left to right and try another translation.

The screenshots of the reference inscriptions also preserve this failure message. The response provides no indication of which concept was wrong. At this point, I wanted to understand what the application was actually validating rather than continue producing variations of the same hypothesis.

#### Inspecting the game client

I provided ChatGPT with the rendered HTML and the main JavaScript bundle, [`christmasmagic.js`](https://2026.holidayhackchallenge.com/js/main/christmasmagic.js), obtained from the game client. The HTML revealed the `pyramid-prayer` input field, the `pyramid-prayer-response` status element and the script responsible for the game. The input was limited to 300 characters.

The HTML also contained the seven translation tokens, consistent with the progress displayed in the journal. The missing-translations hypothesis was therefore not supported by the evidence.

The JavaScript was minified. Searching for distinctive strings such as `pyramid-prayer`, `Nothing happens`, `SUBMIT_PYRAMID_PRAYER` and `PYRAMID_PRAYER_RESULT` was a more efficient approach than reading the bundle from beginning to end. These searches can be reproduced locally, for example with ripgrep (the option below limits the amount of surrounding minified code printed):

```bash
rg -o '.{0,100}(pyramid-prayer|Nothing happens|SUBMIT_PYRAMID_PRAYER|PYRAMID_PRAYER_RESULT).{0,100}' christmasmagic.js
```

The relevant submit handler contains the following dispatch call, reformatted for readability:

```javascript
this.props.dispatch({
    type: nr.h,
    requestId: id()(),
    prayer: this.state.prayer
});
```

The bundle defines the `SUBMIT_PYRAMID_PRAYER` and `PYRAMID_PRAYER_RESULT` actions. The middleware forwards the submission through the game's messaging layer, and the WebSocket receive handler maps `PYRAMID_PRAYER_RESULT` back into a Redux action. The reducer correlates the response with the outstanding `requestId`. A successful result starts the transition in the `shaking` phase; an unsuccessful result updates the altar state with an error.

The UI maps the `prayer` error to the failure message quoted above. Separate error categories exist for missing translations, distance, area and other operational conditions. This explains why the visible response is useful for identifying the class of failure but not the particular incorrect word.

The client-side evidence points to server-side acceptance of the translation. I did not capture the WebSocket traffic during the successful attempt, so the server's exact matching algorithm remains unknown. No accepted-answer string was identified in the inspected client-side flow.

#### An unexpected discovery

The code inspection did reveal something interesting. Webpack module `af0c577f6f93` contains all seven reference translations and the configuration governing the altar transition. The following is a selected excerpt, reformatted for readability:

```javascript
{
    requiredTokens: r,
    completionToken: "frostlinkRevealed",
    altarArea: "queens",
    altarSceneryId: "queensaltar",
    destinationArea: "surveillance",
    destinationEntrance: "reset"
}
```

The same module defines mappings between pyramid locations and spaceship locations:

| Pyramid area ID | Spaceship area ID |
| --- | --- |
| `passageway` | `corridor` |
| `subchamber` | `assembly` |
| `gallery` | `command` |
| `queens` | `surveillance` |
| `antechamber` | `vestibule` |
| `kings` | `cockpit` |

The name of the completion token and the destination suggest that solving the puzzle will expose something more than an ancient chamber. This is valuable narrative context, but it is not a translation. In fact, using the word *surveillance* merely because the destination is named `surveillance` did not produce a successful answer.

This is an important distinction: implementation terminology is not necessarily the terminology expected by a user-facing puzzle.

#### Revisiting the grammar

The two altar hints provided a more productive direction:

> The altar's five symbols each appeared somewhere in the seven glyphs. Find each symbol in the translations in your Story tab and write down the single idea it stood for there, left to right.

> Read your five ideas as a sentence: a *thing* that *does something* to *another thing*. Exact wording doesn't matter; the meaning and the order do.

The second hint was decisive. The inscription was not asking me to launch anything. It described something that had been launched and what that thing does.

The first two glyphs form the subject, the third expresses the action, and the last two form the object. Returning to the original references, rather than the synonyms introduced during our failed attempts, gave us the following construction:

| Position | Meaning | Direct reference |
| --- | --- | --- |
| 1 | Launched | Inscription 4 |
| 2 | Artifact | Inscription 3 |
| 3 | Opens | Inscription 6 |
| 4 | Winter | Inscription 2 |
| 5 | Watch | Inscription 6 |

```text
LAUNCHED ARTIFACT | OPENS | WINTER WATCH
      Subject      Action      Object
```

The reference material already contained every necessary concept. What was missing was the correct combination of word forms and grammatical roles.

### Final result

ChatGPT proposed the following sentence after we revisited the references. I entered it in the altar dialog and submitted it:

```text
The launched artifact opens the winter watch.
```

This time the game accepted the translation.

The result was more interesting than a conventional completion notification. The Queen's Chamber was transformed into a futuristic surveillance room. The console, the wall display, the cabinet and the surrounding scenery changed, and Angel Candysalt was replaced by Jewel Loggins as the NPC present in the room.

![Surveillance room after solving the eighth glyph](/images/the-eight-glyph-9.png)

*Figure 9. The room after successful submission. Compare the layout and objects with Figure 1.*

The transformation corroborates the client-side mapping from `queens` to `surveillance`. Jewel's subsequent dialogue confirms the presence of engines and the purpose of the room's surveillance equipment. The code had provided a preview of the narrative outcome; the successful translation and the subsequent game state provided the actual verification.

What I found interesting about this challenge was how easy it was to get stuck despite having identified the correct general concepts. The problem was not a lack of data. It was the assumptions we made about that data. Inspecting the application helped explain the validation boundary, but the answer came from returning to the original evidence and reconsidering the sentence structure.

## Customer assessment

This objective is a reasoning and evidence exercise, not a demonstrated software vulnerability. The accepted sentence and the Queen's Chamber transformation corroborate the interpretation, while source inspection explains how the client related the altar input to a new room state. Earlier candidate readings remained hypotheses until tested. The transferable method is to compare independent clues, test a precise prediction and record the visible outcome instead of presenting a plausible translation as a fact.

## NPC closing words

Apparently Angel ran away, and I was left to talk with Jewel Loggins:

> Hold still. Feel that? Engines. The hum was engines all along. I wrote it down. Page forty. Underlined twice.
>
> And look at this room. Every screen is watching something. For once I'm not the one doing the watching, and I don't care for it one bit.
>
> The altar wanted a launch code, and it showed us the winter watcher. Jack built a door that only opens for someone who already knows what's behind it. Clever. I've added that to page forty, in the margin.
>
> Angel ran on ahead to Cold Storage: out to the Corridor, then down through Assembly. She said 'treasure' and 'launch' in the same breath, which is never a good sign.
>
> Cold Storage. Corridor, then Assembly, then the cold door. Angel's there. I'll stay here and take notes on the rumbling. Somebody has to.

## Hints

These hints were recorded in the game badge. Each title opens its original record.

**[One Symbol, One Idea](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintAltar1)** · *From Angel Candysalt*

> The altar's five symbols each appeared somewhere in the seven glyphs. Find each symbol in the translations in your Story tab and write down the single idea it stood for there, left to right.


**[Say It Like a Sentence](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintAltar2)** · *From Angel Candysalt*

> Read your five ideas as a sentence: a thing that does something to another thing. Exact wording doesn't matter; the meaning and the order do.

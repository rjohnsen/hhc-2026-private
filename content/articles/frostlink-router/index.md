+++
title = 'Frostlink Router'
date = 2026-12-02T08:33:22+01:00
draft = true
description = ''
summary = ''
tags = ['HHC2026']
categories = ['Challenge']
showTableOfContents = true
showReadingTime = true
+++

{{< katex >}}

![Tangle Coalbox](/characters/frostlink-router-tangelcoalbox.png)

## Objective

| Difficulty | Description |
| ---------- | ----------- |
| 4/5 | Tangle Coalbox is working a case on a strange router in the King's Chamber. Get inside it, find out what it's been broadcasting, and enter the flag in your badge. The router opens after five completed challenges and a full chat with Tangle. |

## NPC mission statement

> Name's Tangle Coalbox. I work cases. This one's a router: plain plastic box, nice and innocent, and it's lying to everybody in this chamber.
> 
> The banner says "FrostLink Ground Router." So Jack's outfit keeps a box on the ground, too. And that antenna? Busiest witness I've ever met.
> 
> Here's the thing, rookie. This case stays sealed until you've closed five others. Prove you can work a scene, then come back and we'll crack it.
> 
> Once you're in, find out what that box has been saying all this time. Good hunting.

## Solution

Describe the initial observations, investigation, commands, evidence, and solution in chronological order.

### Initial observations

<!-- Screenshots, commands, findings -->

### Investigation

<!-- Add challenge-specific subsections; remove this heading if unnecessary -->

### Final result

<!-- Explain the answer and how it was verified -->

## NPC closing words

> Decrypted. Nice work, gumshoe. The beacon's running a "directive," and the packets are addressed to icecam-07 and... jfrost-tablet. J. Frost. Tablet. Write that down.
> 
> Every packet carries a sat_id. I've got a few theories about what "sat" stands for. I don't like any of them.
>
> And there's a counter called targets that only ever goes up. In my line of work, that's never good news.
> 
> We can read FrostLink now. What it's for is still an open case, and I don't close cases on a hunch.
> 
> A cockpit. So the router talks for the ship. sat_id: satellite. And targets means exactly what I was afraid it meant. Case is open, kid. Let's go shut it down.

## Hints

> The firmware living on the flash chip is the real router, header and all. Extract it, and look for what it validates before it trusts a new image.

> A router rebuilt by hand can boot and still wake up missing something it had before. The files may be identical and still not be the same: a filesystem remembers more about each file than its contents. Compare the image you built with the one you took apart.

> The traffic is encrypted, but whatever decrypts it on the router side needs the same key you do. Everything after that is just patience and a packet capture.

> Once you can modify what's inside, you can also modify who's allowed in. From there, listen to what crosses the wire, and look for what's decrypting it.

<!-- Optional: ## Extras -->


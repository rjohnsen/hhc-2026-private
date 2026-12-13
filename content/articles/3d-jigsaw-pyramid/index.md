+++
title = '3D Jigsaw Pyramid'
date = 2026-11-30T09:25:03+01:00
draft = false
weight = 15
description = 'Completing the impossible ninth pyramid by tracing a hidden client-side builder, recovering an exposed HMAC key, and forging a plausible signed result.'
summary = 'The ninth pyramid cannot be solved within the timer by hand. The client, however, contains both an automatic builder and everything needed to sign a result the server will accept.'
tags = ['HHC2026']
categories = ['Challenge']
showTableOfContents = true
showReadingTime = true
+++

{{< katex >}}

![Eve Snowshoes](/characters/3d-jigsaw-pyramid-evesnowshoes.png)

## Objective

| Difficulty | Description |
| ---------- | ----------- |
| 2/5 | Eve Snowshoes in the Subterranean Chamber is building the pyramid's scale model, all nine layers of it. The last layer's timer isn't fair. Help finish it anyway. |

## NPC mission statement

> Greetings, fellow adventurer! Eve Snowshoes here, expedition lead of this chamber! I've been studying this nearby glyph, comrade. There may be an artifact and an opening in it, but I haven't quite cracked the inscription yet.
>
> Look here, chief: a scale model of the pyramid, block by block, with a puzzle for every size up to nine layers.
>
> The small ones are a jolly jaunt. Level nine has a timer so tight that no explorer alive could stack it in time.
>
> Yet the model does accept a winning result, if you can convince it one arrived honestly. I simply must see the finished model. Onward!
>
> Report back when it's done, comrade, and I'll crack this inscription for the expedition log!

## Solution

The game looks like a spatial puzzle, but Eve's wording points elsewhere. The important part is not only to finish the pyramid. The result must also arrive in a form the application considers honest.

That distinction shaped the investigation. I treated the rendered model, the elapsed time, and the submitted result as separate claims and traced how each one was produced.

### Initial observations

The game scatters numbered cubes around a translucent pyramid. A cube marked `1` belongs on the bottom floor, `2` belongs on the next floor, and so on. The controls allow a selected cube to be moved horizontally, raised, lowered, or returned outside the pyramid.

![The initial four-floor puzzle with numbered cubes and an active timer.](/images/3d-jigsaw-puzzle-1.png)

The interface says that there are ten seconds per block, but the implementation is more restrictive. The timer is calculated as five seconds per cube:

```javascript
const blockCount = pieceMeshes.length;
const timeoutSeconds = blockCount * 5;
```

A nine-floor pyramid contains the sum of the square floor sizes:

$$
\sum_{n=1}^{9} n^2 = 1^2 + 2^2 + \cdots + 9^2 = 285
$$

The resulting limit is therefore:

$$
285 \times 5\text{ seconds} = 1425\text{ seconds}
$$

That is 23 minutes and 45 seconds for 285 individually positioned cubes. The timer is not merely inconvenient. It is the constraint the challenge expects us to bypass.

### Recovering the original client source

The page loads one main JavaScript bundle:

```text
/dist/game.bundle.js
```

The final line of that bundle references a source map:

```javascript
//# sourceMappingURL=game.bundle.js.map
```

The source map contains four original sources, including the application itself:

```text
webpack://pyramid/./node_modules/three/build/three.core.js
webpack://pyramid/./node_modules/three/build/three.module.js
webpack://pyramid/./node_modules/three/examples/jsm/controls/OrbitControls.js
webpack://pyramid/./game.js
```

This removed most of the ambiguity introduced by the minified bundle. Instead of guessing from runtime behaviour, I could inspect the original `game.js` and follow the complete result path.

### Finding the hidden builder

The first useful discovery was an undocumented window event:

```javascript
window.addEventListener("pyramid-speedrun", (event) => {
  runSpeedrun(event?.detail?.levels);
});
```

Its handler constrains the requested level to the normal range, starts a new game, and schedules an automatic builder:

```javascript
function runSpeedrun(levels) {
  const parsedLevels = Number.parseInt(levels, 10);
  const safeLevels = Math.min(
    9,
    Math.max(2, Number.isFinite(parsedLevels) ? parsedLevels : 4)
  );

  levelsInput.value = String(safeLevels);
  startGame();

  requestAnimationFrame(() => {
    autoBuildCurrentPyramid();
  });
}
```

`autoBuildCurrentPyramid()` does not just change a completion flag. It releases every piece, sorts the cubes by required floor, finds a free slot on the matching floor, places each cube, and finally calls the normal `checkWin()` function. The rendered model is genuinely complete according to the client's own rules.

I triggered it from the developer console:

```javascript
window.dispatchEvent(
  new CustomEvent("pyramid-speedrun", {
    detail: { levels: 9 },
  })
);
```

The result was immediate: all 285 cubes moved into place, the level changed to `9`, and the timer changed to `Done`.

The server still rejected the result:

```text
cheating is not allowed
```

![The hidden builder completes level nine, but the server rejects the near-zero elapsed time.](/images/3d-jigsaw-puzzle-2.png)

This was an important boundary. The model was complete, but its completion time was implausibly short. The hidden builder solved the geometry, not the validation.

### Tracing the result submission

The normal win path calculates the elapsed time and posts it to `/api/level-result`:

```javascript
const elapsedMs = Math.max(0, Date.now() - gameStartMs);
postLevelResult(currentLevels, elapsedMs);
```

The request contains three client-controlled values:

```json
{
  "level": 9,
  "elapsedMs": 600000,
  "signature": "<hex-encoded HMAC>"
}
```

The signature initially looks like the control that should prevent tampering. The client creates an HMAC-SHA256 over the level and elapsed time:

```javascript
const payload = encoder.encode(`${level}:${elapsedMs}`);
const signatureBuffer = await crypto.subtle.sign(
  "HMAC",
  cryptoKey,
  payload
);
```

The key, however, is embedded in the same public client source:

```javascript
const RESULT_SIGNING_KEY = "Pr377ySur37hisIsS3cur3";
```

An HMAC proves knowledge of a secret. It does not prove where a result came from when the verifier gives that secret to every browser. Once the key is present in client code, any player can sign an arbitrary level and elapsed time.

### Establishing the accepted time window

I tested correctly signed level-nine submissions while varying only `elapsedMs`. Invalid times were rejected before the endpoint checked for the HHC player context. Valid times reached the next validation stage.

| `elapsedMs` | Server result |
| ----------: | ------------- |
| `569999` | `cheating is not allowed` |
| `570000` | Passed time validation |
| `1425000` | Passed time validation |
| `1425001` | `time limit exceeded` |

The minimum is exactly two seconds per cube:

$$
285 \times 2\text{ seconds} = 570000\text{ ms}
$$

The maximum is the game's five-second timer:

$$
285 \times 5\text{ seconds} = 1425000\text{ ms}
$$

The accepted interval for level nine is consequently:

$$
570000 \leq \text{elapsedMs} \leq 1425000
$$

I selected `600000` milliseconds, or ten minutes. It is safely inside the accepted interval and remains consistent with a human-looking completion time.

### Creating a plausible signed result

The following console code imports the exposed key, signs the message `9:600000`, encodes the HMAC as hexadecimal, and submits it through the active challenge session:

```javascript
(async () => {
  const encoder = new TextEncoder();
  const level = 9;
  const elapsedMs = 600000;

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode("Pr377ySur37hisIsS3cur3"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signatureBytes = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`${level}:${elapsedMs}`)
  );

  const signature = Array.from(
    new Uint8Array(signatureBytes),
    (byte) => byte.toString(16).padStart(2, "0")
  ).join("");

  const response = await fetch("/api/level-result", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ level, elapsedMs, signature }),
  });

  console.log(await response.json());
})();
```

Running the request in the challenge tab matters. Direct requests without the active HHC context reach the time validator but are subsequently rejected with `Missing player resource ID`.

### Final result

The server accepted the signed ten-minute result:

```javascript
{ message: "wow, well done" }
```

![The completed nine-floor pyramid and the successful API response.](/images/3d-jigsaw-puzzle-3.png)

The final client state showed level `9`, `Time Left: Done`, a completed nine-floor model, and a successful `POST` to `/api/level-result`.

![The completed nine-floor pyramid after validation.](/images/3d-jigsaw-puzzle-4.png)

The solution depends on two client-side capabilities that become much more powerful together:

1. The undocumented `pyramid-speedrun` event exposes the internal automatic builder.
2. The result-signing secret is distributed with the untrusted client.

The first capability produces a model that satisfies the game's local geometry checks. The second lets the player replace the implausibly short runtime with any value accepted by the server. Neither observation alone is the full solution; the bypass is the chain between them.

## Customer assessment

**Finding and impact.** The client exposed both an automatic builder and the HMAC key used to sign a reported result. The accepted ten-minute submission demonstrates that a plausible signed result was accepted without a corresponding manual solve. A signature does not prove an event occurred when the reporting client can produce that signature.

**Recommendation.** Keep the signing key on the server, measure elapsed time there and bind each result to an issued attempt. Recalculate or independently verify the puzzle state before recording a completion. A regression test should submit a correctly formatted but synthetic client result and confirm rejection. The observed API response proves acceptance in this challenge instance; it does not reveal every server-side validation rule.

## NPC closing words

> Huzzah, comrade! Level nine, signed and sealed!
>
> But look at the finished model. The bottom layer isn't a base at all. It's cut off, like the model keeps going down.
>
> This pyramid isn't a building sitting on the ice. It's the tip of something much bigger underneath.
>
> Another expedition success, comrade! I can finally translate this glyph. It reads: "The artifact reveals the sealed gaze." I've recorded that translation in your Story tab. Collect all seven, then take your notes to the altar in the Queen's Chamber.
>
> I've marked "something bigger, below" on our expedition map. Nobody wants to volunteer for that corner, chief.

## Hints

These hints were recorded in the game badge. Each title opens its original record.

**[Never Race the Clock](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintJigsaw1)** · *From Eve Snowshoes*

> If a timer looks impossible, it probably is, by design. Look at what happens after a level ends rather than trying to beat the countdown.


**[The Key Ships With the Page](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintJigsaw2)** · *From Eve Snowshoes*

> The code that signs a result has to run somewhere the browser can reach, which means it has to ship somewhere the browser can read. Source maps and bundled files are worth a look.

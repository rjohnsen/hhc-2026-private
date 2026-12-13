+++
title = 'Holiday Hack Hero'
date = 2026-11-20T08:16:36+01:00
draft = false
weight = 2
description = 'Reverse engineering Holiday Hack Hero and automating the Expert song through its own hit-detection logic.'
summary = 'The Expert finale was too fast to play comfortably. Rather than chasing notes on screen, I inspected the JavaScript game state and built an autoplayer around the existing hit-detection method.'
tags = ['HHC2026', 'JavaScript', 'Reverse Engineering', 'Automation']
categories = ['Challenge']
showTableOfContents = true
showReadingTime = true
+++

{{< katex >}}

![Noel Boetie](/characters/holiday-hack-hero-noelboetie.png)

## Objective

| Difficulty | Description |
| ---------- | ----------- |
| 2/5 | Noel Boetie on the Castle Approach needs the Holiday Hack Hero finale cleared before the festival. The hardest song is charted faster than any elf can play. |

## NPC mission statement

> Oh, hello! Noel Boetie, stage manager for the Castle Approach festival. Welcome to Holiday Hack Hero!
>
> The easy carols play beautifully. I've tested them forty-one times. I counted.
>
> The finale, though, is charted so fast that no pair of hands at the North Pole can keep up. I asked. I asked everyone.
>
> Could you give it a clean run? However you get there, I just need every cue to land.
>
> And if you could hurry a little... that pyramid's shadow creeps about fifteen inches closer to my stage every day. I've been measuring that, too.

## Solution

Holiday Hack Hero is a browser-based rhythm game in which notes move towards a target and the player presses the corresponding keys at the right moment. The objective is to clear the Expert version of *Winter Oveland*, where the note sequence is considerably less forgiving than the Easy version.

I could have tried to automate the keyboard, or perhaps build something that recognised the notes on screen. Both approaches would have meant recreating information that the game already possessed. The browser knows which notes are coming, which lane they belong to, and when they should be played. My first task was to find where it kept that information.

### Initial observations

The very first I was greeted with was an retro cool loading screen: 

![Holiday Hack Hero song selection](/images/holiday-hack-hero-1.png)

This game offers two songs: *Winter Oveland* on Easy and *Winter Oveland - But Harder* on Expert. The latter requires at least 95% accuracy. Playing the Expert chart made it clear why Noel needed some help.

![Holiday Hack Hero song selection](/images/holiday-hack-hero-2.png)

The game interface itself was pretty much standard Guitar Hero: 

![Holiday Hack Hero song selection](/images/holiday-hack-hero-3.png)

The interface suggests that the challenge is about reaction time. From the application’s perspective, however, a moving note is simply an object with a scheduled time and a lane. A key press is another event that is compared against that schedule. If the underlying state and the input handler are accessible, the visual interface becomes optional.

### Investigation

#### Inspecting the application

I opened the browser’s Developer Tools (`F12`) and examined the JavaScript files loaded by the page. The HTML referenced Phaser and Tone.js, alongside several application-specific scripts:

```html
<script src="vendor/phaser.min.js"></script>
<script src="vendor/Tone.min.js"></script>
<script src="chart-loader.js"></script>
<script src="beatmaps.js"></script>
<script src="game-common.js"></script>
<script src="game.js"></script>
<script src="volume.js"></script>
```

Phaser 3.60.0 provides the game framework and Tone.js handles audio functionality. The application’s own logic is in the other scripts, particularly `beatmaps.js`, `game-common.js`, and `game.js`.

![The JavaScript files loaded by the game](/images/holiday-hack-hero-4.png)

In `beatmaps.js`, the relevant song is defined as:

```javascript
winter_oveland_hard: {
    title: "Winter Oveland - But Harder",
    artist: "Ninjula",
    difficulty: "Expert",
    bpm: 105,
    encrypted: false,
    allowsBypass: false,
    requiredAccuracy: 95,
    chartPath: 'assets/charts/Winter Oveland Hard.chart',
    hasAudio: true,
    audioPath: 'assets/Winter_Ovah-land_with_silence.mp3',
    backgroundVideo: 'assets/images/background.mp4'
}
```

The chart file contains the note sequence, and `chart-loader.js` handles loading it. The chart is not encrypted, so parsing it independently was an option. But writing a separate chart player seemed unnecessary when the running game had already done the work.

#### Looking inside the running game

Towards the end of `game.js`, I found the following:

```javascript
const game = new Phaser.Game(config);
window.game = game;
```

The Phaser instance is exposed through `window.game`. This means it can be inspected directly from the JavaScript console. The rhythm game runs in a scene named `GameScene`, which we can retrieve with:

```javascript
const scene = window.game.scene.getScene('GameScene');
```

The scene holds its active notes in `this.notes`. Looking at `spawnNote(t, l)` shows what each note contains:

```javascript
n.setData('t', t);
n.setData('l', l);
n.setData('hit', false);
n.setData('golden', isGolden);
this.notes.push(n);
```

Here, `t` is the scheduled note time, `l` is the lane, and `hit` records whether the note has been played. `golden` identifies a bonus note. During gameplay, we can inspect the note data without having to interpret any graphics:

```javascript
const scene = window.game.scene.getScene('GameScene');
console.table(scene.notes.map(n => ({
    time: n.getData('t'),
    lane: n.getData('l'),
    hit: n.getData('hit')
})));
```

![Inspecting note timings and lanes](/images/holiday-hack-hero-5.png) 

That answered the first question. The game exposed both the notes and the information needed to decide when to play them. I still needed to determine how a hit was registered.

#### Following the input handler

The relevant method in `GameScene` is `onKeyPress(lane)`. Its hit-detection logic can be reduced to the following excerpt; unrelated visual effects are omitted:

```javascript
onKeyPress(lane) {
    if (!gameState.isPlaying) return;
    const ct = this.time.now - gameState.startTime;
    let best = null, bestD = Infinity;

    this.notes.forEach(n => {
        if (n.getData('l') === lane && !n.getData('hit')) {
            const adjustedNoteTime = n.getData('t') - this.audioOffset;
            const d = Math.abs(adjustedNoteTime - ct);
            if (d < bestD) { bestD = d; best = n; }
        }
    });

    if (best && bestD <= gameConfig.goodWindow) {
        this.hitNote(best, bestD);
    }
}
```

The method checks the requested lane, identifies the unplayed note closest to the current playback position, and registers a hit if the difference is small enough. Crucially, it takes a **lane number**, not a keyboard event. The keyboard handler happens to call `onKeyPress()`, but other JavaScript can call it too.

For example, `scene.onKeyPress(0)` attempts to hit the closest note in lane zero. It does **not** automatically award points; the timing check still applies. What it gives us is a direct interface to the game's existing hit detection, with no need to generate synthetic keyboard events.

#### Getting the timing right

The relevant thresholds are defined in `game-common.js`:

```javascript
perfectWindow: 35,
greatWindow: 80,
goodWindow: 130,
perfectScore: 100,
greatScore: 75,
goodScore: 50
```

A Perfect hit must fall within 35 milliseconds of the note's adjusted time, whether early or late. The game calculates the difference between scheduled note time (minus the audio offset) and elapsed playback time:

$$
\Delta t = (t_{\text{note}} - t_{\text{offset}}) - t_{\text{elapsed}}
$$

The Perfect window is therefore:

$$
|\Delta t| \leq 35\,\mathrm{ms}
$$

I chose a narrower target window of 20 milliseconds for the autoplayer:

$$
|\Delta t| \leq 20\,\mathrm{ms}
$$

This leaves some margin inside the Perfect threshold. It is not a guarantee of precision: `requestAnimationFrame()` is constrained by browser scheduling and frame rate. But the approach proved accurate enough in practice.

#### Putting the pieces together

The autoplayer only needs to inspect unplayed notes, calculate how far they are from their scheduled time, and call `onKeyPress()` when one enters the chosen window. The game then performs its normal hit detection and scoring.

{{< mermaid >}}
flowchart TD
    A["Read GameScene notes"] --> B["Calculate timing difference"]
    B --> C{"Within 20 ms?"}
    C -->|No| A
    C -->|Yes| D["Call onKeyPress(lane)"]
    D --> E["Game validates and scores hit"]
    E --> A
{{< /mermaid >}}

Here is the script I ran in the browser console:

```javascript
(() => {
    window.termHeroBot?.stop?.();

    const bot = {
        running: true,
        fired: 0,
        frame: null,

        stop() {
            this.running = false;
            cancelAnimationFrame(this.frame);
            console.log(`[TermHero] Stopped. Hits: ${this.fired}`);
        }
    };

    window.termHeroBot = bot;

    function tick() {
        if (!bot.running) return;

        try {
            const scene = window.game?.scene?.getScene('GameScene');

            if (scene?.sys?.isActive() && gameState.isPlaying) {
                const elapsed = scene.time.now - gameState.startTime;

                const due = scene.notes
                    .filter(n => n?.active && !n.getData('hit'))
                    .map(n => ({
                        note: n,
                        lane: n.getData('l'),
                        delta: n.getData('t') - scene.audioOffset - elapsed
                    }))
                    .filter(n => Math.abs(n.delta) <= 20)
                    .sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta));

                for (const { note, lane } of due) {
                    if (!note.active || note.getData('hit')) continue;
                    scene.onKeyPress(lane);
                    if (note.getData('hit')) bot.fired++;
                }
            }
        } catch (err) {
            console.error('[TermHero]', err);
            bot.stop();
            return;
        }

        bot.frame = requestAnimationFrame(tick);
    }

    console.log('[TermHero] Armed. Start Expert!');
    bot.frame = requestAnimationFrame(tick);
})();
```

The script uses the game's own Phaser clock, avoiding a second timing reference. On each animation frame, it checks the active scene and selects notes within ±20 milliseconds of their adjusted schedule. Sorting by absolute timing difference lets it deal with notes that fall due at nearly the same time, including notes in different lanes.

Calling `scene.onKeyPress(lane)` is the only action needed to attempt a hit. Afterward, the script checks whether the note's `hit` property has changed and increments its own counter. It does not alter the game's score or combo variables.

#### Testing the autoplayer

I pasted the script into DevTools while Holiday Hack Hero was open. The console reported:

```text
[TermHero] Armed. Start Expert!
```

I then started *Winter Oveland - But Harder* normally. As notes entered the timing window, the script called the corresponding lane handler and the game registered the hits. The autoplayer worked successfully during the Expert run.

![The autoplayer running during the Expert song](/images/holiday-hack-hero-6.png)

If necessary, the script can be stopped without reloading the page:

```javascript
termHeroBot.stop();
```

#### What about the server?

The source also contains a mechanism for sending periodic scoring updates. Approximately every five seconds during play, the application calls:

```text
POST /api/session/submit-score
```

These updates include score, accuracy, hit counts, combo and elapsed time. The client also contains a completion workflow using:

```text
POST /api/session/complete-challenge
```

The backend validation code was not available in the downloaded client-side source, so I cannot claim to know all of its checks. It does, however, explain why simply changing the displayed score is a questionable solution: the server may validate more than the final number.

The autoplayer took a different route. It invoked the ordinary hit handler and left scoring, periodic reporting and the completion workflow to the application. No forged score submission was required.

### Final result

The autoplayer successfully cleared the Expert finale, and Noel's closing dialogue confirmed completion. What initially appeared to require exceptional reaction time was reduced to inspecting the game's state and calling a method at the right moment.

![Holiday Hack Hero challenge completed](/images/holiday-hack-hero-7.png) 

The decisive finding was the connection between `scene.notes` and `scene.onKeyPress(lane)`. The former tells us what to play; the latter lets the game decide whether we played it correctly. Once both were accessible, the visual interface was no longer part of the problem.

Noel needed somebody with faster fingers. It turned out that a few lines of JavaScript were sufficient.

## Customer assessment

**Finding and impact.** The autoplayer read the client-held note schedule and invoked the game's own hit-detection method. Noel's closing dialogue confirms completion. This is a fairness issue for a local rhythm challenge rather than evidence of an authentication or server compromise.

**Recommendation.** If scores have competitive value, validate timing and note events in an authoritative component and monitor impossible input patterns. If the game is intentionally client-side, document that its score is a participation signal rather than a tamper-resistant measure of human performance. The practical lesson is to identify which state the client must know and which outcome a server should trust.

## NPC closing words

> A flawless finale! Every note, every cue, not a single percussion emergency. Thank you, truly.
>
> I'm writing down how you did it. Today's clever trick is tomorrow's stage procedure.
>
> Encore any time! The stage is polished, the timing is checked, and the shadow is... still coming. I've moved the speakers back a foot.

## Hints

These hints were recorded in the game badge. Each title opens its original record.

**[Tireless Hands](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintHero1)** · *From Noel Boetie*

> When a job is too fast for human hands, ask what else in your browser can press buttons. The page is more than what's drawn on screen.


**[Feel the Rhythm](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintHero3)** · *From Noel Boetie*

> The game may care when each note arrives, not just whether it does. A performance that's impossibly perfect can look just as wrong as a sloppy one.


**[Backstage Pass](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintHero2)** · *From Noel Boetie*

> Your browser's developer tools show what the game keeps in memory and what it reports when a song ends. Anything the game can do, you can do too.

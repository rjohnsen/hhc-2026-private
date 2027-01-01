+++
title = '5n4ck3y'
date = 2026-11-27T14:43:36+01:00
draft = true
weight = 11
description = 'Solving SN4CK3Y through Morse-code analysis, JavaScript inspection, and a prototype pollution vulnerability in its maintenance console.'
summary = 'A crumpled ticket leads to a Morse-transmitted service flag. A vulnerable configuration merge then turns guest access into a Badge Vault bypass and reveals the final vend code.'
tags = ['HHC2026']
categories = ['Challenge']
showTableOfContents = true
showReadingTime = true
+++

{{< katex >}}

![Fitzy Shortstack](/characters/5n4ck3y-fitzyshortstack.png)

## Objective

| Difficulty | Description |
| ---------- | ----------- |
| 2/5 | Help Fitzy Shortstack in the Grand Gallery get a snack out of 5n4ck3y, a vending machine with opinions. Someone dropped a vend ticket nearby. That's a start. |

## NPC mission statement

> Fitzy Shortstack. "It's just a vending machine," they said. "It'll be fine," they said. I've been studying this nearby glyph during my snack stakeout. I think something is hidden underneath something else. Vague, I know; I'm still working on it.
>
> This is 5n4ck3y. DEF CON regulars may know it. It has a name, a reputation, and a strong opinion about dispensing snacks: it'd rather not.
>
> Funny story. An elf came through earlier, proudly waving a 5n4ck3y ticket, then sneezed. The draft from that doorway past the machine took it right out of their mitten. Last I saw, it was fluttering off toward the next room like it had somewhere to be. Find it, punch the code in, and watch what the machine does next. It won't answer in words.
>
> I've been on this stakeout since lunch. Let's close the case before my donuts go stale.
>
> Close the case and come back. I'll have the glyph figured out by then. Probably.

## Solution

The description suggested a straightforward task: find a ticket, enter a code, and persuade a rather uncooperative vending machine to dispense something. That was only the beginning. The challenge turned out to have two connected components: a vending-machine front panel and a separate maintenance console.

My approach was to follow the evidence in the order it appeared. I first tested the ticket as intended, then used Vivaldi Developer Tools and the application's JavaScript to understand the machine's response. The resulting service flag opened the maintenance console, where an authorisation weakness exposed the final vend code.

### Initial observations

#### A ticket and a vending machine

Fitzy's story pointed toward the next room, where I found a **Crumpled 5N4CK3Y Ticket**. It offered *ADMIT ONE (1) FREE VEND* and had `1337` handwritten in blue marker. This was the first input worth testing; there was no reason to start guessing codes.

![The crumpled SN4CK3Y ticket with the handwritten code 1337](/images/5n4ck3y-1.png)

The vending machine itself was available at [snackey.2026.holidayhackchallenge.com](https://snackey.2026.holidayhackchallenge.com/). Initially, its display read `INSERT SNACKS`. The front panel had a keypad, a red indicator lamp, and a green indicator lamp.

![The SN4CK3Y front panel before entering the ticket code](/images/5n4ck3y-2.png)

I entered `1337` and pressed Enter. Instead of dispensing a badge, the machine changed its display to:

```text
CQ CQ DE 5N4CK3Y
```

The indicator lamps became active, and the machine started emitting a repeating signal. The ticket was valid, but it had not completed the challenge.

![The machine displaying CQ CQ DE 5N4CK3Y after the first code](/images/5n4ck3y-3.png)

This was the first useful pivot. The NPC had warned that the machine would not answer *in words*. I now had a radio-style message on the display and a signal to investigate.

**A small radio detour:** `CQ` is a general call to any station listening, while `DE` identifies the station making the call. `CQ CQ DE 5N4CK3Y` is essentially *"Calling all stations, this is 5N4CK3Y."* For anyone familiar with amateur radio or CW (continuous-wave Morse), the display is a clue to the communication method, not the message itself.

### Investigation

#### Inspecting the JavaScript

Rather than trying to transcribe a rapid flashing light by eye, I inspected the application in Vivaldi Developer Tools. I started by enumerating the JavaScript resources already loaded by the browser:

```javascript
const scripts = [...new Set([
  ...Array.from(document.scripts, s => s.src),
  ...performance.getEntriesByType('resource')
    .map(r => r.name)
    .filter(url => /\.m?js(?:[?#]|$)/i.test(url))
].filter(Boolean))];

console.table(scripts);
```

![JavaScript resources listed in Vivaldi Developer Tools](/images/5n4ck3y-4.png)

The browser had loaded nine JavaScript modules. They separated the application's core logic from the code drawing the front panel:

| File | Relevant responsibility |
| --- | --- |
| `boot.js` | Starts the application, creates the machine object, and mounts the panel. |
| `core/api.js` | Sends codes to the server and obtains initial panel state. |
| `core/machine.js` | Handles input, state transitions, Morse transmission, and vending. |
| `core/morse.js` | Converts text into timed Morse key-down/key-up spans. |
| `core/audio.js` | Produces the 620 Hz Morse sidetone and other synthesized sounds. |
| `core/led.js` | Controls the scrolling text on the front-panel display. |
| `core/keys.js` | Defines the keypad layout and input mapping. |
| `core/hhc.js` | Handles integration with the Holiday Hack Challenge world. |
| `render-css/index.js` | Renders the buttons, lamps, display, and badge animation. |

For a reproducible copy of the relevant source, I used the same-origin `fetch()` interface in the Console to collect the modules into one text file:

```javascript
const paths = [
  '/boot.js', '/core/api.js', '/render-css/index.js',
  '/core/hhc.js', '/core/machine.js', '/core/keys.js',
  '/core/led.js', '/core/morse.js', '/core/audio.js'
];

const files = await Promise.all(paths.map(async path => ({
  path,
  source: await (await fetch(path)).text()
})));

const content = files.map(f =>
  `===== ${f.path} =====\n${f.source}`
).join('\n\n');

const url = URL.createObjectURL(new Blob([content], {
  type: 'text/plain'
}));
const a = document.createElement('a');
a.href = url;
a.download = 'sn4ck3y-sources.txt';
a.click();
setTimeout(() => URL.revokeObjectURL(url), 1000);
```

Two findings mattered immediately. First, `boot.js` explicitly separated the machine's logic from the renderer. Second, it left the machine object reachable from the browser Console:

```javascript
window.__snackey = machine;
```

That debugging reference would become useful later. For now, I wanted to understand how the submitted code was processed.

#### Following `1337` through the application

In `core/api.js`, `submitCode()` sends a JSON request to the server:

```javascript
export function submitCode(code, rid) {
  return post('/api/panel/code', { code, rid });
}
```

The `rid` value is the Holiday Hack world's resource identifier when the application is launched from the game; it can be absent when the panel is opened directly. The important boundary is that the client **submits** the entered code, while the server determines the result.

The `PanelMachine` class in `core/machine.js` defines six states:

| State | Meaning |
| --- | --- |
| `idle` | Waiting for input, with the normal scrolling message. |
| `entry` | Collecting keypad input. |
| `checking` | Waiting for the server's response. |
| `deny` | Displaying a rejection. |
| `flag` | First code accepted; transmitting a service flag in Morse. |
| `vending` | Final vend code accepted; dispensing the badge. |

The response handling shows the distinction between discovering the service flag and actually vending a badge:

```javascript
const res = await api.submitCode(code, hhc.context.resourceId);

if (res.action === 'flag' && res.flag) {
  this._grantFlag(res.flag, res.message, res.token);
} else if (res.action === 'vend') {
  this._vend(res.message, res.token);
} else {
  this._deny(res.message || 'INVALID CODE');
}
```

The first valid code activates `_grantFlag()`. It stores the value received from the server and starts the Morse transmitter:

```javascript
_grantFlag(flag, message, token) {
  this.flag = flag;
  this.token = token || null;
  this._setState('flag');
  // LED and acceptance-sound handling omitted.
  this.startMorse(flag);
}
```

This explained the first screen: `1337` does not itself dispense the badge. It causes the server to return a **service flag**, and the front panel communicates that flag using light and sound.

#### How the Morse transmitter works

The transmitter is split across three modules:

- `core/morse.js` constructs a sequence of `{ on, ms }` spans from the text.
- `core/machine.js` advances through those spans and raises `morse` events for the red lamp.
- `core/audio.js` schedules an audible sidetone using the same spans.

The encoder uses the standard PARIS timing convention at **13 words per minute (WPM)**:

| Morse element | Duration |
| --- | ---: |
| One timing unit | `round(1200 / 13)` = **92 ms** |
| Dot (`.`) | 92 ms |
| Dash (`-`) | 276 ms |
| Gap between elements in a character | 92 ms |
| Gap between characters | 276 ms |
| Sidetone frequency | 620 Hz |
| Delay before repeating the transmission | 2,600 ms |

In `render-css/index.js`, the `morse` event changes the red lamp's `is-keyed` class. The comment in that file even points out that the lamp must switch without a visual fade: at 92 ms per dot, a transition would obscure the signal. The audio code schedules the 620 Hz tones separately, so the timing is not dependent on the display's frame rate.

The Morse text itself is **not hardcoded** in the nine JavaScript modules. It is the `flag` value returned by the server after a successful first-code submission.

#### Decoding the transmission in Vivaldi

One way to solve this would be to record and decode the audible Morse signal, or to time the lamp flashes. Since the JavaScript showed exactly how the signal was produced, I chose a more deterministic approach: decode the already-generated Morse timeline.

After entering `1337`, `window.__snackey._morse.spans` contains the sequence the machine uses to flash the lamp and play the sidetone. I could interpret each key-down span as a dot or dash based on its duration, and each longer key-up span as a character boundary.

I ran the following code in the Vivaldi Console while the transmission was active:

```javascript
const morse = await import('/core/morse.js');
const unit = morse.UNIT_MS;
const spans = window.__snackey?._morse?.spans;

if (!spans) throw new Error('No Morse transmission active');

// The encoder contains the alphabet, but does not export its map.
// Build a reverse lookup using its public timeline() function.
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const lookup = Object.fromEntries(
  [...alphabet].map(char => [
    morse.timeline(char)
      .filter(span => span.on)
      .map(span => span.ms >= unit * 2 ? '-' : '.')
      .join(''),
    char
  ])
);

const symbols = [];
let current = '';

for (const span of spans) {
  if (span.on) {
    current += span.ms >= unit * 2 ? '-' : '.';
  } else if (span.ms >= unit * 3) {
    if (current) symbols.push(current);
    current = '';
  }
}
if (current) symbols.push(current);

const decoded = symbols.map(symbol => lookup[symbol] || '?').join('');

console.table(symbols.map((symbol, i) => ({
  position: i + 1,
  morse: symbol,
  character: lookup[symbol] || '?'
})));
console.log('Decoded Morse:', decoded);
```

![The decoded Morse symbols and recovered service flag in the Console](/images/5n4ck3y-5.png)

The result was:

```text
Y0UR4H4CK3RH4RRY
```

For clarity, the 16 transmitted characters correspond to this sequence:

```text
-.-- ----- ..- .-. ....- .... ....- -.-. -.- ...-- .-. .... ....- .-. .-. -.--
  Y    0    U   R    4    H    4    C    K    3   R    H    4   R   R    Y
```

This approach decodes the **generated Morse signal**, rather than relying on recognizing the sounds by ear. It also gives us an auditable explanation for every character. The code shown is intended for this continuous alphanumeric service flag; it does not attempt to preserve word spacing for arbitrary messages.

#### An alternative: read the service flag directly

While reviewing `boot.js`, I had noticed the global debugging reference `window.__snackey`. Combined with `_grantFlag()` assigning `this.flag = flag`, it offers a much shorter way to read the same value:

```javascript
window.__snackey.flag
// 'Y0UR4H4CK3RH4RRY'
```

This is a useful alternative method for the writeup, but the distinction matters: **it does not bypass the server's code validation**. The value is only present after the server accepts the first code and sends the service flag to the browser. Both methods recover information that the application has already delivered to the client.

It also illustrates a general security property: a value given to browser-side JavaScript is observable, even when the user interface chooses to reveal it only through an unusual channel such as Morse code.

#### Part II: Finding the maintenance console

At this point I had a service flag, not a vended badge. The next component was located back in the Holiday Hack world, beside Fitzy Shortstack: **5n4ck3y Maintenance**.

![The maintenance terminal in the Holiday Hack world](/images/5n4ck3y-6.png)

The console is also directly accessible at [snackey-console.2026.holidayhackchallenge.com](https://snackey-console.2026.holidayhackchallenge.com/). Its powered-down screen specifically asks for the **service flag displayed by the machine's front panel**.

![The powered-down maintenance console requesting the service flag](/images/5n4ck3y-7.png)

I entered `Y0UR4H4CK3RH4RRY` and clicked **Power on**. The console authenticated the session, but identified its role as **`guest`**.

![The authenticated guest session and the maintenance console's controls](/images/5n4ck3y-8.png)

Three details were particularly relevant:

| Console component | What it told me |
| --- | --- |
| **Your session** | The console issues a session identifier and sends it in the `X-Session-Id` header on requests. |
| **Badge Vault** | The final vend code is held behind an **ADMIN ONLY** authorisation check. |
| **Machine Preferences** | User-supplied JSON is **deep-merged** into the live configuration via `POST /api/config`. |

The console also offered a remarkably direct hint: the vault checks an `isAdmin` property missing from the guest session, and asks where JavaScript might obtain a property that an object does not define itself.

The likely answer was the object's **prototype chain**. That gave me a testable hypothesis: an unsafe recursive merge might let user-controlled configuration data influence the property lookup used by the authorisation check.

#### Establishing the authorisation boundary

Before changing any preferences, I checked whether the vault was actually protected. Clicking **Open Vault** as a guest produced:

```text
ACCESS DENIED for role="guest".
Vault requires an admin session.
```

This established a baseline: the maintenance service flag was enough to **authenticate**, but not enough to **authorise** access to the vault.

![The guest-session access denial, with the prototype pollution payload prepared](/images/5n4ck3y-9.png)

That distinction is central to the exploit. Authentication answers *who has a session?* Authorisation answers *what may that session do?* The failure we were looking for was in the second decision.

#### Testing for prototype pollution

JavaScript object property lookup does not stop at an object's own properties. If a property is absent, the runtime can continue searching through the object's prototype chain. For example:

```javascript
const guest = { role: 'guest' };
console.log(guest.isAdmin); // undefined
```

A poorly implemented authorisation check can therefore become vulnerable if untrusted input is able to add an inherited `isAdmin` property. The maintenance console's explicit reference to *deep-merging* JSON suggested a route for doing exactly that.

I replaced the ordinary display preferences with this payload:

```json
{
  "__proto__": {
    "isAdmin": true
  }
}
```

The intention was not to change the visible `role` field. It was to see whether the server-side merge would treat the special `__proto__` key as a path into an object's prototype, resulting in an inherited `isAdmin: true` value.

An important technical distinction: **parsing this JSON is not, by itself, prototype pollution**. The dangerous step is an unsafe merge or assignment operation that follows special property names rather than treating them as untrusted data.

I clicked **Save preferences**. The console reported that the preferences were saved. I then checked the vault again.

The result changed from access denied to:

```text
VAULT OPEN - administrative override accepted.
VEND CODE: 8675309
```

The modal confirmed **VAULT CRACKED** and identified the method as a `__proto__` prototype-pollution payload.

![Badge Vault unlocked, revealing the vend code 8675309](/images/5n4ck3y-10.png)

The session display still identified the user as `guest`. That is the important observation. The experiment did not demonstrate a normal role change. It demonstrated an **authorisation bypass**: a guest session gained access to an operation reserved for administrators after untrusted configuration was merged.

The interface and its success message support prototype pollution as the mechanism. We did not have the maintenance server's implementation, so the exact merge routine and the precise object whose prototype was modified were not independently inspected. Neither detail needs to be invented to explain the observed access-control failure.

#### Returning to the vending machine

The Badge Vault supplied the final code, `8675309`, and instructed us to use it on SN4CK3Y's keypad. I returned to the [vending machine](https://snackey.2026.holidayhackchallenge.com/) and entered that value.

This time, the machine entered its `vending` state. The display read `VENDING`, the green indicator was active, and a badge began to fall out of the middle slot on the second shelf.

![The badge being dispensed after entering the recovered vend code](/images/5n4ck3y-11.png)

Shortly afterwards, the slot was empty and the display changed to `TAKE YOUR BADGE`.

![The empty vend slot and the TAKE YOUR BADGE success message](/images/5n4ck3y-12.png)

This matches `core/machine.js`: the successful `vend` action stops the Morse transmission, moves the machine into `vending`, triggers the dispense animation, and eventually displays the closing message. The client implementation also indicates that the completion token is handled on the server side rather than being manufactured in the browser.

### Final result

**The challenge was completed and the badge was dispensed.** The three values encountered along the way had different purposes:

| Value | Purpose |
| --- | --- |
| `1337` | Ticket code that triggers the Morse transmission. |
| `Y0UR4H4CK3RH4RRY` | Service flag transmitted by SN4CK3Y and accepted by the maintenance console. |
| `8675309` | Final vend code recovered from the Badge Vault after the authorisation bypass. |

The interesting part of this challenge was not guessing the codes. It was following a chain of trust boundaries: ticket to front panel, front panel to server, server to browser, service flag to maintenance console, guest configuration to authorisation logic, and finally the authorised vend operation.

The Morse signal provided the intended path to the maintenance console. JavaScript analysis made that path reproducible and exposed an alternative way of reading the service flag. The second half then demonstrated a much more consequential mistake: **using data affected by a prototype-pollutable merge in an authorisation decision**.

For an application handling untrusted JSON, the defensive lesson is to validate configuration against an explicit schema, reject dangerous property names such as `__proto__`, `constructor`, and `prototype`, avoid unsafe recursive merges, and evaluate administrative privileges from explicit server-controlled session properties, not from inherited object properties. Configuration and authorisation should be separate trust domains.

## Customer assessment

**Finding and impact.** The Morse transmission provided an intended route into maintenance; the decisive boundary failure was the configuration merge that allowed guest-controlled properties to affect authorisation through prototype pollution. The Badge Vault access and final vend demonstrate the effect in this instance.

**Recommendation.** Reject prototype-sensitive keys at every nested level, merge into objects with no prototype or use a vetted schema, and make authorisation decisions from server-owned fields. A useful negative test submits the same polluted configuration as a guest and confirms that the vault remains inaccessible. The ticket, service flag and vend code are separate stages; knowing one should not be treated as proof of privilege for another.

## NPC closing words

> Well, look at that. A successful vend. Curiosity, confusion, Morse code, and a polluted prototype, all for a snack.
>
> Case closed. Productive afternoon.
>
> Snack secured. And while you worked, I finally cracked the glyph. It reads: "Beneath the mountain, the winter vessel is locked away." I've recorded that translation in your Story tab. Collect all seven, then take your notes to the altar in the Queen's Chamber.
>
> The machine's behaving. I'm keeping the maintenance key in my pocket. Trust is earned, especially by appliances.

## Hints

These hints were recorded in the game badge. Each title opens its original record.

**[It's Not Silent](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintSnackey1)** · *From Fitzy Shortstack*

> The panel responds to what you enter, just not in words. Watch its lights closely, and think about older ways of sending a message with only on and off.


**[Borrowed Privilege](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintSnackey2)** · *From Fitzy Shortstack*

> The maintenance terminal trusts data it shouldn't. Think about what happens when an object picks up properties nobody meant to give it.

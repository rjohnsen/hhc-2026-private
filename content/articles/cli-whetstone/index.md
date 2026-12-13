+++
title = 'CLI Whetstone'
date = 2026-11-27T07:59:24+01:00
draft = false
weight = 7
description = 'WebSocket protocol analysis and a self-learning Playwright solver for the CLI Whetstone challenge.'
summary = 'I used the game’s own feedback loop to build a persistent answer database and defeat both predictors with 12 correct answers and 60 points.'
tags = ['HHC2026']
categories = ['Challenge']
showTableOfContents = true
showReadingTime = true
+++

{{< katex >}}

![Bubble Lightington](/characters/cli-whetstone-bubblelightington.png)

Rather than competing against the two predictors manually, I investigated the game's WebSocket protocol and client-side implementation. Using JavaScript runtime instrumentation and a Playwright-based solver, I collected the correct answers during one match and reused them in another. The automated solver answered all twelve questions correctly, scored 60 points and achieved a mean server-reported reaction time of 188.75 milliseconds.

## Objective

| Difficulty | Description |
| ---------- | ----------- |
| 1/5 | Bubble Lightington in the Passageway is stuck with an old stone console that only speaks command line. It won't call you sharp until you out-answer its two predictors. |

## NPC mission statement

> Oh, phew, hello! Bubble Lightington, in a right tizzy, I'm afraid. I've been studying this nearby glyph between drills. Those repeated shapes might be watchers, but I've only a vague idea of what the whole thing means.
>
> This old stone console only speaks command line, and my circuits are tied in knots trying to keep up.
>
> It calls itself a whetstone. Every drill sharpens you a little more, and the timed rounds are a proper kerfuffle.
>
> Would you work your way through its challenges? Pipe, grep, find, the whole toolbox, until the stone says you're sharp.
>
> Heavens, I'll hold the lantern. I'm very good at holding lanterns.
>
> And when you're done, pop back and tell me all about it. I'll have that glyph untangled by then, heavens willing.

## Solution

### Initial observations

The challenge is hosted at [whetstone.2026.holidayhackchallenge.com](https://whetstone.2026.holidayhackchallenge.com). The operation I investigated was called *Operation Parts Finder*. I was presented with a series of incomplete `find` commands and had to select the missing argument. My opponents were two bots, Augur and Echo.

To pass the trial, I had to answer at least nine of twelve questions correctly and finish with more points than either bot. Knowing the command was therefore only part of the problem. I also had to answer quickly.

![A command-line question during the prompt phase](/images/cli-whetstone-question-02-prompt.png)

I could have solved this by answering the questions manually. However, I was more interested in how the application worked. The question I wanted to investigate was whether the information exposed by the game during one match could be used to automate the next.

### Investigation

#### Inspecting the network traffic

I opened Developer Tools in Vivaldi, selected the Network tab and recorded the traffic while playing. I exported the recording as a HAR file and used ChatGPT to assist with the protocol and source code analysis.

The game communicates with the server over a WebSocket. The client constructs the connection as follows:

```javascript
const wsUrl = `${protocol}//${window.location.host}/ws/gravel-pit?id=${pitId}`;
socket = new WebSocket(wsUrl);
```

The `pitId` identifies the match. Rather than implementing a second authenticated WebSocket client, I could use the existing browser session.

The application implements a state machine. The relevant states are:

| Phase | Information available to the client |
|---|---|
| `PROMPT` | Scenario and incomplete command. |
| `ANSWER` | Answer alternatives and current question index. |
| `REVEAL` | Correct answer, explanation and personal result. |
| `SCORING` | Updated standings. |
| `FINAL` | Challenge result and final scores. |

The initial HAR contained 33 WebSocket messages. The server supplied the question and an empty `options` array during `PROMPT`, then supplied the alternatives during `ANSWER`. Both phases were scheduled for ten seconds in the captured example. The correct answer was withheld until `REVEAL`.

For example, I extracted the following client-to-server message from the recording:

```json
{"type":"SUBMIT_ANSWER","choice":2,"question":1}
```

The corresponding server response was:

```json
{
  "type": "ANSWER_CONFIRMED",
  "choice": 2,
  "answer": "-printf",
  "correct": false,
  "reactionTime": 2357,
  "placement": null,
  "points": 0,
  "answeredCount": 1,
  "totalPlayers": 3
}
```

The answer was wrong, but the response was useful: it confirmed that the server evaluated the selected option and returned the reaction time and points. The subsequent `REVEAL` supplied `-print0` as the correct answer. The remaining question was whether I needed to submit anything at all to obtain that feedback.

This gave me a hypothesis: if the same questions were reused in subsequent matches, I could collect the answers in one match and use them to compete in another. There was no need to predict the answer from the command alone.

#### Reviewing the client-side code

To investigate the implementation, I copied the rendered HTML, including the inline JavaScript, from the Whetstone document using the Developer Tools console:

```javascript
copy(document.documentElement.outerHTML)
```

The relevant JavaScript maintains the following variables:

```javascript
let socket;
let currentState = null;
let currentPlayers = [];
let submittedAnswer = null;
```

Incoming messages are parsed and passed to `handleMessage()`. A `STATE_UPDATE` message eventually reaches `updateState()`, which assigns the state to `currentState` before rendering the relevant phase.

```javascript
socket.onmessage = (event) => {
    const data = JSON.parse(event.data);
    handleMessage(data);
};
```

This means that the application already maintains a structured representation of the question, the alternatives and, eventually, the result. I did not need to scrape the rendered HTML or use OCR to read the questions.

One particularly interesting detail was the following line in the code that renders the answer alternatives:

```javascript
const isDevCorrect = q.devCorrectIndex === i;
```

If the condition is true, the corresponding button receives the `dev-hint` CSS class and is highlighted in green. This looked like a potential shortcut. However, the field was `null` in the captured traffic, and I found no client-side mechanism for enabling it. I therefore did not pursue this as the solution. Its presence alone does not establish that developer mode can be activated by a player.

The function responsible for submitting answers was more useful:

```javascript
function submitAnswer(choice) {
    if (submittedAnswer !== null) return;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    if (currentState?.phase !== 'ANSWER' || !currentState.question) return;
    socket.send(JSON.stringify({ type: 'SUBMIT_ANSWER', choice, question: currentState.question.index }));
    submittedAnswer = choice;
    // The remaining code disables the answer buttons locally.
}
```

The client sends a zero-based answer index, not the answer text. The server reports whether the choice was correct and how long the player took to answer. This distinction matters: memorising the index would make the solution dependent on the ordering of the alternatives.

I considered whether the server would accept multiple submissions or submissions outside the answer phase. Those possibilities were not tested. The solution described here uses the application's ordinary submission function and does not depend on a server-side validation bypass.

#### Building a proof of concept

With the assistance of ChatGPT, I first implemented a small JavaScript proof of concept that wrapped `handleMessage()`. During `REVEAL`, it stored the scenario, command template and correct answer in the browser's Local Storage. During `ANSWER`, it looked up the answer and called `submitAnswer()` with its current index.

The key was constructed from both the scenario and the command template:

```javascript
const key = q.scenario + "|" + q.commandTemplate;
```

Using both fields provides more context than the command alone. Different questions could in principle use the same incomplete command to ask for different behaviour. The answer itself is stored as text rather than as a button position.

I ran the following proof of concept in the Developer Tools console of the Whetstone document while the match was active:

```javascript
(() => {
    const key = "whetstone_answers";
    const answers = JSON.parse(localStorage.getItem(key) || "{}");
    const original = handleMessage;

    handleMessage = function(data) {
        original(data);

        if (data.type !== "STATE_UPDATE") return;

        const state = data.state;
        const q = state.question;

        if (!q) return;

        const id = q.scenario + "|" + q.commandTemplate;

        if (state.phase === "PROMPT") {
            console.log("[PROMPT]", q.scenario);
            console.log("[COMMAND]", q.commandTemplate);
            console.log("[KNOWN ANSWER]", answers[id]);
        }

        if (state.phase === "ANSWER") {
            const answer = answers[id];
            const index = q.options.indexOf(answer);

            if (index >= 0) {
                submitAnswer(index);
                console.log("[AUTO ANSWER]", answer);
            }
        }

        if (state.phase === "REVEAL" && q.answer != null) {
            answers[id] = q.answer;

            localStorage.setItem(
                key,
                JSON.stringify(answers)
            );

            console.log("[LEARNED]", q.answer);
            console.log("[DATABASE]", Object.keys(answers).length);
        }
    };

    console.log("[+] Whetstone learning bot installed");
})();
```

The learned answers could then be inspected using:

```javascript
console.table(JSON.parse(localStorage.getItem("whetstone_answers")));
```

The JavaScript proof of concept worked. However, it had to be injected again after a page reload, and I wanted to collect reproducible evidence from each match. I therefore moved the automation into Python and Playwright.

#### Moving from a browser script to Playwright

Playwright allows a Python program to attach to an existing Chromium-based browser using the Chrome DevTools Protocol (CDP). Since I was using Vivaldi on Windows, I chose to run Python on Windows as well. This removed the need to configure connectivity between WSL and the Windows browser.

I created a virtual environment and installed Playwright from PowerShell:

```powershell
mkdir C:\HHC2026
cd C:\HHC2026
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install playwright
```

I then started Vivaldi with a separate profile and a local debugging endpoint:

```powershell
& "$env:LOCALAPPDATA\Vivaldi\Application\vivaldi.exe" `
    --remote-debugging-port=9222 `
    --remote-debugging-address=127.0.0.1 `
    --user-data-dir="C:\HHC2026\VivaldiProfile"
```

The executable path may differ for a system-wide installation. The separate profile requires signing in to Holiday Hack Challenge again. I verified that the endpoint was reachable using:

```powershell
Invoke-RestMethod http://127.0.0.1:9222/json/version
```

The debugging endpoint grants extensive access to the browser. I kept it on loopback and used a dedicated profile rather than exposing my ordinary browsing session.

The Python script attaches to Vivaldi using:

```python
browser = p.chromium.connect_over_cdp(args.cdp)
```

To locate the Whetstone runtime, the solver enumerates the frames of each browser page and selects the frame matching the challenge host and match path.

```python
for context in browser.contexts:
    for candidate in context.pages:
        for child in candidate.frames:
            parsed = urlparse(child.url)
            if parsed.hostname == HOST and '/gravel-pit/' in parsed.path:
                page, frame = candidate, child
```

This is an excerpt of the discovery logic; the complete implementation also breaks out of the loops when a match is found. This allows the solver to access the game runtime even when it is embedded in another page.

#### Implementing the solver

The [complete Python script](/resources/cli-whetstone/cli-whetstone-solver.py) is included with this article. It polls the JavaScript state at approximately 50 ms intervals, subject to browser and processing overhead:

```python
state = frame.evaluate(
    '() => typeof currentState !== "undefined" ? currentState : null'
)
```

During `ANSWER`, the solver retrieves the known answer and resolves its position in the current set of alternatives:

```python
options = q.get('options') or []
answer = answers.get(key)
if not args.learn_only and answer in options:
    choice = options.index(answer)
```

Before submitting, the actual implementation checks that the question index and phase have not changed, that no answer has already been submitted, and that the WebSocket is open. It then invokes the application's own `submitAnswer(choice)` function.

During `REVEAL`, the solver learns from the server:

```python
answer = q.get('answer')
if answer is not None:
    answers[key] = answer
r['yourAnswer'] = state.get('yourAnswer')
```

The database is persisted as JSON in `evidence/answers.json`, relative to the script. The script also imports answers from the earlier JavaScript proof of concept if they exist in the current browser profile. For a genuinely empty learning run, both sources must be empty. The observed first run reported zero known answers. It saves screenshots during `PROMPT` and `REVEAL`, records server-reported results and generates a Markdown report. Each run receives its own evidence directory.

The workflow can be expressed as follows:

{{< mermaid >}}
flowchart TD
    subgraph Learn["Learning match"]
        L1[Receive question] --> L2[Wait for REVEAL]
        L2 --> L3[Extract correct answer]
    end
    L3 --> DB[(answers.json)]
    subgraph Solve["Solver match"]
        S1[Receive question] --> S2[Look up answer]
        S2 --> S3[Resolve answer index]
        S3 --> S4[Submit answer]
        S4 --> S5[Verify result]
    end
    DB --> S2
    S5 --> E[Export evidence]
{{< /mermaid >}}

#### First match: collecting the knowledge

The first complete recorded run did not submit any answers. This was useful as a controlled observation: would the server disclose the correct answer even if the player did nothing?

It did. After twelve questions, the game reported zero correct answers and zero points for the player. Augur scored 28 points and Echo scored 26. Meanwhile, the solver had collected all twelve answers.

The terminal output below shows the database growing as the server reveals the correct answer to each question. The `None` value indicates that no personal answer was recorded.

![Passive collection of questions and answers in PowerShell](/images/cli-whetstone-learning-terminal.png)

The script supports an explicit passive collection mode:

```powershell
python -u .\whetstone_v12.py --learn-only
```

I actually ran the solver in its default mode with an empty database, as the terminal screenshot shows. I left all unknown questions unanswered. The explicit `--learn-only` option is useful for repeating this experiment even if a database already exists. The [question records](/resources/cli-whetstone/cli-whetstone-learning-questions.json) contain `yourAnswer: null` for all twelve questions, while the [match result](/resources/cli-whetstone/cli-whetstone-learning-result.json) confirms zero points.

#### Second match: testing the hypothesis

I started another match with the learned answers available to the solver. The normal invocation enables automatic submission of known answers:

```powershell
python -u .\whetstone_v12.py
```

I compared the two sets of question records using the scenario and command template as a composite key. All twelve keys matched. The order of questions changed, and the order of answer alternatives differed for all twelve questions. The correct answer moved to a different zero-based index in eleven of them.

The `config.json` question illustrates why storing an answer index would not have worked:

| | Learning match | Solver match |
|---|---|---|
| Question number | 1 | 8 |
| Correct answer text | `-name` | `-name` |
| Correct answer index (zero-based) | 0 | 1 |

The lookup by scenario and command template identified the question independently of its position, and `options.index(answer)` resolved the correct position in the new match.

All twelve submissions were recorded as coming from the knowledge database. The following table is derived from the [second match's question records](/resources/cli-whetstone/cli-whetstone-solver-questions.json). The reaction times are reported by the server, not measured using the Python polling interval.

| # | Scenario | Completed command | Reaction (ms) |
|---:|---|---|---:|
| 1 | Locate empty directories that could be cleaned up | `find . -type d -empty` | 206 |
| 2 | Find only directories named 'src' in the project | `find . -name 'src' -type d` | 193 |
| 3 | Output found filenames separated by null characters for xargs -0 | `find . -name '*.tmp' -print0` | 240 |
| 4 | Show found files in ls -dils format with inode and blocks | `find /tmp -type f -ls` | 188 |
| 5 | Display the filename on stdout after each match (default behavior) | `find . -name '*.txt' -print` | 164 |
| 6 | Find all README files regardless of case (readme, README, Readme) | `find . -iname 'readme*'` | 159 |
| 7 | Find all zero-length files in the directory | `find . -type f -empty` | 169 |
| 8 | Search for files named exactly 'config.json' in /etc | `find /etc -name 'config.json'` | 198 |
| 9 | Delete all empty files from the temp directory | `find /tmp -type f -empty -delete` | 153 |
| 10 | List all symbolic links in /usr/bin | `find /usr/bin -type l` | 183 |
| 11 | Locate all Python source files in the current directory tree | `find . -name '*.py'` | 203 |
| 12 | Find all regular files (not directories or links) under /var/log | `find /var/log -type f` | 209 |

The screenshots for all twelve questions are included in the [question and answer appendix](#questions-and-answers). These commands were reconstructed from the recorded question templates and answers; they were not executed.

### Final result

The server returned the following challenge result:

```json
{
  "won": true,
  "humanScore": 60,
  "humanCorrect": 12,
  "totalQuestions": 12,
  "highestBotScore": 27,
  "minCorrect": 9
}
```

![Trial passed: 12 correct answers and 60 points](/images/cli-whetstone-trial-passed.png)

| Participant | Learning match | Solver match | Correct in solver match |
|---|---:|---:|---:|
| Player | 0 | 60 | 12/12 |
| Augur | 28 | 27 | 10/12 |
| Echo | 26 | 24 | 10/12 |

The server-reported reaction times for the automated submissions were between 153 and 240 ms, with a mean of 188.75 ms and a median of 190.5 ms. The score margin over the highest-scoring bot was 33 points. This was a comparison of passive collection against automated submission, not a benchmark against manual human answering.

What I find interesting about this challenge is that the scoring system did not have to be manipulated. The server graded the answers and returned the final result. The application disclosed enough information during normal operation to turn its feedback mechanism into a persistent knowledge base. Combining that knowledge with deterministic answer selection removed most of the human reaction time from the equation.

This is not evidence of a broken authentication mechanism, a server-side validation bypass or a general-purpose CLI reasoning engine. It demonstrates that the question set was reused across the two observed matches and that the game accepted automated submissions through its existing client function. If the question bank changes, the solver needs to learn the new questions before it can answer them automatically.

#### Security implications

From a security perspective, this challenge illustrates the difference between enforcing the rules of an application and protecting the assumptions on which those rules depend. The server controlled the timing, evaluated the answers and calculated the scores. None of these mechanisms had to be bypassed.

The assumption that a player would independently determine the answer during each match did not hold. By collecting the information disclosed through the application's normal feedback mechanism, I was able to replace manual answer selection with a deterministic lookup.

The individual responses were not particularly interesting from a security perspective. It was their aggregation and reuse across multiple matches that made the automation effective.

## Customer assessment

**Finding and impact.** The two observed matches reused enough question content for the solver to learn correct answers from feedback and submit them through the game's own client function. The server reported 12 correct answers and a 60-point win. This demonstrates answer-bank reuse and automation, not a general ability to reason about new CLI tasks or a server-side authentication bypass.

**Recommendation.** If the score is meant to measure live knowledge, vary question templates and instances, limit direct answer disclosure across repeat attempts and assess whether responses originate from the intended interaction. Keep server-reported scoring separate from client reaction-time measurements; the reported mean of 188.75 ms describes this solver match only.

## NPC closing words

> Hocus pocus, you did it! Sharp as a new icicle.
>
> Odd thing, though. Between rounds, the console kept printing little guesses about what I'd type next. It was right. Every time. Gave me the shivers.
>
> Right! While you tackled those drills, I finished working out this glyph. It reads: "Many watchers surround the Earth without end." I've recorded that translation in your Story tab. Collect all seven, then take your notes to the altar in the Queen's Chamber.
>
> I've stopped typing near it. It's rude to be predicted before you've had your tea.

## Source code and supporting data

The following files contain the implementation and the recorded data used in this investigation.

| Artefact | Description |
|---|---|
| [Python solver](/resources/cli-whetstone/cli-whetstone-solver.py) | Playwright-based implementation used in both recorded matches. |
| [Knowledge database](/resources/cli-whetstone/cli-whetstone-answers.json) | Twelve scenario/template keys and their correct answers. |
| [Learning match — questions](/resources/cli-whetstone/cli-whetstone-learning-questions.json) | Question records from the passive collection run. |
| [Learning match — result](/resources/cli-whetstone/cli-whetstone-learning-result.json) | Server-reported outcome and standings. |
| [Solver match — questions](/resources/cli-whetstone/cli-whetstone-solver-questions.json) | Automated answers and server-reported reaction times. |
| [Solver match — result](/resources/cli-whetstone/cli-whetstone-solver-result.json) | Server-reported outcome and standings. |

To reproduce the experiment, download the Python solver as `whetstone_v12.py` into a fresh directory, use a dedicated browser profile with no previously learned Whetstone answers, and follow the CDP setup above. Run with `--learn-only` and leave the questions unanswered. Once the match ends, the script will have written `evidence/answers.json`. Start the solver again without `--learn-only` and enter a new match. If the same questions recur, the solver will answer them automatically. If using the supplied knowledge database instead, save it as `evidence/answers.json` before starting the solver.

## Questions and answers

The screenshots below were captured during the `REVEAL` phase of the successful solver match (`20261127-091554-021170`). They are presented in the order in which the questions appeared in that match.

### Question 01

Locate empty directories that could be cleaned up

Completed command: `find . -type d -empty`

![Question 01 — correct answer](/images/cli-whetstone-question-01-reveal.png)

### Question 02

Find only directories named 'src' in the project

Completed command: `find . -name 'src' -type d`

![Question 02 — correct answer](/images/cli-whetstone-question-02-reveal.png)

### Question 03

Output found filenames separated by null characters for xargs -0

Completed command: `find . -name '*.tmp' -print0`

![Question 03 — correct answer](/images/cli-whetstone-question-03-reveal.png)

### Question 04

Show found files in ls -dils format with inode and blocks

Completed command: `find /tmp -type f -ls`

![Question 04 — correct answer](/images/cli-whetstone-question-04-reveal.png)

### Question 05

Display the filename on stdout after each match (default behavior)

Completed command: `find . -name '*.txt' -print`

![Question 05 — correct answer](/images/cli-whetstone-question-05-reveal.png)

### Question 06

Find all README files regardless of case (readme, README, Readme)

Completed command: `find . -iname 'readme*'`

![Question 06 — correct answer](/images/cli-whetstone-question-06-reveal.png)

### Question 07

Find all zero-length files in the directory

Completed command: `find . -type f -empty`

![Question 07 — correct answer](/images/cli-whetstone-question-07-reveal.png)

### Question 08

Search for files named exactly 'config.json' in /etc

Completed command: `find /etc -name 'config.json'`

![Question 08 — correct answer](/images/cli-whetstone-question-08-reveal.png)

### Question 09

Delete all empty files from the temp directory

Completed command: `find /tmp -type f -empty -delete`

![Question 09 — correct answer](/images/cli-whetstone-question-09-reveal.png)

### Question 10

List all symbolic links in /usr/bin

Completed command: `find /usr/bin -type l`

![Question 10 — correct answer](/images/cli-whetstone-question-10-reveal.png)

### Question 11

Locate all Python source files in the current directory tree

Completed command: `find . -name '*.py'`

![Question 11 — correct answer](/images/cli-whetstone-question-11-reveal.png)

### Question 12

Find all regular files (not directories or links) under /var/log

Completed command: `find /var/log -type f`

![Question 12 — correct answer](/images/cli-whetstone-question-12-reveal.png)

## Hints

These hints were recorded in the game badge. Each title opens its original record.

**[Hone Before You Duel](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintWhetstone1)** · *From Bubble Lightington*

> The stone's Sharpen mode drills the same find skills on its Competent stone, with no clock and no predictors breathing down your neck. A few laps there and the trial will feel like familiar ground.


**[Four Edges of Find](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintWhetstone2)** · *From Bubble Lightington*

> The trial sticks to four basics: matching names (-name, -iname), picking a file type (-type), choosing how results print (-print, -print0), and spotting empty files and folders (-empty). man find covers all four.


**[Outpace the Predictors](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintWhetstone3)** · *From Bubble Lightington*

> Augur and Echo don't need to be perfect, just quick. Correct answers score more the sooner they land, so once you know it, click it. A loss costs nothing, and the stone always lets you try again.

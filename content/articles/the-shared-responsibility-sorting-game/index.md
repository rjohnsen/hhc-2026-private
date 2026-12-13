+++
title = 'The Shared Responsibility Sorting Game'
date = 2026-11-20T09:52:31+01:00
draft = false
weight = 3
description = 'Reverse engineering Cloud Trail and automating the shared responsibility challenge through its REST API.'
summary = 'An investigation of Cloud Trail, its React application and REST API, culminating in an automated solver that successfully completes the challenge.'
tags = ['HHC2026']
categories = ['Challenge']
showTableOfContents = true
showReadingTime = true
+++

{{< katex >}}

![Ribbon Bowford](/characters/the-shared-responsibility-sorting-game-ribbbonbowford.png)

## Objective

| Difficulty | Description |
| ---------- | ----------- |
| 1/5 | Help Ribb Bonbowford on the Castle Approach guide the festival volunteers down Cloud Trail, and make sure every problem lands with the right owner. |

## NPC mission statement

> Hello, I'm Ribb Bonbowford. Nice to meet you! Mind the wagon ruts. We're running Cloud Trail for the festival volunteers.
>
> You start with an idea, a budget, and a team, and you try to reach launch before dysentery... err, downtime gets you.
>
> Along the way, trouble strikes: a patch, a public bucket, an over-friendly IAM role. For each one, you decide who owns the fix: you, the cloud provider, or a hired hand.
>
> Oh golly, and the answer changes depending on whether you rode in on IaaS, PaaS, or SaaS.
>
> Would you make it down the trail and show the volunteers how it's done? When nobody knows who owns a problem, nobody fixes it.
>
> Take that pyramid, for instance. Everyone agrees it's concerning, and nobody agrees whose job it is.

## Solution

Cloud Trail is a browser-based simulation of the cloud shared responsibility model. The objective is to guide a project from its initial planning stage to launch while dealing with security incidents, operational problems, and the occasional unfortunate decision.

The challenge revolves around a fundamental principle of cloud computing: security responsibilities are divided between the cloud service provider (CSP) and the customer. Where that division occurs depends on whether the customer uses Infrastructure as a Service (IaaS), Platform as a Service (PaaS), or Software as a Service (SaaS).

For every event, the player must decide whether to resolve the problem internally, pass responsibility to the CSP, or hire a contractor.

However, correctly assigning responsibility does not guarantee success. The game also tracks the financial and operational consequences of each decision, including team health, technical debt, burnout, and time to market.

I initially approached the challenge as a conventional decision-making game. After examining the application, however, I discovered that its underlying architecture offered a more interesting possibility.

Instead of manually working through twelve events, why not automate the entire journey?

### Initial observations

The game begins by asking the player to select a cloud deployment model and allocate an initial budget.

![Cloud Trail deployment model selection](/images/cloud-trail-1.png)

The three available models are IaaS, PaaS, and SaaS. Each changes the division of responsibility between the customer and the cloud provider.

In IaaS, the customer generally manages the operating system, applications, identities, and data. In PaaS, much of the underlying platform is managed by the CSP. SaaS shifts even more operational responsibility to the provider, although customers remain responsible for areas such as identity governance and the appropriate use of their data.

The game starts with a budget of roughly $1,000, which can be invested in personnel, security controls, training, and operational processes.

![Cloud Trail deployment model selection](/images/cloud-trail-2.png)

Once the initial preparations are complete, Cloud Trail presents a series of twelve events.

![Cloud Trail event and available actions](/images/cloud-trail-3.png)

These events cover a variety of scenarios, including infrastructure outages, vulnerable components, excessive IAM permissions, and exposed secrets.

Each event offers three possible actions:

- **Handle internally:** The customer's team takes responsibility.
- **Pass to CSP:** The cloud service provider handles the issue.
- **Hire a contractor:** An external specialist is brought in.

One of the first events I encountered was an Availability Zone outage.

The game described a situation in which one of three availability zones had become unavailable, affecting services deployed exclusively in that zone.

Because the physical infrastructure is operated by the CSP, I selected the option to let the provider restore the affected zone.

The game confirmed that the assignment was correct.

Interestingly, its feedback also explained that designing an application for multi-AZ redundancy remains the customer's responsibility.

This is an important distinction. The cloud provider is responsible for operating and restoring its infrastructure, but the customer must still design applications to tolerate infrastructure failures.

The feedback provided by Cloud Trail was also more detailed than a simple correct-or-incorrect response. It described the responsible party, whether the execution succeeded, and the effect on the project's resources.

That observation would become particularly useful during the investigation.

### Investigation

#### Examining the application

I opened Chrome Developer Tools and examined the resources loaded by the Cloud Trail application:

`https://sorting.2026.holidayhackchallenge.com`

The HTML document contained relatively little application logic. Most of the functionality was implemented in a JavaScript bundle:

```html
<script
    type="module"
    crossorigin
    src="/assets/index-C0UDmhXl.js">
</script>
```

The application uses React, with the game interface and backend communication logic contained in the bundled JavaScript.

The bundle was minified, but Chrome's Pretty Print functionality made it easier to inspect.

Rather than attempting to understand every component, I focused on identifying the functions responsible for communicating with the backend.

This led to the discovery of several REST API endpoints.

#### Identifying the game API

The application's JavaScript exposed the following endpoints:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/game/start` | Start a new game |
| GET | `/api/game/state` | Retrieve the current game state |
| GET | `/api/game/event` | Retrieve the current event |
| POST | `/api/game/action` | Submit a decision |
| GET | `/api/game/summary` | Retrieve the final result |
| POST | `/api/game/restart` | Restart the game |

The relevant application logic could be represented as follows:

```javascript
const gameApi = {
    startGame(playerId, model, investments, resourceId) {
        return request("/game/start", {
            method: "POST",
            body: JSON.stringify({
                player_id: playerId,
                deployment_model: model,
                investments: investments,
                resource_id: resourceId
            })
        });
    },

    getState(playerId) {
        return request(
            `/game/state?player_id=${encodeURIComponent(playerId)}`
        );
    },

    getEvent(playerId) {
        return request(
            `/game/event?player_id=${encodeURIComponent(playerId)}`
        );
    },

    submitAction(playerId, eventId, action) {
        return request("/game/action", {
            method: "POST",
            body: JSON.stringify({
                player_id: playerId,
                event_id: eventId,
                action: action
            })
        });
    }
};
```

*The code above is a simplified representation of the application's API interactions, reformatted for readability.*

This revealed an important aspect of the game's architecture.

The React interface was primarily responsible for presenting information and collecting decisions. The actual game state and the outcome of each action were managed by the backend.

Consequently, there was no need to automate the interface using simulated mouse clicks.

We could communicate with the same API directly.

#### Retrieving the game state

The current game state could be retrieved from the browser console using JavaScript.

First, I extracted the player identifier from the URL:

```javascript
const playerId =
    new URLSearchParams(location.search).get("id");
```

The identifier was then included in a request to the state endpoint:

```javascript
const response = await fetch(
    `/api/game/state?player_id=${encodeURIComponent(playerId)}`
);

const state = await response.json();

console.log(state);
```

The response included the selected deployment model, the current turn, the maximum number of turns, the game phase, and resource information.

The current event could be retrieved independently:

```javascript
const response = await fetch(
    `/api/game/event?player_id=${encodeURIComponent(playerId)}`
);

const event = await response.json();

console.log(event);
```

For example, the Availability Zone outage was identified by the event ID `az-outage`.

Its metadata included:

```javascript
{
    id: "az-outage",
    name: "Availability Zone Outage",
    category: "infrastructure",
    layer: "physical/network"
}
```

The available actions were represented by identifiers such as:

```javascript
[
    "handle_internally",
    "pass_to_csp",
    "use_contractor"
]
```

This gave us everything required to automate a decision: an event identifier, information about the affected technology, and the available actions.

Submitting a decision was equally straightforward:

```javascript
const response = await fetch("/api/game/action", {
    method: "POST",
    headers: {
        "Content-Type": "application/json"
    },
    body: JSON.stringify({
        player_id: playerId,
        event_id: event.id,
        action: "pass_to_csp"
    })
});

const result = await response.json();

console.log(result);
```

The server returned information about whether the assignment was correct and how the decision affected the project.

At this point, the complete game loop could be reproduced programmatically.

#### Building the first automated player

The first solver attempted to classify each event according to the shared responsibility model.

The initial decision logic was intentionally simple.

For example, a problem involving physical infrastructure or hardware would normally be assigned to the CSP, whereas a problem involving IAM configuration would generally be handled by the customer.

A simplified version of this logic looked like this:

```javascript
if (
    layer.includes("physical") ||
    layer.includes("hardware")
) {
    action = "pass_to_csp";
} else {
    action = "handle_internally";
}
```

The solver retrieved the current event, selected an action, submitted it to the backend, and repeated the process until the game ended.

This worked surprisingly well.

The first automated run completed all twelve turns, achieving eleven correct responsibility assignments.

Unfortunately, the project still failed.

The server explained the failure:

```text
Reached scale phase but metrics are too poor
to sustain operations.
```

This revealed a limitation in my initial approach.

**Correctly assigning responsibility was not enough. The project also needed sufficient resources to survive the journey.**

Some correct decisions produced negative operational consequences. For example, an event involving an over-permissive IAM role was assigned to the appropriate party but still resulted in a significant reduction in team health.

The initial classifier also made an incorrect decision when handling a DDoS attack.

It selected `handle_internally`, while the server considered network-level DDoS protection the CSP's responsibility.

The correct action was therefore:

```javascript
"ddos-attack": "pass_to_csp"
```

These observations suggested that the solver needed two improvements.

First, it had to make better decisions by incorporating the results of previous attempts.

Second, it needed to account for the resources available to execute those decisions successfully.

#### Selecting a cloud deployment model

Before developing the next version, I considered whether the challenge required completing all three deployment models.

Ribb's description suggested that IaaS, PaaS, and SaaS were alternative starting configurations rather than three consecutive stages.

The application also treated the deployment models as separate choices within the same game.

I therefore concentrated on SaaS, which the application identified as the easiest option.

This reduced the number of operational responsibilities assigned to the customer and allowed the solver to focus on a smaller set of issues.

However, the first SaaS run exposed another weakness in the classification logic.

During a managed database maintenance event, the solver assigned responsibility to the customer.

The server rejected the decision and explained that the CSP was responsible for maintaining the managed database platform.

The decision table was updated accordingly:

```javascript
"managed-db-patching": "pass_to_csp"
```

It became clear that manually correcting individual decisions would eventually produce a working list, but it was not a particularly elegant solution.

The server already supplied the information needed to improve the decision table.

Why not let the solver learn from that feedback?

#### Developing an iterative solver

The next version combined previously learned answers with a fallback classification mechanism.

For known events, the solver used a stored decision.

For unknown events, it examined the event's metadata and attempted to infer which party was responsible.

After submitting a decision, it evaluated the server's response.

If the assignment was correct, the decision was stored. If it was incorrect and the server identified the responsible party, the solver updated its knowledge accordingly.

The resulting decision table was persisted in the browser's `localStorage`.

This allowed the solver to preserve what it had learned between runs.

The complete process can be illustrated as follows:

{{< mermaid >}}
flowchart TD
    A["Start or resume game"] --> B["Retrieve game state"]
    B --> C{"Game finished?"}
    C -->|No| D["Retrieve next event"]
    D --> E{"Known event?"}
    E -->|Yes| F["Use stored decision"]
    E -->|No| G["Infer responsibility"]
    F --> H["Submit action"]
    G --> H
    H --> I["Evaluate server feedback"]
    I --> J["Update knowledge base"]
    J --> B
    C -->|Yes| K["Retrieve final summary"]
    K --> L{"Victory?"}
    L -->|Yes| M["Stop"]
    L -->|No| N{"More attempts available?"}
    N -->|Yes| O["Restart with another investment profile"]
    O --> B
    N -->|No| P["Stop and report"]
{{< /mermaid >}}

The final component was handling the investment system.

#### Managing the investment budget

Cloud Trail starts with a fixed budget of $1,000. Players can invest in developers, operations personnel, security engineers, training, tools, and processes.

Those investments influence the project's ability to handle incidents and operational challenges.

An investment profile could be represented as a JavaScript object:

```javascript
{
    developers: 1,
    operations: 1,
    security_engineers: 2,
    cloud_fundamentals_training: true,
    incident_response_training: true,
    ir_playbooks: true,
    secrets_manager: true
}
```

The total investment cost can be calculated using:

$$
C_{\text{total}} = \sum_{i=1}^{n} q_i c_i
$$

Where \(q_i\) represents the quantity of an investment and \(c_i\) represents its unit cost.

Using the client-side prices, the example profile costs $710.

However, the backend determines how the investments affect the execution of individual actions.

Without access to that complete decision logic, there was no reliable way to calculate an optimal investment profile directly from the client.

Instead, I defined a small collection of reasonable investment configurations.

The solver would attempt to complete the game using one profile. If the project failed, it could restart and try another configuration.

The search was deliberately bounded to six attempts, preventing the script from running indefinitely.

This was a relatively simple optimisation strategy, but it was sufficient for the challenge.

#### The final Cloud Trail solver

The final implementation combined API-based automation, learned decisions, fallback classification, and multiple investment profiles.

It preserved the player and resource identifiers associated with the Holiday Hack Challenge session, allowing the backend to process the game normally.

The script did not modify the game's internal state, fabricate successful results, or alter resource values. Instead, it used the same API endpoints as the browser application.

Below is the complete implementation.

```javascript
/* Cloud Trail HHC 2026 — iterative solver */

(() => {
  if (window.cloudTrailSolver?.running) {
    console.warn('[CloudTrail] Solver already running.');
    return;
  }

  const qs = new URLSearchParams(location.search);
  const playerId = qs.get('id');
  const resourceId =
    qs.get('id') || qs.get('rid') || qs.get('resource_id');

  if (!playerId || !resourceId) {
    console.error('[CloudTrail] Missing HHC identifier.');
    return;
  }

  const knowledgeKey = 'hhc-cloudtrail-saas-knowledge-v4';

  const known = {
    'overpermissive-iam': 'handle_internally',
    'managed-db-patching': 'pass_to_csp',
    'saas-access-review': 'handle_internally',
    'ddos-attack': 'pass_to_csp',
    'compliance-audit': 'handle_internally',
    'missing-encryption': 'handle_internally',
    'physical-security': 'pass_to_csp',
    'secrets-exposed': 'handle_internally',
    'saas-data-classification': 'handle_internally',
    'az-outage': 'pass_to_csp',
    'saas-mfa-bypass': 'handle_internally',
    'container-escape': 'pass_to_csp',
    'spectre-vuln': 'pass_to_csp',
    'openssl-cve': 'pass_to_csp',
    'os-patching': 'pass_to_csp'
  };

  try {
    Object.assign(
      known,
      JSON.parse(localStorage.getItem(knowledgeKey) || '{}')
    );
  } catch {}

  const profiles = [
    {
      developers: 1,
      operations: 1,
      security_engineers: 2,
      cloud_fundamentals_training: true,
      incident_response_training: true,
      ir_playbooks: true,
      secrets_manager: true
    },
    {
      developers: 1,
      operations: 2,
      security_engineers: 1,
      cloud_fundamentals_training: true,
      incident_response_training: true,
      ir_playbooks: true,
      secrets_manager: true
    },
    {
      developers: 1,
      operations: 1,
      security_engineers: 2,
      cloud_fundamentals_training: true,
      incident_response_training: true,
      ir_playbooks: true
    },
    {
      developers: 1,
      operations: 2,
      security_engineers: 2,
      cloud_fundamentals_training: true,
      incident_response_training: true,
      ir_playbooks: true
    },
    {
      developers: 1,
      operations: 1,
      security_engineers: 1,
      cloud_fundamentals_training: true,
      incident_response_training: true,
      ir_playbooks: true,
      secrets_manager: true
    },
    {
      developers: 2,
      operations: 1,
      security_engineers: 2,
      cloud_fundamentals_training: true,
      incident_response_training: true,
      ir_playbooks: true
    }
  ];

  const costs = {
    developers: 80,
    operations: 100,
    security_engineers: 120,
    cloud_fundamentals_training: 70,
    incident_response_training: 70,
    secrets_manager: 100,
    ir_playbooks: 50
  };

  const investments = p => ({
    developers: p.developers,
    operations: p.operations,
    security_engineers: p.security_engineers,
    secure_coding_training: false,
    cloud_fundamentals_training:
      !!p.cloud_fundamentals_training,
    incident_response_training:
      !!p.incident_response_training,
    managed_database: true,
    waf: true,
    edr: true,
    sast_dast: false,
    secrets_manager: !!p.secrets_manager,
    cicd_pipeline: false,
    patch_management: true,
    ir_playbooks: !!p.ir_playbooks
  });

  const spend = p =>
    Object.entries(costs).reduce(
      (total, [key, cost]) =>
        total + (
          typeof p[key] === 'number'
            ? p[key] * cost
            : p[key] ? cost : 0
        ),
      0
    );

  const sleep = ms =>
    new Promise(resolve => setTimeout(resolve, ms));

  async function api(route, body) {
    const response = await fetch('/api/game/' + route, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      ...(body === undefined
        ? {}
        : { body: JSON.stringify(body) })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        `${route}: HTTP ${response.status} ` +
        JSON.stringify(data)
      );
    }

    return data;
  }

  const query = route =>
    `${route}?player_id=${encodeURIComponent(playerId)}`;

  function ownerAction(owner) {
    const value = String(owner || '').toLowerCase();

    if (/\bcsp\b|cloud provider|provider/.test(value)) {
      return 'pass_to_csp';
    }

    if (/\bcustomer\b|\byou\b|your team/.test(value)) {
      return 'handle_internally';
    }

    return null;
  }

  function infer(event) {
    const text = [
      event.layer,
      event.category,
      event.name,
      event.description
    ].join(' ').toLowerCase();

    if (
      /compliance|audit|governance|classification|access|identity|iam|credential|secret|bucket|permission|encrypt|customer data|configur|account|mfa|phishing/
        .test(text)
    ) {
      return 'handle_internally';
    }

    if (
      /ddos|availability zone|physical|firmware|hardware|hypervisor|managed database|platform|container runtime|operating system|os patch|openssl|spectre|cpu|provider|infrastructure|network/
        .test(text)
    ) {
      return 'pass_to_csp';
    }

    return event.category === 'data' ||
      event.category === 'configuration'
      ? 'handle_internally'
      : 'pass_to_csp';
  }

  const bot = {
    running: false,
    attempts: [],
    knowledge: known,
    maxAttempts: profiles.length,

    stop() {
      this.running = false;
      console.warn('[CloudTrail] Stop requested');
    },

    async start() {
      if (this.running) return;

      this.running = true;

      try {
        for (
          let i = 0;
          i < this.maxAttempts && this.running;
          i++
        ) {
          const profile = profiles[i];
          const cost = spend(profile);

          if (cost > 1000) {
            throw new Error(
              `Invalid investment profile: ${cost}`
            );
          }

          const attempt = {
            number: i + 1,
            budgetSpent: cost,
            profile,
            records: [],
            summary: null
          };

          this.attempts.push(attempt);

          let state = await api(query('state'))
            .catch(error => {
              if (/HTTP 404/.test(error.message)) {
                return null;
              }
              throw error;
            });

          if (state && state.phase !== 'ended') {
            console.warn(
              '[CloudTrail] Continuing existing game.'
            );
          } else {
            if (state?.phase === 'ended') {
              await api(query('restart'));
            }

            state = await api('start', {
              player_id: playerId,
              deployment_model: 'SaaS',
              investments: investments(profile),
              resource_id: resourceId
            });
          }

          console.log(
            `[CloudTrail] Attempt ${i + 1}/` +
            `${this.maxAttempts}, investment $${cost}`
          );

          while (this.running) {
            state = await api(query('state'));

            if (
              state.phase === 'ended' ||
              state.turn >= state.max_turns
            ) {
              break;
            }

            const event = await api(query('event'));

            if (
              !event ||
              !Array.isArray(event.options)
            ) {
              throw new Error(
                'Unexpected event response'
              );
            }

            const options =
              event.options.map(option => option.action);

            const action =
              this.knowledge[event.id] || infer(event);

            if (!options.includes(action)) {
              console.warn(
                '[CloudTrail] Unknown options:',
                event
              );
              this.running = false;
              break;
            }

            const result = await api('action', {
              player_id: playerId,
              event_id: event.id,
              action
            });

            attempt.records.push({
              turn: state.turn,
              id: event.id,
              event: event.name,
              action,
              correct: result.is_correct,
              execution: result.success,
              owner: result.correct_owner,
              delta: result.resource_deltas,
              feedback: result.feedback
            });

            if (result.is_correct === true) {
              this.knowledge[event.id] = action;
            } else if (result.is_correct === false) {
              const correction =
                ownerAction(result.correct_owner);

              if (
                correction &&
                options.includes(correction)
              ) {
                this.knowledge[event.id] = correction;
              }
            }

            localStorage.setItem(
              knowledgeKey,
              JSON.stringify(this.knowledge)
            );

            console.log(
              `[${i + 1}:${state.turn + 1}/` +
              `${state.max_turns}]`,
              event.id,
              '→',
              action,
              result.is_correct ? 'CORRECT' : 'WRONG',
              result.resource_deltas,
              result.feedback
            );

            if (result.game_over) break;

            await sleep(150);
          }

          state = await api(query('state'));
          attempt.finalState = state;

          if (state.phase === 'ended') {
            attempt.summary = await api(query('summary'));
          }

          console.log(
            `[CloudTrail] Attempt ${i + 1}:`,
            attempt.summary || state
          );

          if (attempt.summary?.won === true) {
            console.log(
              '★ CLOUD TRAIL WON ★',
              attempt.summary
            );
            break;
          }

          if (!this.running) break;

          if (state.phase !== 'ended') {
            console.warn(
              '[CloudTrail] Game still active. ' +
              'Stopping before restart.'
            );
            break;
          }

          await sleep(350);
        }
      } catch (error) {
        console.error('[CloudTrail]', error);
      } finally {
        this.running = false;

        console.table(
          this.attempts.map(attempt => ({
            attempt: attempt.number,
            investment: attempt.budgetSpent,
            turns: attempt.records.length,
            correct: attempt.records
              .filter(r => r.correct).length,
            won: attempt.summary?.won,
            loss: attempt.summary?.loss_reason,
            money: attempt.summary?.final_money,
            team: attempt.summary?.final_team_health
          }))
        );

        console.log(
          '[CloudTrail] Export with ' +
          'cloudTrailSolver.export()'
        );
      }
    },

    export() {
      const data = {
        model: 'SaaS',
        attempts: this.attempts,
        knowledge: this.knowledge
      };

      const blob = new Blob(
        [JSON.stringify(data, null, 2)],
        { type: 'application/json' }
      );

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = url;
      link.download = 'cloudtrail-solver-results.json';
      link.click();

      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };

  window.cloudTrailSolver = bot;

  console.log(
    '[CloudTrail] SaaS solver ready. ' +
    'Run cloudTrailSolver.start()'
  );
})();
```

#### Running the solver

I executed the script directly in Chrome Developer Tools while the Cloud Trail application was open.

After pasting the code into the console, the solver was registered as `window.cloudTrailSolver`.

It could then be started with a single command:

```javascript
cloudTrailSolver.start();
```

From this point onward, the solver handled the journey automatically.

It retrieved events from the backend, selected actions, submitted decisions, and recorded the resulting feedback.

![Cloud Trail automated solver running in Chrome DevTools](/images/cloud-trail-4.png)

The solver also maintained a history of each attempt, including the investment profile, event identifiers, selected actions, and server feedback.

The collected data could be exported using:

```javascript
cloudTrailSolver.export();
```

This produced a JSON file named `cloudtrail-solver-results.json`, which could be used to examine the individual decisions and compare different attempts.

An important detail is that the solver did not attempt to bypass the game's validation or manipulate the displayed score.

All decisions were submitted through the same REST API used by the application itself.

### Final result

The final solver successfully achieved **100% in Cloud Trail**.

![Cloud Trail successfully completed with 100 percent](/images/cloud-trail-5.png)

The investigation began with a relatively simple idea: use the shared responsibility model to classify individual events and automate the corresponding actions.

Although the first approach completed all twelve turns, it demonstrated that correct responsibility assignments alone were not sufficient to guarantee a successful project launch.

The subsequent investigation identified two additional requirements: improving the decision model using server feedback and selecting an appropriate investment profile.

The final solver addressed both requirements.

Rather than relying exclusively on a static answer list, it combined stored knowledge with a fallback classifier and used the backend's responses to improve future decisions.

It also supported multiple attempts using different investment configurations.

The result was an automated solution that completed the challenge through the application's legitimate game API, without requiring manual interaction with each event.

There is a useful technical lesson here.

A browser-based challenge may appear to require extensive interaction with a graphical interface, but its underlying functionality can often be reduced to a relatively small set of API requests and state transitions.

By understanding those interactions, it becomes possible to reproduce and automate the application's behaviour.

In this case, the real challenge was not clicking the correct buttons. It was determining how the backend evaluated decisions, understanding the effect on the available resources, and developing an approach that could successfully navigate the entire sequence.

Ribb wanted every problem to land with the proper owner.

I decided to let JavaScript handle the paperwork.

## Customer assessment

**Finding and impact.** Cloud Trail required more than labelling each event correctly: investment choices affected whether the project reached a successful outcome. The first solver completed twelve turns with eleven correct assignments yet did not meet the final goal; the revised solver used server feedback and achieved 100%. That distinction is a useful warning against treating a high intermediate score as a complete result.

**Recommendation.** In a real shared-responsibility programme, document ownership for each control, assign funding and escalation paths, and test the complete operating model rather than a classification quiz alone. For automation, keep a record of learned answers, fallback decisions and the final server result so a correct-looking plan can be audited.

## NPC closing words

> You made it! Every responsibility landed with its proper owner, and nobody's wagon went over the cliff.
>
> Clear ownership. That's all security ever really asks for.
>
> I've filed the pyramid under "shared responsibility." It seemed the most honest category. Some of the elves have gone out to share the responsibility in person: the trail past the stage runs right to it.

## Hints

These hints were recorded in the game badge. Each title opens its original record.

**[Which Layer?](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintSorting1)** · *From Ribb Bonbowford*

> Before you choose an owner, ask where the trouble lives: hardware, platform, or your own app and data. Then ask who controls that layer in the model you picked.


**[Pack for the Trail](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintSorting2)** · *From Ribb Bonbowford*

> What you buy before you leave matters. Staff, training, and tools change your odds when trouble finds you.

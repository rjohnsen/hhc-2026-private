+++
title = 'Cold Trail'
date = 2026-11-29T11:16:11+01:00
draft = false
weight = 12
description = 'An API-driven incident investigation and response exercise in the North Pole SOC.'
summary = 'Reverse engineering a simulated SOC portal, collecting structured evidence, reconstructing a multi-stage domain compromise, and automating containment.'
tags = ['HHC2026']
categories = ['Challenge']
showTableOfContents = true
showReadingTime = true
+++

{{< katex >}}

![Bow Ninecandle](/characters/cold-trail-bowninecandle.png)

## Objective

| Difficulty | Description |
| ---------- | ----------- |
| 2/5 | Bow Ninecandle in the Antechamber has a security console full of red alerts. Sort the real ones from the noise, piece together who did what, and enter your answer in your badge. The console opens after five completed challenges and a full chat with Bow. |

## NPC mission statement

> Bow Ninecandle here, and this security console has me seeing red. Literally. It's all red alerts.
>
> Every alert is a little alarm bell, and together they're a whole belfry. I'm be-ringing my wits' end.
>
> Somebody's been poking around the systems behind this console: storage, services, accounts. Somebody who didn't wipe their boots.
>
> Five completed challenges before this console opens, and hear the whole case before touching an alert. That's my safety bell. Yes, I ring it myself. Frequently.
>
> Sort the real alerts from the noise, piece the timeline together, and tell me who did what, and when. No pressure! Except all the pressure.
>
> Still in the belfry? Don't try to answer every bell at once. Find the first one that rang.
>
> Then follow whoever it was ringing about. Every alert after that is just an echo. Ding-dong. Sorry. Nervous chime.

## Solution

Cold Trail is an incident investigation exercise. Given my background in security operations and threat hunting, the familiar approach would have been to open the incident queue, inspect the alerts and work my way through the evidence. There is nothing wrong with that approach. However, I was curious about something else: could I investigate the incident using the data behind the portal rather than the portal itself?

The distinction matters. A dashboard is one representation of security data. It is not necessarily the best representation for every investigative question. Structured data allows us to sort, correlate and revisit observations without repeatedly navigating a graphical interface.

I used Vivaldi Developer Tools and ChatGPT throughout this exercise. I provided the JavaScript bundle, screenshots and exported JSON evidence to ChatGPT, which assisted with static analysis, correlation, decoding and developing the collection and response scripts. I executed the scripts in my own challenge instance and checked the results against the application. This was a human-led, AI-assisted investigation, not an autonomous agent or an exploit of the underlying infrastructure.

### Initial observations

The challenge initially presented a GateXOR launcher. Clicking **Time Travel (launch)** provisioned a dedicated instance with a two-hour lifetime.

![The Cold Trail launcher before provisioning](/images/cold-trail-1.png)

The console subsequently reported that storage had been prepared and the instance had started. It provided a separate URL for the actual SOC application. My instance URL was temporary; readers should use the URL generated for their own instance.

![GateXOR provisions the challenge instance; session parameters redacted](/images/cold-trail-2.png)

Opening the URL presented a rather familiar-looking security operations environment. The introduction suggested that information was being leaked and that the evidence was distributed across multiple alerts.

![The North Pole SOC portal](/images/cold-trail-3.png)

After entering the portal, I was presented with a dashboard clearly inspired by Microsoft Defender XDR. There were 154 discovered devices, one active incident and no pending response actions. The active incident was called `Daily triage — routine activity review`.

![Initial situational awareness](/images/cold-trail-4.png)

At this point, I had not established that any of the alerts represented malicious activity. The first task was to understand the available data and how it was exposed.

### Investigation

#### Understanding the application

I opened Developer Tools in Vivaldi using `F12`. In the Console tab I enumerated the loaded JavaScript files:

```javascript
[...document.scripts].map(s => s.src).filter(Boolean)
```

I then inspected the browser's resource timing entries:

```javascript
performance.getEntriesByType("resource").map(r => r.name)
```

The latter is particularly useful when investigating a single-page application. It provides a list of resources that the browser has already requested, including API requests. It is not a complete inventory of everything the backend supports.

I also inspected browser storage:

```javascript
console.log("LocalStorage:", {...localStorage});
console.log("SessionStorage:", {...sessionStorage});
```

![Enumerating scripts, API requests and client-side storage](/images/cold-trail-5.png)

Local storage was empty. Session storage contained only `np_welcome_seen: "1"`. There was no evidence that challenge completion was controlled by a simple client-side flag. Repeated requests to `/api/challenge/progress` instead suggested that progression was maintained on the server.

The application loaded a JavaScript bundle named `/assets/index-Vh8tPK56.js`. I retrieved it and submitted it to ChatGPT for static analysis. The file was approximately 595 kB and contained React 18.3.1, dependencies and application-specific logic. The naming convention resembled a Vite build, although this was not independently established.

The analysis revealed the following API surface. Some endpoints had been observed in the browser; others were identified in the bundle.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/config` | Application configuration |
| GET | `/api/challenge/objectives` | Current objectives and completion state |
| GET | `/api/challenge/progress` | Challenge progression |
| GET | `/api/incidents?limit=100` | Incident inventory |
| GET | `/api/incidents/{id}` | Incident details |
| GET | `/api/alerts` | Alert inventory |
| GET | `/api/alerts/{id}` | Detailed alert evidence |
| GET | `/api/devices` | Device inventory |
| GET | `/api/devices/{id}` | Device details |
| GET | `/api/devices/{id}/timeline` | Device timeline |
| GET | `/api/identities` | Identity inventory |
| GET | `/api/identities/{id}` | Identity details |
| GET | `/api/actions` | Response actions |
| POST | `/api/challenge/submit` | Answer validation |
| POST | `/api/challenge/indicator` | Indicator submission |
| POST | `/api/challenge/response-action` | Response action submission |
| POST | `/api/actions/{id}/complete` | Complete an action |

The frontend used the `correct` field returned by the server to determine whether an answer was accepted. I did not find a hardcoded answer key or demonstrate a way to bypass server-side validation. The aim therefore became to answer the actual investigative questions using the underlying evidence.

#### The first phase: analyst onboarding

I requested the objectives directly from the API:

```javascript
const objectives = await fetch("/api/challenge/objectives")
    .then(r => r.json());
console.log(JSON.stringify(objectives, null, 2));
```

My initial attempt to use the DevTools helper `copy()` failed in this console context, but the request itself had succeeded. The JSON could still be displayed or saved.

![The objectives endpoint returns seven onboarding tasks](/images/cold-trail-6.png)

The response contained seven objectives, all assigned to phase zero, and `onboardingComplete: false`. This explained why the initial incident queue contained only the routine incident. The source also contained titles for subsequent acts, including one title that did not appear in the actual objectives returned by the server. I treated the runtime API as the authoritative source for the tasks in my instance.

##### Collecting the evidence

Rather than retrieve each resource manually, I wrote a small collection script. The following is a consolidated version of the collector, scoped to the already identified endpoints in the current challenge origin. It uses GET requests only. Set `phase` to `0` before onboarding and `1` once the investigation opens.

```javascript
(async () => {
    const phase = 0;
    const evidence = {};
    async function collect(endpoint) {
        try {
            const response = await fetch(endpoint);
            console.log(response.status, endpoint);
            if (response.ok) {
                evidence[endpoint] = await response.json();
            }
        } catch (error) {
            console.error(endpoint, error.message);
        }
    }

    const endpoints = [
        "/api/config",
        "/api/challenge/objectives",
        "/api/challenge/progress",
        "/api/devices",
        "/api/alerts",
        "/api/incidents?limit=100",
        "/api/actions"
    ];
    if (phase === 1) endpoints.push("/api/identities");
    for (const endpoint of endpoints) await collect(endpoint);

    if (phase === 1) {
        for (const incident of evidence["/api/incidents?limit=100"]?.data ?? []) {
            if (incident.id != null) {
                await collect(`/api/incidents/${incident.id}`);
            }
        }
        for (const alert of evidence["/api/alerts"]?.data ?? []) {
            const id = alert.id ?? alert.alertId;
            if (id != null) await collect(`/api/alerts/${id}`);
        }
    }

    const blob = new Blob([JSON.stringify(evidence, null, 2)],
        { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `coldtrail-evidence-phase${phase}.json`;
    link.click();
    console.log("Evidence collection complete.");
})();
```

During the second collection I encountered `Identifier 'blob' has already been declared`. A previous console command had introduced that variable into the global lexical scope. Wrapping the collector in an immediately invoked function expression (IIFE) resolved the problem and made repeated execution practical. The collector above combines the two versions used during the exercise; it has not been rerun as a single consolidated script.

The first export, `coldtrail-evidence-phase0.json`, contained the device inventory, four alerts and one incident. ChatGPT analysed the export and extracted the following answers, which I submitted in the Objectives panel.

| Objective | Answer | Evidence source |
| --- | --- | --- |
| Size up the estate | `154` | Device inventory |
| Locate the domain controller | `10.10.2.10` | Device `np-dc-01` |
| Walk the device timeline | `T1021.002` | PsExec alert technique tag |
| Filter the alert queue | `Invoke-WinterPatch.ps1` | PowerShell process evidence |
| Read the alert evidence | `pminstix` | Executing account |
| Read the attack story | `104.18.32.77` | Network/IP evidence |

The PsExec question is a useful example of the difference between knowledge of ATT&CK and evidence. We initially considered T1569.002 (Service Execution), which can be relevant to PsExec. The alert in this dataset was actually tagged T1021.002 (SMB/Windows Admin Shares). The latter was the accepted answer. We did not need to retrieve the separate device timeline to answer it.

![All six evidence-based onboarding answers accepted](/images/cold-trail-7.png)

##### Separating the noise from the signal

The four alerts in incident 1 were associated with legitimate operations:

| Alert | ATT&CK tag in dataset | Context |
| --- | --- | --- |
| Suspicious PowerShell command line | T1059.001 | Scheduled, signed internal patch script executed by `pminstix` |
| Use of a known lateral-movement tool (PsExec) | T1021.002 | Authorised helpdesk activity to refresh Group Policy |
| A newly-seen signed application was executed | T1204.002 | Approved corporate VPN deployment |
| Connection to a low-reputation domain | T1071.001 | Holiday e-card opened in Edge; no download or suspicious follow-on activity reported |

A suspicious command-line argument or a low-reputation destination is an observation, not a verdict. Context determines whether that observation warrants further investigation. In an operational SOC I would corroborate the claimed authorised activity using independent sources, such as change records and software deployment logs. Here, the simulation explicitly established that the four alerts represented sanctioned activity.

I opened incident 1, selected **Manage incident**, set the status to `Resolved`, and selected `Other` under the `False positive` classification category. The portal recorded the result as `False positive`.

![Closing the benign daily-triage incident](/images/cold-trail-8.png)

This completed the onboarding phase and triggered a new high-severity incident notification.

![The investigation is unlocked](/images/cold-trail-9.png)

#### The second phase: establishing the scope

I ran the extended collector to produce `coldtrail-evidence-phase1.json`. The browser console reported successful HTTP 200 responses for the individual alerts. The export contained approximately 1.93 MB of JSON, with the following inventory.

| Dataset | Before onboarding completion | After onboarding completion |
| --- | ---: | ---: |
| Objectives | 7 | 19 |
| Incidents | 1 | 3 |
| Alerts | 4 | 20 |
| Devices | 154 | 154 |
| Identities | Not collected | 310 |
| Response actions | 0 | 4 |

These counts describe the returned lists, not an independently verified count of all records in the backend. Detailed incident and alert responses were also included in the second export. They contained nested event telemetry, meaning that the API exposed substantially more context than a simple alert list.

![Collecting the second phase of evidence through the REST API](/images/cold-trail-10.png)

The two new incidents were:

| ID | Incident | Severity | Priority score | Alerts |
| ---: | --- | --- | ---: | ---: |
| 101 | ClickFix compromise on np-wks-pz | High | 88 | 4 |
| 102 | Domain compromise and research exfiltration via np-wks-pz | High | 96 | 12 |

The first export had already contained a device tagged `First affected`: `np-wks-pz.corp.northpole.com`, with private address `10.10.20.66` and logged-on user `wopenslae`. That was an early lead, not proof of compromise. Incident 101 corroborated it. The exposed tag is an interesting example of metadata revealing investigative context before the incident itself becomes visible, but I did not establish that it constituted a vulnerability.

The new objectives covered initial access, privilege escalation, collection and response.

![The initial-access objectives](/images/cold-trail-11.png)

#### Reconstructing the attack timeline

An alert queue tends to present events according to severity or detection time. Neither necessarily reflects the order in which the attacker performed the underlying actions. I therefore used the alerts' `firstActivityDateTime` values and distinguished the original benign incident from the two malicious incidents.

A simple local Python example illustrates the approach (this is a reproducible representation of the analysis rather than a transcript of every command executed):

```python
import json

with open("coldtrail-evidence-phase1.json", encoding="utf-8") as f:
    evidence = json.load(f)

alerts = evidence["/api/alerts"]["data"]
malicious = [a for a in alerts if str(a.get("incidentId")) in {"101", "102"}]

for alert in sorted(malicious, key=lambda a: a["firstActivityDateTime"]):
    print(alert["firstActivityDateTime"],
          alert.get("sourceReportId"),
          alert["title"],
          ", ".join(alert.get("mitreTechniques", [])))
```

The reconstructed alert timeline is shown below. All timestamps are UTC and belong to the fictional December 2026 scenario, not the date on which I solved the challenge. ATT&CK IDs are the tags recorded by the simulated platform; they are not an independently exhaustive mapping of each event.

| Date / time (UTC) | Observation | ATT&CK tag | Report ID |
| --- | --- | --- | --- |
| Dec 21 18:56:32 | Obfuscated command in RunMRU | T1112, T1059.001 | s11 |
| Dec 21 18:56:33 | Suspicious PowerShell execution | T1059.001, T1027 | s12 |
| Dec 21 18:57:00 | Unsigned executable staged | T1036.005 | s15 |
| Dec 21 18:57:16 | COM hijacking | T1559.001, T1546.015 | s24 |
| Dec 21 22:00:00 | LSASS memory read | T1003.001 | s31 |
| Dec 22 01:01:00 | Account enumeration | T1087.002 | s33 |
| Dec 22 02:01:00 | SAMR user/group reconnaissance | T1087 | s35 |
| Dec 22 03:01:00 | LDAP security-principal reconnaissance | T1087 | s37 |
| Dec 22 06:01:00 | AD CS ESC1 certificate request | T1649 | s39 |
| Dec 22 07:00:00 | Pass-the-Ticket | T1550.003 | s40 |
| Dec 22 08:00:00 | DCSync | T1003.006 | s41 |
| Dec 22 09:00:00 | Suspected Golden Ticket use | T1558.001 | s42 |
| Dec 22 10:00:00 | Addition to sensitive group | T1098 | s43 |
| Dec 22 13:40:00 | Research archive created | T1560.001 | s47 |
| Dec 22 13:42:00 | ResearchSync scheduled task | T1053.005 | s47a |
| Dec 22 14:00:00 | External data exfiltration | T1041 | s48 |

The report IDs in the table have the common prefix `evt-pyramid-`. These IDs provide a pivot from the alert summary into the underlying event data. The table describes the observed activity, not every possible action between the recorded events.

#### Act 1 — How they got in

##### The way in

Incident 101 established that the first affected user had received a ClickFix lure: a fake human-verification prompt that persuaded the user to paste a command into the Windows Run dialog. The RunMRU registry artefact under the user's hive linked the activity to `NORTHPOLE\wopenslae` on `np-wks-pz`.

The interesting part is the process relationship. The suspicious PowerShell command was launched by `explorer.exe`, not by the scheduled maintenance mechanism seen during onboarding. Both incidents included PowerShell alerts, but the context was very different.

**Answer:** `wopenslae`

##### The quiet passenger

The incident summary identified the staged executable. The file evidence independently corroborated the name and location, including a `DeviceFileEvents` record (`evt-pyramid-s15`) with `ActionType: FileRenamed`, `PreviousFileName: blob`, and `FileName: WebView2Host.exe`.

| Property | Value |
| --- | --- |
| File name | `WebView2Host.exe` |
| Path | `C:\Users\Public\WebView2Host.exe` |
| Size | 412,160 bytes |
| SHA256 | `56a8ad5d12f0205c7a29954c27f04153f360370908e28f1104ecf8140eaa6dd1` |
| Signature status in subsequent process telemetry | Unsigned |

The file name resembles a legitimate WebView2 component. That resemblance is not evidence that the file belongs to Microsoft. Its location, lack of a valid signature in the subsequent telemetry, provenance and behaviour are much more useful than its name alone.

**Answer:** `WebView2Host.exe`

##### Follow the whispers

The most interesting question in the first act required recovering the C2 domain from the obfuscated command. I did not run the command or contact the destination. All the information required was already present in the telemetry.

The RunMRU evidence (`evt-pyramid-s11`) contained a PowerShell command with `-EncodedCommand`. PowerShell uses UTF-16LE for that argument, so interpreting its decoded bytes as ordinary UTF-8 would produce misleading output. The decoded content included a second Base64-encoded string, this time representing a UTF-8 value.

The relevant fragment of the inner layer was:

```text
ZnJvc3RsaW5rLWNkbi5wbGFuZXRmcm9zdC5pY3U=
```

The following local Python example decodes only the data and prints the recovered indicator; it does not evaluate the PowerShell or execute the payload:

```python
import base64

encoded_host = "ZnJvc3RsaW5rLWNkbi5wbGFuZXRmcm9zdC5pY3U="
print(base64.b64decode(encoded_host).decode("utf-8"))
```

Output:

```text
frostlink-cdn.planetfrost.icu
```

There was a small parsing detail in the exported RunMRU artefact: the argument was followed by the registry's `\1` suffix. Extracting only the Base64 alphabet avoids treating that suffix as part of the encoded PowerShell. The decoded text was consistent with a download from the recovered host followed by file staging and execution. I have deliberately not reproduced the executable download command here; the domain and file evidence are sufficient for understanding the investigation.

To corroborate the result, I examined the associated network telemetry. Report `evt-pyramid-s13` recorded a successful TCP connection from `10.10.20.66` to `45.94.31.176:443` at `2026-12-21 18:56:50 UTC`, initiated by PowerShell under `wopenslae`. This establishes a network connection in the staging sequence; that event alone does not establish a DNS resolution mapping for the domain, as its `RemoteUrl` was null.

The two answers were accepted by the portal. This was an important distinction for the remainder of the investigation: the encoded domain identified the initial infrastructure, but a different external IP appeared in the exfiltration activity.

**Answer:** `frostlink-cdn.planetfrost.icu`

#### Act 2 — Digging deeper

The initial compromise was only the beginning. Incident 102 described the subsequent compromise of Active Directory and the research environment. Following the user, device and process entities exposed a chain of related behaviour.

##### Casing the kingdom

Following the LSASS memory-access alert, the attacker enumerated domain accounts and queried user/group memberships through SAMR and LDAP. The privileged group of interest was `Domain Admins`. The reconnaissance was carried out from the compromised workstation rather than the domain controller itself.

**Answer:** `Domain Admins`

##### Marked for impersonation

The LDAP evidence included a targeted query for `adm-evergreen`. The later certificate request alert showed an AD CS ESC1 abuse scenario in which the attacker obtained a certificate with a Subject Alternative Name corresponding to that privileged identity. This was followed by a pass-the-ticket detection involving the same account.

These observations explain why entity correlation is so useful: the account appears first as a target of reconnaissance and later as an identity used during the intrusion.

**Answer:** `adm-evergreen`

##### The skeleton key

The DCSync alert recorded an Active Directory replication request from a non-domain-controller host, using the compromised privileged identity. One of the replicated accounts was `krbtgt`, the account whose key material is central to Kerberos TGT protection. The subsequent Golden Ticket detection was consistent with the impact of that compromise.

**Answer:** `krbtgt`

##### A way back in

The next alert described `svc-telemetry` being added to `Domain Admins` by `adm-evergreen`. The attacker was not merely using an existing privileged identity; the group change created an additional avenue of durable access.

**Answer:** `svc-telemetry`

#### Act 3 — What they came for

The attacker eventually reached `np-research-01`, the server hosting the pyramid research. The archive-staging alert described research documents concerning decoded glyphs, constellation analysis and a growth model being compressed into an archive named `np_research_archive.zip` under `C:\Windows\Temp`.

A scheduled task named `ResearchSync` was subsequently created. The exfiltration alert described an HTTPS upload of approximately 46 MB to `185.143.223.47` at 14:00 UTC. The scheduled task introduced the possibility of recurring exfiltration, which made containment particularly important.

**Answer:** `np-research-01`

#### Act 4 — Shutting it down

At this point the task changed from investigation to response. The portal required four actions: block an external address, isolate the initial workstation, isolate the research server and disable the persistence account.

![The four mandatory containment objectives](/images/cold-trail-12.png)

Rather than manually approve each action, I examined the frontend's response workflow. The JavaScript bundle contained a function which issued `POST /api/actions/{id}/complete`, followed by a `challenge:refresh` event. The list of available actions could be retrieved through the same API used by the Action Center:

```javascript
(async () => {
    const response = await fetch("/api/actions");
    const actions = await response.json();
    console.table(actions.data);
})();
```

Four actions had already been created by the simulated automated investigation:

| Action type | Asset | Status |
| --- | --- | --- |
| Isolate Device | `np-wks-pz.corp.northpole.com` | Pending |
| Quarantine File | `WebView2Host.exe` | Pending |
| Isolate Device | `np-research-01.corp.northpole.com` | Pending |
| Disable User | `svc-telemetry` | Pending |

The quarantine action was relevant, but it was not one of the four required objectives. I kept the automation restricted to the explicit challenge targets and did not approve unrelated actions.

##### Automating the containment workflow

The script below reproduces the targeted approval workflow in the disposable NP-SOC simulation. It selects only the expected pending actions by matching both the action type and the target. This is preferable to blindly approving everything in the queue.

```javascript
(async () => {
    const targets = [
        ["Isolate Device", "np-wks-pz.corp.northpole.com"],
        ["Isolate Device", "np-research-01.corp.northpole.com"],
        ["Disable User", "svc-telemetry"]
    ];
    const { data: actions } = await fetch("/api/actions")
        .then(r => r.json());
    for (const [type, asset] of targets) {
        const action = actions.find(a =>
            a.actionType === type && a.asset === asset &&
            a.status === "Pending");
        if (!action) {
            console.warn("No pending action:", type, asset);
            continue;
        }
        const response = await fetch(
            `/api/actions/${action.id}/complete`,
            { method: "POST" }
        );
        console.log(response.status, type, asset, await response.text());
    }
    window.dispatchEvent(new Event("challenge:refresh"));
})();
```

This resembles a small SOAR playbook: select specific actions, execute them, and then verify their outcome. It is not a production-ready SOAR integration, and I would never equate approval of an action with proof that an endpoint has actually been isolated in a real environment.

##### Cutting the connection

The indicator submission routine in the bundle called an internal function with three fields: `type`, `value` and `action`. The internal function was not exposed in the global browser console, so invoking it directly resulted in a `ReferenceError`. Instead, I used its underlying REST endpoint.

My initial assumption was that the objective expected the IP associated with the first-stage C2 activity, `45.94.31.176`. The server responded with HTTP 200 and `{"ok":true,"onboardingComplete":true}`, but the objective remained incomplete.

![A successful HTTP response does not establish objective completion](/images/cold-trail-13.png)

This was a useful analytical correction. The objective concerned the ongoing external channel, and the exfiltration evidence identified `185.143.223.47`. I repeated the indicator submission with that address instead, and queried the objective afterwards to validate the result.

```javascript
(async () => {
    const response = await fetch("/api/challenge/indicator", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            type: "ip",
            value: "185.143.223.47",
            action: "Block"
        })
    });
    console.log("HTTP Status:", response.status);
    console.log("Response:", await response.text());
    const { data } = await fetch("/api/challenge/objectives")
        .then(r => r.json());
    console.table(data.filter(o => o.id === 16));
    window.dispatchEvent(new Event("challenge:refresh"));
})();
```

This time the server's objective record explicitly returned `completed: true` for objective 16.

![The exfiltration indicator is accepted and objective 16 is completed](/images/cold-trail-14.png)

A transport-level success, an application acknowledgement and the intended security outcome are three different things. The first attempt had demonstrated the first two, but not the third. In a real SOC I would additionally verify the enforcement state and check for further network activity before declaring the channel contained.

### Final result

The portal displayed **Incident resolved — You did it!**, confirming that the investigation and required containment workflow had been completed. Its final case narrative attributed the intrusion to Jack Frost, whose objective was to spy on the elves and steal their pyramid research. That attribution came from the challenge's conclusion, not from an independent attribution technique.

![The final case report confirms the investigation and containment](/images/cold-trail-15.png)

The final report also confirmed the following response outcomes within the simulation:

| Objective | Target |
| --- | --- |
| Cut the connection | `185.143.223.47` |
| Contain the first device | `np-wks-pz` |
| Stop the leak | `np-research-01` |
| Lock them out | `svc-telemetry` |

There were 19 objectives in the active challenge instance, with 2,000 available points according to their metadata. The resolution screen confirmed completion of the case; the final points total was not separately captured.

The submission answer provided by the portal was the recovered C2 domain:

```text
frostlink-cdn.planetfrost.icu
```

This is the value to enter in the Holiday Hack badge. The screenshots document completion of the SOC portal; they do not independently document the subsequent badge submission.

## Customer assessment

**Finding and impact.** The structured exports, portal state and final case report supported a coherent incident timeline and the four required containment outcomes. The simulated case attribution came from the challenge narrative; it was not independently established from external intelligence.

**Recommendation.** Preserve raw telemetry and case-action identifiers, require a reason and reviewer for disruptive response actions, and validate containment against the target system rather than a script's return value. This exercise also shows a useful AI boundary: model-generated correlations are leads until checked against original events. The final portal state confirms the exercise outcome, while the article's evidence notes describe the limits of the retained exports.

## NPC closing words

> A complete timeline! What a relief. That's a word this dashboard has never heard.
> 
> The scary part is the scale. Thousands of devices, all checking in, all reporting to this system. That's not a pyramid's worth of computers. That's an army's.
> 
> Whoever built this also logged everything. Logging your own mischief is very considerate. Very con-side-rate.
> 
> The alerts are still red, but now they're useful red. Is that progress? I'll take it.

## Hints

These hints were recorded in the game badge. Each title opens its original record.

**[Follow the First Bell](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintMicrosoft1)** · *From Bow Ninecandle*

> Don't chase every red alert. Group the alerts into the incident they belong to, and sort them by time. The earliest one usually names the account or device everything else is about.


**[Ask the Logs Directly](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintMicrosoft2)** · *From Bow Ninecandle*

> When the dashboard summary runs out, query the raw events. Filter on the account or device you found and line them up by timestamp. The gaps in the story tell you where to look next.

## Extras

### Indicators and investigation pivots

| Type | Value | Context |
| --- | --- | --- |
| Account | `wopenslae` | Initial foothold |
| Device | `np-wks-pz` | First affected workstation |
| File | `WebView2Host.exe` | Unsigned staged agent |
| File | `WebView2Loader.dll` | COM persistence artefact |
| Domain | `frostlink-cdn.planetfrost.icu` | Decoded initial C2 indicator |
| IP | `45.94.31.176` | Observed initial-stage network connection |
| Account | `adm-evergreen` | Privileged identity targeted and abused |
| Account | `krbtgt` | Replicated account secret |
| Account | `svc-telemetry` | Privileged persistence account |
| Server | `np-research-01` | Target of collection and exfiltration |
| Archive | `np_research_archive.zip` | Staged research documents |
| Scheduled task | `ResearchSync` | Recurring exfiltration mechanism |
| IP | `185.143.223.47` | Confirmed exfiltration destination and required block indicator |

These are artefacts of a simulated case. They should not be imported into a production blocklist merely because they appear here.

### From investigation to detection engineering

The exercise illustrates why individual indicators should not be confused with detection logic. A file name, account name or external address may be valuable in a particular case, but an attacker can change any of them. Behavioural relationships are generally more useful for designing durable detections.

| Observed behaviour | Detection engineering opportunity | Useful telemetry |
| --- | --- | --- |
| ClickFix command executed from Explorer | Correlate unusual RunMRU writes with encoded child PowerShell execution | DeviceRegistryEvents, DeviceProcessEvents |
| Unsigned payload in a user-writable directory | Correlate file creation/rename, signature status and subsequent execution | DeviceFileEvents, DeviceProcessEvents |
| COM hijacking | Detect unexpected InprocServer32 changes pointing to user-writable paths | DeviceRegistryEvents, DeviceFileEvents |
| Domain reconnaissance | Correlate unusual directory enumeration from a workstation with subsequent privileged identity activity | Identity and directory-service telemetry |
| ESC1, DCSync and anomalous Kerberos activity | Correlate certificate issuance, directory replication by unusual principals and anomalous ticket use | CA audit logs, domain controller and identity telemetry |
| Archive staging followed by scheduled uploads | Correlate archive creation, task registration and external network activity on sensitive servers | File, process, task and network telemetry |

The above are detection hypotheses inspired by the simulation, not tested production detection rules. Before deploying them I would establish expected administrative behaviour, verify telemetry availability, and test against representative benign and malicious activity.

### Containment is not eradication

The game declared the case resolved after the four required actions. In a real Active Directory compromise, I would not consider those actions sufficient to restore trust in the domain. The DCSync and Golden Ticket observations would require a coordinated identity recovery plan, including appropriate credential and Kerberos key rotation, review of certificate issuance and template configuration, removal of persistence, investigation of affected hosts, and verification that the attacker no longer has access. The precise recovery sequence would depend on the environment and the incident response authority.

### What I took away from this challenge

The most useful part of Cold Trail was not the ability to retrieve answers through an API. It was the ability to collect the evidence once and ask different questions of the same dataset. That is particularly valuable when alerts span multiple products, identities and hosts.

The exercise also demonstrated the value of keeping an analyst in the loop when using AI. ChatGPT helped me read a large JavaScript bundle and correlate structured telemetry, but our initial assumptions about the PsExec technique and the block indicator were not both correct. The underlying evidence and the application's validation were what allowed me to correct them.

Automation is useful when it makes an investigation more repeatable, not when it makes the analyst less accountable for the result.

### Evidence and further reading

The primary sources for this writeup were the challenge's frontend bundle `index-Vh8tPK56.js`, the two JSON evidence exports (`coldtrail-evidence-phase0.json` and `coldtrail-evidence-phase1.json`), the response-action API output, and the screenshots taken during the investigation. The consolidated collector and the local timeline example are presented for reproducibility; they are not a claim that the entire exercise was solved by a single script. The original exports and temporary instance credentials are not included in this publication package.

- [MITRE ATT&CK](https://attack.mitre.org/)
- [PowerShell executable documentation](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_powershell_exe)
- [Microsoft Defender advanced hunting schema](https://learn.microsoft.com/en-us/defender-xdr/advanced-hunting-schema-tables)
- [Huntbook by Predefender](https://huntbook.predefender.com/)

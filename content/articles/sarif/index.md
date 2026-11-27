+++
title = 'Sarif'
date = 2026-11-27T13:55:04+01:00
draft = true
description = ''
summary = ''
tags = ['HHC2026']
categories = ['Challenge']
showTableOfContents = true
showReadingTime = true
+++

{{< katex >}}

![Wunorse Openslae](/characters/sarif-wunorseopenslae.png)

## Objective

| Difficulty | Description |
| ---------- | ----------- |
| 1/5 | Help Wunorse Openslae on the Castle Approach clean up the gift registry's security scan: every finding properly fixed, not just hidden. |

## NPC mission statement

> Stuck? Good. That's where the learning happens. Slow down and go back to the evidence.
> 
> The report already tells you where the trouble is. Trust it.

## Solution

Describe the initial observations, investigation, commands, evidence, and solution in chronological order.

### Initial observations

The overview tab contains an introduction on how to solve this objective

![Overview tab](/images/sarif-1.png)

The "SARIF REPORT" contains the SARIF REPORT itself, which lists vulnerabilites for the code: 

![SARIF REPORT](/images/sarif-2.png)

The code itself lives in tab "Source Code", this is also the code editor where we have to propose the fixes: 

![Source Code](/images/sarif-3.png)

### Investigation

#### CCC-001 - HardcodedCredentials

Original code: 

```python
# registry.py – North Pole Gift Registry System
# ElfScript Runtime v2.4  |  Property of S. Claus Enterprises
# Last security review: pending (ClausCode AI ran out of tokens)

import sqlite3
import os
import hashlib
import base64

# ── Configuration ───────────────────────────────────────────────────────────
SECRET_KEY = "santaIsReal2024!"
DATABASE   = "gift_registry.db"

```

Code Fix: 

```
# registry.py – North Pole Gift Registry System
# ElfScript Runtime v2.4  |  Property of S. Claus Enterprises
# Last security review: pending (ClausCode AI ran out of tokens)

import sqlite3
import os
import hashlib
import base64

# ── Configuration ───────────────────────────────────────────────────────────
SECRET_KEY = os.environ.get('SECRET_KEY')
DATABASE   = "gift_registry.db"
```

Clicking on "Propose Changes" confirms correct fix: 

![CCC-001 - Code fix](/images/sarif-4.png)

#### CCC-002 - SQLInjection

Original code:

```python
def find_gifts_for(recipient):
    """Return all gifts registered for a given recipient."""
    conn   = sqlite3.connect(DATABASE)
    cursor = conn.cursor()
    results = cursor.execute(
        f"SELECT gift_name, sender FROM gifts WHERE recipient = '{recipient}'"
    ).fetchall()
    conn.close()
    return results
```

Code Fix:

```python
def find_gifts_for(recipient):
    """Return all gifts registered for a given recipient."""
    conn   = sqlite3.connect(DATABASE)
    cursor = conn.cursor()
    results = cursor.execute("SELECT gift_name, sender FROM gifts WHERE recipient = ?", (recipient,))
    conn.close()
    return results
```

Clicking on "Propose Changes" confirms correct fix: 

![CCC-02 - Code fix](/images/sarif-5.png)

#### CCC-003 - OSCommandInjection

Original code:

```python
def log_delivery(location):
    """Append a delivery location to the sleigh flight log."""
    os.system("echo Delivered to: " + location + " >> /var/log/sleigh.log")
```

Code Fix: 

```python
def log_delivery(location):
    """Append a delivery location to the sleigh flight log."""
    with open("/var/log/sleigh.log", "a") as f:
        f.write(f"Delivered to: {location}\n")
```

Clicking on "Propose Changes" confirms correct fix: 

![CCC-03 - Code Fix](/images/sarif-6.png)

### Final result

<!-- Explain the answer and how it was verified -->

## NPC closing words

> Three for three! Clean registry, green scan, full marks.
> 
> That's how a fix should look: the real problem gone, not just the warning. Top of my scoreboard.
> 
> ClausCode sent a thank-you note. I'm using your patch as an example in my next class.

<!-- Optional: ## Hints -->
<!-- Optional: ## Extras -->


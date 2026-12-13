+++
title = 'SARIF'
date = 2026-11-27T13:55:04+01:00
draft = false
weight = 10
description = 'Investigating and remediating security findings in the North Pole Gift Registry using a SARIF report.'
summary = 'A practical exercise in secure code review and vulnerability remediation, covering hardcoded credentials, SQL injection and OS command injection.'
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

Unlike many of the other challenges in the Holiday Hack Challenge, this objective is not about exploiting a vulnerability. It is about understanding why a vulnerability exists and how to properly remediate it.

We have been provided with the source code of the North Pole Gift Registry and a security scan report identifying vulnerabilities in the application. Our task is to investigate each finding, understand the underlying security issue and modify the source code accordingly.

### Initial observations

The *Overview* tab provides an introduction to the objective and explains how to interact with the application.

![Overview tab](/images/sarif-1.png)

The next tab, *SARIF Report*, contains the results of the security scan.

SARIF (Static Analysis Results Interchange Format) is a standardized, JSON-based format for representing the results of static analysis tools. It provides a common way of describing findings, including rule identifiers, affected source files, code locations and diagnostic information.

Rather than manually reviewing the entire application in search of vulnerabilities, we can use the report as a starting point for our investigation.

![SARIF Report](/images/sarif-2.png)

The report identifies three security findings:

| Rule ID | Finding | CWE |
| ------- | ------- | --- |
| CCC-001 | Hardcoded Credentials | CWE-798 |
| CCC-002 | SQL Injection | CWE-89 |
| CCC-003 | OS Command Injection | CWE-78 |

The *Source Code* tab contains the Python implementation of the gift registry. This tab also serves as the code editor, allowing us to modify the source code and submit our proposed changes for verification.

![Source Code](/images/sarif-3.png)

With the findings identified and the affected source code available, we can start investigating each vulnerability individually.

### Investigation

#### CCC-001 - HardcodedCredentials

The first finding relates to the configuration of the application, more specifically how the application obtains its secret key.

The original source code contains the following:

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

The problem here is that the secret key is embedded directly in the source code.

Anyone with access to the source code would also have access to the secret. This includes developers, users with access to the source code repository and potentially anyone obtaining a copy of the application or its deployment artifacts.

Looking further into the source code, we can see that `SECRET_KEY` is used by the `get_secret_list()` function when calculating the message authentication value of the secret gift manifest.

Disclosure of the key would therefore allow someone to generate authentication values for modified manifests.

The vulnerability is classified as [CWE-798: Use of Hard-coded Credentials](https://cwe.mitre.org/data/definitions/798.html).

**Remediation**

Rather than defining the secret within the source code, we can retrieve it from an environment variable at runtime.

```python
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

This separates the secret from the application code and allows it to be supplied by the runtime environment.

In a production environment, I would also ensure that the application fails explicitly if the required environment variable is missing. Furthermore, the previously exposed secret should be considered compromised and rotated. Removing a secret from the current version of the source code does not remove it from the repository's history.

Clicking on *Propose Changes* confirms that the proposed remediation has been accepted.

![CCC-001 - Code fix](/images/sarif-4.png)

#### CCC-002 - SQLInjection

The second finding takes us to the `find_gifts_for()` function, which is responsible for retrieving gifts registered for a particular recipient.

The original implementation looks like this:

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

The interesting part is how the SQL statement is constructed.

The `recipient` argument is inserted directly into the SQL statement using a Python formatted string. Consequently, user-controlled input becomes part of the SQL syntax interpreted by the database engine.

For instance, consider the following value supplied as the recipient:

```sql
' OR 1=1 --
```

The resulting SQL statement would become:

```sql
SELECT gift_name, sender FROM gifts WHERE recipient = '' OR 1=1 --'
```

Since `1=1` always evaluates to true, the query would return all gift records rather than just those belonging to the requested recipient.

The underlying problem is not necessarily the absence of input validation. It is the absence of separation between the SQL instruction and the data supplied to it.

The vulnerability is classified as [CWE-89: Improper Neutralization of Special Elements used in an SQL Command](https://cwe.mitre.org/data/definitions/89.html).

**Remediation**

Python's `sqlite3` module supports parameterised queries. Instead of constructing the SQL statement dynamically, we can use a placeholder and supply the recipient as a separate parameter.

```python
def find_gifts_for(recipient):
    """Return all gifts registered for a given recipient."""
    conn   = sqlite3.connect(DATABASE)
    cursor = conn.cursor()
    results = cursor.execute(
        "SELECT gift_name, sender FROM gifts WHERE recipient = ?",
        (recipient,)
    )
    conn.close()
    return results
```

The question mark acts as a parameter placeholder. The database driver binds the supplied value to the statement, preventing it from being interpreted as part of the SQL syntax.

Even if the recipient contains characters commonly associated with SQL injection, those characters are now treated as data rather than instructions.

Clicking on *Propose Changes* confirms that the proposed remediation has been accepted.

![CCC-002 - Code fix](/images/sarif-5.png)

**A note on functional correctness**

Although the challenge accepted the proposed change, there is an additional observation worth documenting.

The original implementation used `.fetchall()` to retrieve the records before closing the database connection. The submitted remediation omitted this method, meaning that the function now returns a cursor associated with a closed connection rather than the actual query results.

A more complete implementation would therefore look like this:

```python
def find_gifts_for(recipient):
    """Return all gifts registered for a given recipient."""
    conn = sqlite3.connect(DATABASE)
    cursor = conn.cursor()
    results = cursor.execute(
        "SELECT gift_name, sender FROM gifts WHERE recipient = ?",
        (recipient,)
    ).fetchall()
    conn.close()
    return results
```

This retains the security improvement while preserving the original functionality.

This is an interesting distinction. A security finding can be successfully remediated while introducing a functional regression in the process. A clean security scan should therefore never be considered a substitute for functional testing.

#### CCC-003 - OSCommandInjection

The third and final finding takes us to the `log_delivery()` function.

This function is responsible for appending delivery locations to the sleigh's flight log.

```python
def log_delivery(location):
    """Append a delivery location to the sleigh flight log."""
    os.system("echo Delivered to: " + location + " >> /var/log/sleigh.log")
```

We encounter a problem conceptually similar to the one identified in the previous finding.

The `location` argument is concatenated directly into a command string, which is subsequently passed to `os.system()` for execution by the operating system's shell.

The function does not distinguish between the data we intend to write to the log file and instructions interpreted by the shell.

Consider the following delivery location:

```text
Lapland; whoami; #
```

The resulting command would be:

```bash
echo Delivered to: Lapland; whoami; # >> /var/log/sleigh.log
```

The semicolon is interpreted by the shell as a command separator, while the hash character causes the remainder of the command to be treated as a comment.

Instead of simply recording a delivery location, the application would execute an additional operating system command.

The consequences of this vulnerability depend on the privileges under which the application is running. An attacker could potentially execute arbitrary commands with those same privileges.

The vulnerability is classified as [CWE-78: Improper Neutralization of Special Elements used in an OS Command](https://cwe.mitre.org/data/definitions/78.html).

**Remediation**

When investigating vulnerabilities such as this one, I find it useful to consider whether the vulnerable functionality is actually necessary.

What is the application trying to accomplish?

It is appending a line of text to a file. There is no requirement to invoke an operating system command, launch a subprocess or interact with a shell.

Python already provides the functionality required to accomplish this.

```python
def log_delivery(location):
    """Append a delivery location to the sleigh flight log."""
    with open("/var/log/sleigh.log", "a") as f:
        f.write(f"Delivered to: {location}\n")
```

The file is opened in append mode, preserving its existing contents. The supplied location is written directly to the file, and the context manager ensures that the file is closed when the operation completes.

By removing the shell from the execution path, we eliminate the mechanism that made command injection possible in the first place.

This is preferable to attempting to identify and escape every character that could have a special meaning to the shell.

It is worth noting that the remediation does not necessarily prevent log injection through embedded newline characters. That would require additional consideration of how log entries are structured and how untrusted values are represented. It is, however, a separate security concern from the command injection vulnerability identified in the SARIF report.

Clicking on *Propose Changes* confirms that the third and final remediation has been accepted.

![CCC-003 - Code fix](/images/sarif-6.png)

### Final result

All three findings identified in the SARIF report have now been remediated and the proposed changes accepted by the challenge.

| Rule ID | Remediation | Status |
| ------- | ----------- | ------ |
| CCC-001 | Retrieved the secret key from an environment variable | Passed |
| CCC-002 | Replaced dynamic SQL construction with a parameterised query | Passed |
| CCC-003 | Replaced shell execution with native Python file I/O | Passed |

Returning to Wunorse Openslae confirms that the objective has been completed successfully.

What I particularly like about this challenge is that the vulnerabilities are relatively straightforward, yet they illustrate some fundamental principles of secure software development.

Two of the three findings share the same underlying problem: the application allows untrusted data to become executable instructions. In one instance, those instructions are interpreted by a database engine. In the other, they are interpreted by an operating system shell.

In both cases, the solution is to establish a clear separation between instructions and data.

There is also a lesson here regarding the use of automated security tools. The SARIF report was instrumental in identifying and locating the vulnerabilities, and the challenge's verification mechanism confirmed that the security issues had been addressed. However, as we observed with `find_gifts_for()`, passing the security checks does not necessarily mean that the application still behaves as intended.

Security findings are starting points for investigation, not substitutes for understanding the code.

## Customer assessment

**Finding and impact.** The SARIF report identified three concrete defects: a hardcoded secret, SQL built from input and a shell command built from input. The challenge accepted all three remediations. The article also found a functional regression during review, which shows why a clean security scan alone is insufficient evidence of a safe release.

**Recommendation.** Source secrets from a managed environment, parameterise SQL and replace shell execution with native file operations. Review each fix with both security and behaviour tests: adversarial input should no longer alter the query or command, while legitimate registry operations must still return the expected records. Preserve the SARIF rule IDs and test outcomes as a traceable repair record.

## NPC closing words

> Three for three! Clean registry, green scan, full marks.
>
> That's how a fix should look: the real problem gone, not just the warning. Top of my scoreboard.
>
> ClausCode sent a thank-you note. I'm using your patch as an example in my next class.

## Hints

These hints were recorded in the game badge. Each title opens its original record.

**[Read the Label](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintSarif1)** · *From Wunorse Openslae*

> A SARIF finding doesn't just name a problem. It points at a file, a line, and a rule. Start where it points.


**[Fix, Don't Hide](https://2026.holidayhackchallenge.com/badge?section=hint&id=hintSarif2)** · *From Wunorse Openslae*

> Deleting the flagged line or wrapping it in a try block isn't a fix. Ask what safe version of that operation the language already offers.

# Whetstone — Match evidence

**Result:** Won
**Correct:** 12/12
**Score:** 60 — top bot: 27

| # | Scenario | Command | Correct answer | Submitted | Result | Reaction (ms) | Source |
|---|---|---|---|---|---|---|---|
| 1 | Locate empty directories that could be cleaned up | find . -type d [blank] | -empty | -empty | Correct | 206 | knowledge database |
| 2 | Find only directories named 'src' in the project | find . -name 'src' -type [blank] | d | d | Correct | 193 | knowledge database |
| 3 | Output found filenames separated by null characters for xargs -0 | find . -name '*.tmp' [blank] | -print0 | -print0 | Correct | 240 | knowledge database |
| 4 | Show found files in ls -dils format with inode and blocks | find /tmp -type f [blank] | -ls | -ls | Correct | 188 | knowledge database |
| 5 | Display the filename on stdout after each match (default behavior) | find . -name '*.txt' [blank] | -print | -print | Correct | 164 | knowledge database |
| 6 | Find all README files regardless of case (readme, README, Readme) | find . [blank] 'readme*' | -iname | -iname | Correct | 159 | knowledge database |
| 7 | Find all zero-length files in the directory | find . -type f [blank] | -empty | -empty | Correct | 169 | knowledge database |
| 8 | Search for files named exactly 'config.json' in /etc | find /etc [blank] 'config.json' | -name | -name | Correct | 198 | knowledge database |
| 9 | Delete all empty files from the temp directory | find /tmp -type f [blank] -delete | -empty | -empty | Correct | 153 | knowledge database |
| 10 | List all symbolic links in /usr/bin | find /usr/bin -type [blank] | l | l | Correct | 183 | knowledge database |
| 11 | Locate all Python source files in the current directory tree | find . [blank] '*.py' | -name | -name | Correct | 203 | knowledge database |
| 12 | Find all regular files (not directories or links) under /var/log | find /var/log -type [blank] | f | f | Correct | 209 | knowledge database |

## Question evidence

### Question 1

Locate empty directories that could be cleaned up

```text
find . -type d [blank]
```

Options: `-empty`, `-size +0`, `-hollow`, `-vacant`, `-none`

Correct answer: `-empty`

The -empty test with -type d finds directories containing no files.


![Question 1 — reveal](/images/cli-whetstone-question-01-reveal.png)

### Question 2

Find only directories named 'src' in the project

```text
find . -name 'src' -type [blank]
```

Options: `p`, `l`, `d`, `s`, `f`

Correct answer: `d`

The -type d test matches directories. Other types: f=file, l=symlink, p=pipe.

![Question 2 — prompt](/images/cli-whetstone-question-02-prompt.png)

![Question 2 — reveal](/images/cli-whetstone-question-02-reveal.png)

### Question 3

Output found filenames separated by null characters for xargs -0

```text
find . -name '*.tmp' [blank]
```

Options: `-ls`, `-print0`, `-fprint`, `-printf`, `-print`

Correct answer: `-print0`

The -print0 action outputs filenames terminated by null, safe for special characters.


![Question 3 — reveal](/images/cli-whetstone-question-03-reveal.png)

### Question 4

Show found files in ls -dils format with inode and blocks

```text
find /tmp -type f [blank]
```

Options: `-list`, `-print`, `-fls`, `-ls`, `-printf`

Correct answer: `-ls`

The -ls action displays each file in long format similar to ls -dils.


![Question 4 — reveal](/images/cli-whetstone-question-04-reveal.png)

### Question 5

Display the filename on stdout after each match (default behavior)

```text
find . -name '*.txt' [blank]
```

Options: `-print`, `-display`, `-show`, `-output`, `-echo`

Correct answer: `-print`

The -print action outputs the full pathname. This is default if no action specified.


![Question 5 — reveal](/images/cli-whetstone-question-05-reveal.png)

### Question 6

Find all README files regardless of case (readme, README, Readme)

```text
find . [blank] 'readme*'
```

Options: `-name`, `-lname`, `-iname`, `-path`, `-ipath`

Correct answer: `-iname`

The -iname flag performs case-insensitive pattern matching on filenames.


![Question 6 — reveal](/images/cli-whetstone-question-06-reveal.png)

### Question 7

Find all zero-length files in the directory

```text
find . -type f [blank]
```

Options: `-empty`, `-null`, `-blank`, `-zero`, `-size +0`

Correct answer: `-empty`

The -empty test matches regular files with zero size or empty directories.


![Question 7 — reveal](/images/cli-whetstone-question-07-reveal.png)

### Question 8

Search for files named exactly 'config.json' in /etc

```text
find /etc [blank] 'config.json'
```

Options: `-samefile`, `-name`, `-path`, `-wholename`, `-iname`

Correct answer: `-name`

Use -name with the exact filename pattern to match files by their base name.


![Question 8 — reveal](/images/cli-whetstone-question-08-reveal.png)

### Question 9

Delete all empty files from the temp directory

```text
find /tmp -type f [blank] -delete
```

Options: `-empty`, `-zero`, `-null`, `-size +0c`, `-blank`

Correct answer: `-empty`

Combine -empty with -delete to remove zero-length files.


![Question 9 — reveal](/images/cli-whetstone-question-09-reveal.png)

### Question 10

List all symbolic links in /usr/bin

```text
find /usr/bin -type [blank]
```

Options: `b`, `s`, `f`, `l`, `d`

Correct answer: `l`

The -type l test matches symbolic links.


![Question 10 — reveal](/images/cli-whetstone-question-10-reveal.png)

### Question 11

Locate all Python source files in the current directory tree

```text
find . [blank] '*.py'
```

Options: `-lname`, `-samefile`, `-regex`, `-name`, `-type`

Correct answer: `-name`

The -name test matches the file's base name against a shell glob pattern.


![Question 11 — reveal](/images/cli-whetstone-question-11-reveal.png)

### Question 12

Find all regular files (not directories or links) under /var/log

```text
find /var/log -type [blank]
```

Options: `f`, `c`, `d`, `b`, `l`

Correct answer: `f`

The -type f test matches regular files only.


![Question 12 — reveal](/images/cli-whetstone-question-12-reveal.png)

## Final result

![Final result](/images/cli-whetstone-final-result.png)

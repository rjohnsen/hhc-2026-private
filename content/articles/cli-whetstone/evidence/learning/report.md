# Whetstone — Match evidence

**Result:** Lost
**Correct:** 0/12
**Score:** 0 — top bot: 28

| # | Scenario | Command | Correct answer | Submitted | Result | Reaction (ms) | Source |
|---|---|---|---|---|---|---|---|
| 1 | Search for files named exactly 'config.json' in /etc | find /etc [blank] 'config.json' | -name | — | — | — | unanswered |
| 2 | Show found files in ls -dils format with inode and blocks | find /tmp -type f [blank] | -ls | — | — | — | unanswered |
| 3 | Find all regular files (not directories or links) under /var/log | find /var/log -type [blank] | f | — | — | — | unanswered |
| 4 | Find all README files regardless of case (readme, README, Readme) | find . [blank] 'readme*' | -iname | — | — | — | unanswered |
| 5 | Delete all empty files from the temp directory | find /tmp -type f [blank] -delete | -empty | — | — | — | unanswered |
| 6 | Find all zero-length files in the directory | find . -type f [blank] | -empty | — | — | — | unanswered |
| 7 | Display the filename on stdout after each match (default behavior) | find . -name '*.txt' [blank] | -print | — | — | — | unanswered |
| 8 | Locate all Python source files in the current directory tree | find . [blank] '*.py' | -name | — | — | — | unanswered |
| 9 | Output found filenames separated by null characters for xargs -0 | find . -name '*.tmp' [blank] | -print0 | — | — | — | unanswered |
| 10 | Find only directories named 'src' in the project | find . -name 'src' -type [blank] | d | — | — | — | unanswered |
| 11 | Locate empty directories that could be cleaned up | find . -type d [blank] | -empty | — | — | — | unanswered |
| 12 | List all symbolic links in /usr/bin | find /usr/bin -type [blank] | l | — | — | — | unanswered |

## Question evidence

### Question 1

Search for files named exactly 'config.json' in /etc

```text
find /etc [blank] 'config.json'
```

Options: `-name`, `-iname`, `-wholename`, `-samefile`, `-path`

Correct answer: `-name`

Use -name with the exact filename pattern to match files by their base name.



### Question 2

Show found files in ls -dils format with inode and blocks

```text
find /tmp -type f [blank]
```

Options: `-ls`, `-fls`, `-printf`, `-print`, `-list`

Correct answer: `-ls`

The -ls action displays each file in long format similar to ls -dils.



### Question 3

Find all regular files (not directories or links) under /var/log

```text
find /var/log -type [blank]
```

Options: `l`, `d`, `b`, `c`, `f`

Correct answer: `f`

The -type f test matches regular files only.



### Question 4

Find all README files regardless of case (readme, README, Readme)

```text
find . [blank] 'readme*'
```

Options: `-path`, `-lname`, `-ipath`, `-name`, `-iname`

Correct answer: `-iname`

The -iname flag performs case-insensitive pattern matching on filenames.



### Question 5

Delete all empty files from the temp directory

```text
find /tmp -type f [blank] -delete
```

Options: `-empty`, `-null`, `-zero`, `-size +0c`, `-blank`

Correct answer: `-empty`

Combine -empty with -delete to remove zero-length files.



### Question 6

Find all zero-length files in the directory

```text
find . -type f [blank]
```

Options: `-blank`, `-null`, `-size +0`, `-zero`, `-empty`

Correct answer: `-empty`

The -empty test matches regular files with zero size or empty directories.



### Question 7

Display the filename on stdout after each match (default behavior)

```text
find . -name '*.txt' [blank]
```

Options: `-display`, `-print`, `-show`, `-output`, `-echo`

Correct answer: `-print`

The -print action outputs the full pathname. This is default if no action specified.



### Question 8

Locate all Python source files in the current directory tree

```text
find . [blank] '*.py'
```

Options: `-regex`, `-samefile`, `-name`, `-lname`, `-type`

Correct answer: `-name`

The -name test matches the file's base name against a shell glob pattern.



### Question 9

Output found filenames separated by null characters for xargs -0

```text
find . -name '*.tmp' [blank]
```

Options: `-fprint`, `-ls`, `-print0`, `-print`, `-printf`

Correct answer: `-print0`

The -print0 action outputs filenames terminated by null, safe for special characters.



### Question 10

Find only directories named 'src' in the project

```text
find . -name 'src' -type [blank]
```

Options: `l`, `f`, `p`, `s`, `d`

Correct answer: `d`

The -type d test matches directories. Other types: f=file, l=symlink, p=pipe.



### Question 11

Locate empty directories that could be cleaned up

```text
find . -type d [blank]
```

Options: `-size +0`, `-hollow`, `-vacant`, `-empty`, `-none`

Correct answer: `-empty`

The -empty test with -type d finds directories containing no files.



### Question 12

List all symbolic links in /usr/bin

```text
find /usr/bin -type [blank]
```

Options: `d`, `f`, `l`, `s`, `b`

Correct answer: `l`

The -type l test matches symbolic links.



## Final result


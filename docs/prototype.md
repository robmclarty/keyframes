# Spec: the keyframes prototype

This is the living reference for the format and CLI. [Scoped plans](scoped-plans.md)
describes the design and acceptance criteria for projects with more than one plan.
The earlier design documents in [the archive](archive/README.md) are historical.

## Frame

- **What keyframes is.** People write the project's intent in a short `keyframes.md`.
  A part can have its own plan beside its code. Other people build on that intent
  and refine it. Agents read it and are guided by it. A small CLI checks whatever
  can be checked deterministically.
- **The problem.** Every project carries intent that never gets written down in one place. It
  lives in people's heads, chat threads, PR comments and stale READMEs. New people piece it
  together slowly, and agents see none of it unless someone pastes it into a prompt.
- **The bet.** A short, shared, lightly structured file closes that gap if three things are true:
  it's easy to write, other people can pick it up and improve it, and agents behave differently
  when it's there. Deterministic checks make the file trustworthy. They don't make it useful, so
  they come fourth.

**Goals, in order.** When two conflict, the earlier one wins.

1. A person can easily express intent, including the soft parts: purpose, values and feel.
2. Another person can read it quickly, then extend and refine it.
3. Agents read it and are guided by it.
4. Whatever can be checked deterministically is checked, with the same result every time.

**The prototype is done when:**

- `keyframes init` and `keyframes check` work in any repo, in any language, with no config;
- this repo has its own `keyframes.md`, checked in its own gate;
- three pilot repos have a `keyframes.md` written by their owners, and the findings are recorded
  in `docs/pilots.md` with a decision on what to build next. *Dropped 2026-11-02:* the prototype
  closed without its pilots, as `D10 (close-without-pilots)` in [`keyframes.md`](../keyframes.md)
  says.

**Not doing in the prototype:**

- checking the map against the code (dependency extraction, import graphs);
- running anything: no tests, linters, subprocesses, network calls or LLMs;
- knowing about any other tool, harness, language or CI system, beyond plain-text snippets;
- splitting one plan's sections across files, a config file, a formatter or auto-fix;
- parsing Mermaid (a diagram in the Map is a picture);
- discovering citation inputs by walking the tree or reading commits or PRs;
- anything that reads git history.

## What the prototype tests

| | Hypothesis | How we'll know |
| --- | --- | --- |
| **H1** | **Expressible.** An owner writes a useful first plan from `init` in under 45 minutes, reading nothing but the template. | Time taken. Which sections they used and skipped. Anything they wanted to say and couldn't place. The variants `check` noted. |
| **H2** | **Shareable.** A second person reads the plan in under 10 minutes, explains the project back, and makes a meaningful edit. | The owner rates the explanation. The edit passes `check` first time, and its diff reads clearly. |
| **H3** | **Guiding.** With the plan and the agent snippet present, agents cite the items they rely on, cross fewer constraints, and ask before crossing one. | The paired trial in [Pilots](#pilots). |
| **H4** | **Checkable.** Most findings are worth knowing. | The owner triages every finding as useful, noise or wrong. Target: at least 80% useful. |

**What would change the plan:**

- H1 fails: simplify the format before building anything else.
- H3 shows no difference: rethink how agents receive the plan before adding checks.
- H4 is noisy: cut checks. Don't add configuration to quiet them.

## Principles

- **People own the file.** A person approves changes to intent. An agent that moves a
  target updates the affected `held-by:` or `paths:` line and reports the edit.
- **It's just markdown.** It reads well with nothing installed and renders wherever markdown
  renders. Someone who has never heard of keyframes can edit it, and if they break the
  structure, `check` says exactly where and how to fix it.
- **Easy to get right.** Each thing has one usual form, and the template, the docs and every
  message show it. `check` also reads common variants, such as `*` bullets, a colon inside the
  bold or `held by:`, exactly like the usual form, and notes them without failing. It never
  guesses: errors are for what's unclear or broken, not for another way to write the same thing.
- **Soft things are first-class.** Purpose, values and feel get named sections, not a leftover
  prose bucket. The tool never judges them, but it keeps them findable and citable.
- **Same answer everywhere.** `check` is a pure function of the plan and the repo tree. The same
  inputs give byte-identical output on any OS, from any working directory. No clock, network,
  randomness, subprocess or LLM.
- **Sparse by budget.** Budgets warn. They never fail unless `--strict` is set. A plan nobody can
  read in ten minutes stops being read.
- **Narrow words.** The report claims only what it checked. A pointer *resolves*; it is never
  *enforced*.
- **Stands alone.** No format rule names a language, toolchain or product.

## The format

### The file

- Each plan is a `keyframes.md` at the root of the project or of a [mapped part](#the-map).
  `check` reads directory entries to find the file in any case,
  *because* it sits beside files like `AGENTS.md` and `README.md`, where people
  reach for capitals. Another spelling, such as `KEYFRAMES.md`, is a [variant](#variants). Two
  spellings side by side are a read problem, since `check` never guesses which one is the plan.
  `init` always writes `keyframes.md`.
- `##` headings divide it into sections. A `###` or deeper heading stays inside its section, so
  people can group items under it. A `#` heading closes the current section. Markdown's
  underlined (setext) headings read the same way: one line of text at column 0 with a line of `=`
  under it is a `#` heading, and with a line of `-` under it a `##` heading, which is a
  [variant](#variants) when it names a section.
- The known sections are below. Heading text matches case-insensitively, after trimming. Any
  other `##` heading is free prose: kept, read by people and agents, and not parsed.
- Every section is optional, and order is free. A known section that appears twice is an error.
- Fenced code blocks (backticks or tildes), inline code and HTML comments are invisible to the
  parser. Nothing inside them is a heading, an item or a citation. A fence or a comment that never
  closes hides the rest of the file, so it warns.

| Section | Item letter | What goes there | Agents treat it as |
| --- | --- | --- | --- |
| **Intent** | none: prose | Why this exists, who it's for, what good looks like, what it isn't | Orientation |
| **Principles** | P | Values that settle judgment calls | How to decide when nothing else says |
| **Map** | M | The main parts, what each is for, and where each lives | Where things go |
| **Constraints** | C | What must always be true; breaking one is a bug | Hard limits: stop and ask before crossing one |
| **Scenarios** | S | Journeys the system must support | Behavior to keep working |
| **Decisions** | D | Choices made, and why | Settled: don't reverse without a person |
| **Taste** | T | How it should look, read and feel | Preferences: follow unless there's a reason |
| **Questions** | Q | Questions that still need an answer | Unsettled: raise them, don't decide alone |
| **Ideas** | I | Statements for future consideration: possibilities, hunches, someday | Not agreed: don't build one unless a person asks |

### Items

In every known section except Intent, an item is a top-level list item, with its `-` at column 0:

```markdown
- **C3 (one-writer)**: Only the sync worker writes to the database.
  - because: two writers made the replay disagree with the live state.
  - held-by: file:test/writes.test.ts#"only the sync worker writes"
```

- **The item line** is `- **<letter><number> (<slug>)**: <text>`.
  - The letter matches the section.
  - The number is a positive integer with no leading zeros.
  - The slug is lowercase letters and digits in hyphen-separated words, like `one-writer`. The
    letters can be in any script, like `café-crème`, and slugs compare in Unicode's NFC form, so
    an accent typed as its own mark matches one typed with its letter.
  - The text isn't empty. Indented lines after it that aren't bullets continue it.
- **IDs are unique in the file.** Gaps are fine. A deleted item's ID is never reused. That's a
  convention: the prototype can't see history.
- **A sub-line** is a bullet indented two to five spaces under its item, of the form
  `- <key>: <value>`, where the key is lowercase letters and hyphens. Indented lines after it
  that aren't bullets continue its value. Each key appears at most once per item. Any other
  nested bullet is part of the item's prose.
- **The item ends** at the next non-blank line at column 0. An item written as a paragraph, with
  no bullet ([Variants](#variants)), runs on over the rest of its paragraph first.

| Key | Allowed on | Value |
| --- | --- | --- |
| `because` | any item | Why. Expected on every Decision. |
| `held-by` | C, S, D | `review`, one or more pointers, or both, comma-separated |
| `paths` | M | Paths from this plan's directory, comma-separated, with a trailing `/` for directories |
| `superseded-by` | D | The ID of the decision that replaces this one |
| `resolved-by` | Q, I | The ID of the decision that settled this question or idea |
| `budget` | D | Budgets this plan adjusts, each a name and a count, comma-separated: `map 8` |
| `asked` | Questions | A Gregorian calendar date in `YYYY-MM-DD` form, such as `2026-12-09` |
| `owner` | Questions | A name or team in free text, such as `Sync team` |

Paragraphs between items are welcome, and so are bullets nested under an item. Other top-level
bullets in an itemized section are read like this:

- **No slug.** `- **C3**: …` still counts as an item, with a `missing-slug` warning, *because*
  the slug is what lets a citation notice a rename.
- **Starts like an item.** A bold ID followed by `(` or a colon, as in `**C4 (`, `**C4:**` or
  `**C4**:`, is meant as an item. If it can't be read as one, even with no slug or as a
  [variant](#variants), that's a `malformed-item` error.
- **Anything else** is a `not-an-item` warning, *because* people and agents will read it as a
  rule, but nothing can cite it. Bold text such as `- **C4 model**: …` lands here, not in
  `malformed-item`.

Some lines look like the grammar but stay prose, *because* a line that could mean two things isn't
read as either, and prose never fails a run:

- **An item line with no bold counts only under its own letter's section.** `- S3 (uploads): …` is
  an item under Scenarios. Under another itemized section, such as the Map, it's `not-an-item`,
  and under Intent or a free-prose heading it's prose. With bold, `- **S3 (uploads)**: …` is meant as an item wherever it sits:
  `wrong-letter` in another itemized section, `item-outside-section` anywhere else.
- **Bold with no slug and no colon isn't an ID.** `- **S3** holds uploads` is prose, or
  `not-an-item` in an itemized section.
- **An unknown sub-line key counts only in the usual form's shape:** a `-` bullet two to five
  spaces in, a key of lowercase letters and hyphens, then a colon and a space or the end of the
  line. Only then is it `unknown-key`. `- Pros: fast`, `- http://localhost` and a numbered bullet
  are part of the item's prose.
- **A bracketed ID with no slug is a citation only while that ID exists** ([Citations](#citations)),
  so a markdown link such as `[S3]` stays a link.

### Question metadata

A Question may have either, both or neither of `asked:` and `owner:`. Trim values as for
other sub-lines. A date uses ASCII digits with a year from 0001 through 9999. Future dates
are valid. An owner has nonempty text and keeps its case and continuation lines. Validate
resolved Questions too, omit invalid values from the report and apply the usual rules for duplicate
and misplaced keys. No check consults the clock or looks up people.

### Citations

- A citation is an ID and its slug in square brackets: `[C3 (one-writer)]`.
- Citations count anywhere outside code and comments: in Intent, in free-prose sections, in item
  text and in sub-line values.
- Outside brackets, an ID is plain text. A bare `C3`, `S3` or `D3` isn't a citation, *because*
  bare IDs collide with ordinary words: Amazon S3, D3.js, the C4 model.
- A citation must name an existing ID with that item's current slug. When a slug changes, `check`
  lists citations in the plan still using the old one.
- A bracketed ID with no slug, such as `[C3]`, is a citation only while C3 exists, and then it's a
  [variant](#variants). Otherwise it's plain text, like a markdown link.
- **Nearest match.** An unqualified citation tries this plan, then the enclosing plans
  from nearest to farthest. Match both ID and slug. A closer ID with a different
  slug does not hide a match. For `[C3]` only the ID matters. If no slug matches,
  report the known slugs and plans. A missing slug already warns on the item.
- **Map names.** In `[sync/queue/C1 (fifo)]`, the nearest Map naming sync decides,
  even if the part has no plan. Look up queue only in sync's Map and C1 only in
  queue's plan. The target may be a sibling, cousin, ancestor or descendant. Each
  segment uses the usual slug normalization. A missing, ambiguous or planless part
  cannot resolve. Use `[/sync/C1 (ordered)]` to start at the root Map or
  `[/C1 (one-writer)]` for the root item itself when a nearer match hides it.
- **Decision references.** `superseded-by:` and `resolved-by:` take a Decision ID
  such as `D9`, `sync/D9` or `/D9`. Lookup follows the same rules. A Decision in a
  descendant plan cannot settle or supersede anything above it, even through an alias.
  Other branches are allowed. A variant with a slug can distinguish an ancestor's
  Decision from a nearer one. A suggested spelling must preserve that target.
  A reference is checked once. Its presence still makes a Decision superseded or
  a Question or Idea resolved for reporting and budgets even if the reference fails.

### Pointers

`held-by:` takes pointers:

| Pointer | Resolves when |
| --- | --- |
| `review` | Always. A person checks this. |
| `file:<path>` | `<path>` is a file in the repo. |
| `file:<path>#"<text>"` | The file exists and contains `<text>` exactly. Use it to point at a test's name, a rule's ID or a config entry. |

- Add `(new)` after a pointer whose target doesn't exist yet. It's **planned**: counted, not an
  error.
- The text can be a citation of the item itself, as in `file:test/writes.test.ts#"[C3 (one-writer)]"`,
  with that citation in the test's name or in a comment beside it. It's the form that needs the
  least upkeep, *because* the test can be renamed without breaking the pointer, and the file says
  what it holds to whoever is about to delete it.
- A broken pointer's message names the file its target may have moved to: the one other file with
  the pointer's text, or with its file name when it has no text. `check` looks under the top-level
  directories the plan's Map paths and pointers are in, and says nothing when no file or more than
  one matches, or when a directory holds more than 2,000 files and directories. It only suggests,
  and never follows the move itself.
- One pointer kind is enough, *because* every test, lint rule and config entry lives in a file.
  Naming tools would tie the format to them.
- Inside `"<text>"`, `\"` and `\\` are escapes, and commas don't split pointers.
- Paths start at the declaring plan's directory and use `/`. They cannot contain commas.
  Absolute paths, `..` segments, loops and links leading outside that directory are errors
  even on a planned target. The same boundary holds for move suggestions. Backticks around a pointer
  or path are ignored, without a note, *because* they keep markdown from reading a path's
  underscores as emphasis. `.` segments and doubled slashes are a [variant](#variants):
  `./src//api/` reads as `src/api/`.

### Variants

The forms above are the usual ones, and the template, the docs, every message and the JSON report
use them. `check` also accepts the common variants below. It reads each one exactly like its
usual form, and gives it an `alternate-form` note that shows the usual form. A note never fails a
run, even with `--strict`. Case never matters: headings, IDs, slugs, keys and the pointer keywords
`review`, `file:` and `(new)` match in any case, without a note. Names in the repo are different:
a path matches with exact case, and the plan's own name in another case is a variant.

| Form | Usual | Also accepted, with a note |
| --- | --- | --- |
| Plan file | `keyframes.md` | The name in any other case: `KEYFRAMES.md` |
| Heading | `## Constraints` | The singular: `## Constraint`. The heading's text on a line of its own, with a line of `-` under it |
| Item line | `- **C3 (one-writer)**: …` | A `*`, `+` or numbered bullet. A bullet one to three spaces in. No bullet, as a paragraph, when a colon or a dash follows the bold. `__` for bold. No bold, when a colon follows the slug and the item is under its own section. The colon inside the bold, a dash (`-`, `–` or `—`) instead of it, or nothing when there's a slug. Other spacing |
| ID | `C3` | Leading zeros: `C03` |
| Slug | `one-writer` | Spaces or underscores for the hyphens: `(one writer)` |
| Sub-line | `- because: …`, two to five spaces in | A `*` or `+` bullet, at any indent under the item. A bold key, with the colon inside the bold or after it. A space or underscore for the key's hyphen: `held by:`. `path:` for `paths:`. Other spacing |
| Citation | `[C3 (one-writer)]`, `[sync/C1 (ordered)]`, `[/C3 (one-writer)]` | Other spacing, such as `[C3(one-writer)]`. A bare `[C3]` while C3 exists. Naming the current plan when the bare form suffices |
| Reference | `superseded-by: D9`, `resolved-by: sync/D2`, `resolved-by: /D1` | Brackets, a slug or both, as in `[D9]`, `D9 (sqlite)` or `[D9 (sqlite)]`. The slug must match the Decision. Naming the current plan when the bare form suffices |
| Budget | `budget: map 8` | `budgets:` for `budget:`. The flag's `:` or an `=` between the name and the count: `map:8`, `map=8` |
| Path | `src/api/` | `.` segments and doubled slashes: `./src//api/` |

This is every variant `check` reads. An ID and a slug read the same way wherever they're written:
in an item line, a citation or a reference. Every variant reads one way only. A line that could
mean two things isn't a variant: `check` reports it and shows the usual form, and never guesses.
The list is a starting point, and use will show which variants people actually write.
[`format.md`](format.md) shows this table to people, and a test keeps the two the same.

### The Map

- An M item names a part. `paths:` says where it lives: files, or directories ending in `/`. A
  part with no paths is fine: it may be a concept, or not built yet.
- Each path must exist and be the kind it claims (file or directory). A path marked `(new)` is
  planned.
- The same path in two parts, or one part's path inside another's, warns.
- A Mermaid diagram in the Map is welcome. It's a picture, and the prototype doesn't parse it.

#### Plans for parts

A part reaches a plan when a resolved directory in its `paths:` directly contains
`keyframes.md`. An existing directory marked `(new)` still reaches the plan and earns
`built-not-new`. A file or missing directory reaches nothing. Follow each reached
plan's Map recursively. The same sections and grammar apply at every level.

One part may reach at most one distinct plan. If it reaches several, check them all
and report `two-plans`. Multiple parts can reach the same plan. Check it once and
allow each unambiguous name. Duplicate normalized slugs within a Map earn
`ambiguous-part` when a part with that name reaches a plan. A part without a slug
still reaches its plan and earns `missing-slug`. Show the path where no name is usable.

The nearest reaching Map supplies the parent, breaking ties in Map order. Every
reached enclosing plan contributes standing instructions even when a Map skips a
level. For example, if only the root Map names `src/` and `src/sync/`, both plans
have the same parent. The plan at `src/sync/` still adds to the one at `src/`.
A part's plan applies under its own directory only, even when its Map entry lists
other paths. It never overrides enclosing plans. People judge conflicting prose.

Explicit directory links must lead strictly below the declaring plan. Use the
physical directory for identity so aliases never multiply work. Look for strays
only in immediate child directories of the plan, siblings of mapped paths and
immediate children of mapped directories without plans. Skip hidden directories
and directory links in these probes. Explicit mappings can reach them. Never read
stray contents. The nearest discovering plan reports `orphan-plan` once on its
Map heading, or on line 1 without a Map.

### Budgets

These are defaults, and a plan may adjust them. Every breach is a warning.

| What | Budget |
| --- | --- |
| The whole file, outside code and comments | 2000 words |
| One item's text | 60 words |
| Principles, and Map parts | 7 each |
| Constraints, and Taste | 12 each |
| Scenarios, open Questions, and open Ideas | 10 each |
| Active Decisions (not superseded) | 20 |
| Depth, measured in enclosing plans | 2 |

Depth starts at 0 for the root and counts enclosing plans even on a subtree check.
Depth 3 exceeds the default and warns on line 1. The current plan can adjust
`depth` like any other budget.

A word is a run of non-whitespace characters, markup included, so `- **C3 (one-writer)**:` is
three. The whole file's breach is reported on line 1, an item's on its line, and a section's on its
heading. A section counts its items by their letter, wherever they sit.

A plan adjusts a budget with a `budget:` sub-line on a Decision, as `D12 (budgets-in-plan)` in
[`keyframes.md`](../keyframes.md) says: `- budget: map 8`, or several joined by commas. The names
are `words`, `item`, `principles`, `map`, `constraints`, `scenarios`, `decisions`, `taste`,
`questions`, `ideas` and `depth`. A count is a whole number from 1 through 9,007,199,254,740,991 so JSON can represent it exactly.

- **Precedence.** The defaults apply first, then the plan's Decisions, then `check --budget` for
  one run. `check` and `context` both read the plan's, so every runner gets the same answer.
- **Only a Decision in force declares one.** A superseded Decision's `budget:` is ignored, without
  a finding. On any other item the key is `key-not-allowed`.
- **The first to set a budget stands.** A second pair for the same budget, on the same Decision or
  a later one, is `bad-budget`. So is a name that isn't a budget, a count that isn't a whole number
  above zero, and an empty `budget:`. A budget `check` can't read keeps its default.
- **Nothing is special-cased.** The Decision counts toward `decisions`, its text toward `item`,
  and its words toward `words`. One declared at its default is read and adjusts nothing.
- **Each plan declares its own.** Plans never inherit budget declarations.
  `--budget` applies to every plan checked that run. Later flags win.
- **The report names the source.** The text `budgets` row and JSON `adjusted_budgets` list each
  budget that isn't its default, and each the flag moved off what the plan declares, with who set
  it. An `over-budget` message against an adjusted budget ends `, set by D12` or
  `, set by --budget`.

### What supports refinement

The format is built for a file that many people edit over a long time.

- **Stable IDs with slugs.** References survive reordering, and a renamed slug is caught at every
  citation.
- **History lives separately.** Mark replaced Decisions with `superseded-by:` and
  settled Questions and Ideas with `resolved-by:`. Citations still resolve while
  the items remain. Keep the history of changes in a separate log.
- **Unsettled thinking has a home.** Questions and Ideas are sections, so half-formed thoughts
  can be written down without being mistaken for agreement. Agents know not to settle a question
  or build an idea on their own.
- **`check` is the safety net.** After any edit, from anyone, it reports what the edit broke.
- **Budgets keep diffs small enough to review.**

## The tool

```text
keyframes init [dir]                        write a starter keyframes.md; refuse if one exists
keyframes check [dir] [--json] [--strict] [--budget=<name>:<n>,…] [--isolated]
keyframes context [path…] [--brief] [--decisions] [--matches] [--json] [--isolated]
keyframes cite <file…>                      check full citations in selected files
keyframes cite --stdin                      check full citations in standard input
keyframes --help | --version
```

`dir` defaults to the working directory. It may be the root or a part's directory.
`context` and `cite` always start in the working directory and take paths relative to it.
All three read commands require a plan in the invocation directory.

By default, inspect physical parents through the filesystem root for Map connections. A directory
joins the chain only when its plan reaches the current one. Skip unrelated candidates
and those that cannot be read to establish a connection. Without a proven connection,
a plan stands alone. Required plan reads still fail on missing files, competing
spellings, non-files, invalid UTF-8 or unreadable contents. No ignore file, repository
marker or tool configuration determines scope.

For an independent project nested inside another checkout, pass `--isolated` to
`check` and `context` at the project's own root. Skip the search for parent plans
and start at depth zero in the directory being checked or the working directory
for `context`. All mapped descendants, local citations and path selection keep
their usual rules. A citation requiring an outside plan can no longer resolve.
Use the default for a part that belongs to an enclosing project.

An unexpected error in any command prints one line, `keyframes: <message>`, and exits 2, *because*
1 means the command found problems, and 2 already means no verdict was reached.

### check

Check the invocation plan and each reached plan beneath its directory once. When
checking a part, read enclosing plans and other named targets for lookup. Their
findings stay outside this verdict. The exit code covers all checked plans.

- **Exit codes.**
  - 0: no errors. Warnings are allowed, and notes always are.
  - 1: errors, or any warning under `--strict`.
  - 2: a usage, read or internal problem: no plan, two plans whose names differ only in case, an
    unreadable or non-UTF-8 plan, a bad flag, a missing directory, an unexpected error.
- **Output.** The text report goes to stdout. `--json` replaces it with one JSON object; the
  schema is `schema/report.schema.json`, which ships in the package. Usage and read problems go to
  stderr.
- **Determinism rules.**
  - Present plans in depth-first Map order, invocation first. Within a plan sort findings by
    line, code and message, with notes last. Sort directory names by UTF-16 code units.
    JSON keys come in a fixed order.
  - Plan locations use `/` and start at the invocation directory, including `../` for
    ancestors. Map paths and pointers remain relative to the declaring plan.
  - No timestamps, durations, colors, absolute paths or locale-formatted numbers.
  - A BOM is stripped, CRLF is read as LF, and leading tabs expand to four spaces.
  - Existence is checked with exact case, by reading directory entries, so macOS, Windows and
    Linux agree.
  - Files are read as UTF-8 with CRLF normalized before text matching. A pointer's file over
    1 MiB isn't searched.

**Item statuses**, for Constraints and Scenarios, and for a Decision that has a `held-by:`:

| Status | Meaning |
| --- | --- |
| `linked` | At least one file pointer resolves and the rest resolve or say `review` |
| `planned` | At least one target is still planned and none is broken |
| `review` | Held only by `review` |
| `unlinked` | No `held-by:` line |
| `broken` | Some pointer doesn't resolve (an error) |

The text summary calls linked items `with resolved file pointers`. A suffix such as
`(1 also needs review)` counts linked items that also list `review`, once each. An item held
entirely by people reads `review only`. A broken pointer takes precedence over a planned one,
and both take precedence over these counts. A resolved pointer tells you the target exists.
Only the runner can tell you which checks ran.

`unlinked` and `review` are counted, not warned, *because* a warning should mean "probably a
mistake", and most constraints start life without a check.

On a Decision, `held-by:` is optional. A Decision without one has no status and isn't counted as
`unlinked`, *because* most decisions are choices of design or naming that no test can hold. A
superseded Decision's `held-by:` is `held-by-superseded` and isn't read, *because* a decision no
longer in force holds nothing, and a pointer nobody maintains shouldn't fail a run.

### Findings

Codes are stable, and every finding names its line in the plan. An error fails a run, a warning
fails it only under `--strict`, and a note never does.

| Code | Severity | When |
| --- | --- | --- |
| `duplicate-section` | error | A known section appears twice |
| `malformed-item` | error | A bullet starts like an item (`**C4 (`, `**C4**:`) but can't be read as one, even as a variant |
| `wrong-letter` | error | An item's letter doesn't match its section |
| `duplicate-id` | error | Two items in one plan share an ID |
| `duplicate-key` | error | An item repeats a sub-line key |
| `broken-citation` | error | A citation names an absent or ambiguous target, or a part without a plan |
| `slug-mismatch` | error | No item with this ID in the eligible plans has the cited slug |
| `bad-pointer` | error | An unknown kind, bad quoting, an empty `held-by:`, or an absolute, `..` or escaping path |
| `broken-pointer` | error | A pointer's file or text isn't there, and it isn't `(new)` |
| `broken-path` | error | A Map path doesn't exist or is the wrong kind, and it isn't `(new)` |
| `bad-reference` | error | `superseded-by` or `resolved-by` fails to name one Decision or points below this plan |
| `two-plans` | error | One Map part reaches several distinct plans |
| `ambiguous-part` | error | A name for a reached plan occurs more than once in its Map |
| `bad-budget` | error | A `budget:` line names no budget, has no whole number above zero, is empty, or sets a budget an earlier line already set |
| `bad-asked` | error | A Question's date is empty, invalid or in the wrong form |
| `bad-owner` | error | A Question's owner is empty |
| `file-too-large` | error | A pointer's file is over 1 MiB |
| `no-intent` | warning | There's no Intent section, or it's empty |
| `not-an-item` | warning | A top-level bullet in an itemized section isn't an item, and doesn't start like one |
| `item-outside-section` | warning | An item is outside the itemized sections, as in Intent or under an unknown heading |
| `missing-slug` | warning | An item has no slug, so citations to it can't notice a rename |
| `unknown-key` | warning | A sub-line key isn't one of the eight |
| `key-not-allowed` | warning | A known key on the wrong kind of item, such as `held-by` on a Principle |
| `held-by-superseded` | warning | A superseded Decision has a `held-by:`, which isn't read |
| `missing-because` | warning | A Decision without `because:` |
| `built-not-new` | warning | A `(new)` target exists now, so the marker can go |
| `planned-text-missing` | warning | A `(new)` pointer's file exists but doesn't contain its text: a typo? |
| `path-overlap` | warning | Two parts claim the same path, or one part's path is inside another's |
| `orphan-plan` | warning | A nearby plan is outside the Map |
| `over-budget` | warning | A plan exceeds a budget for words, items or depth |
| `unclosed-fence` | warning | A code fence never closes, so the rest of the file reads as code |
| `unclosed-comment` | warning | A comment that starts a line never closes, so the rest of the file is hidden |
| `alternate-form` | note | A variant of a usual form, read exactly like it |

Every message says what it found and shows the usual form:

```text
keyframes.md:14  warning  not-an-item     "- **C4 one-writer**" isn't read as an item; put its slug in parentheses: - **C4 (one-writer)**: …
keyframes.md:22  note     alternate-form  a colon inside the bold reads fine; the usual form puts it after the bold: - **C<n> (<slug>)**: …
```

### The report

Print one block per checked plan. A descendant's heading names the plan and the
reaching Map entry, as in `src/sync/keyframes.md · M3 (sync)`. A part checked
directly starts with a `parent` row, such as `../../keyframes.md · M3 (sync)`.
All findings follow the blocks in the same plan order. The final line sums the
findings. A single plan still looks like this.

```text
keyframes.md

intent        yes
principles    4
map           5 parts · 9 paths · 2 planned
constraints   6 · 3 with resolved file pointers · 1 planned · 1 review only · 1 unlinked
scenarios     3 · 1 with resolved file pointers · 1 planned · 1 review only
decisions     8 · 6 active · 2 superseded
taste         3
questions     3 · 2 open · 1 resolved
ideas         2 · 2 open
words         1240 of 2000

keyframes.md:41  warning  built-not-new   file:test/kill.test.ts#"escalates" resolves now; drop "(new)"
keyframes.md:63  error    slug-mismatch   [D4 (sqlite-only)] cites D4, which is now (one-database)
keyframes.md:12  note     alternate-form  "*" bullets read fine; the usual form is "-" (lines 12, 19, 27)

1 error · 1 warning · 3 notes
```

`intent` always shows, `yes` or `no`. Other sections absent from the plan are left out, and so is
any count of zero after a row's first. A clean run ends with `no findings`. Notes come last, one
line for each kind of variant, naming every line that uses it, so a habit shows up once. A plan
named in another case, such as `KEYFRAMES.md`, is reported under that name, with its note on
line 1.

The JSON report has the same counts and findings, and it also carries every item. A harness can
then hand an agent the items that touch its work without parsing markdown, and without keyframes
knowing anything about the harness:

```json
{
  "schema_version": 1,
  "plan": "keyframes.md",
  "intent": true,
  "sections": {
    "constraints": { "items": 6, "linked": 3, "planned": 1, "review": 1, "unlinked": 1, "broken": 0 }
  },
  "words": { "count": 1240, "budget": 2000 },
  "adjusted_budgets": [],
  "items": [
    {
      "id": "M2",
      "slug": "repo",
      "section": "map",
      "line": 22,
      "text": "A read-only, exact-case view of the repo for pointers and paths.",
      "paths": [{ "path": "src/repo/", "result": "planned" }]
    },
    {
      "id": "C3",
      "slug": "one-writer",
      "section": "constraints",
      "line": 41,
      "text": "Only the sync worker writes to the database.",
      "because": "two writers made the replay disagree with the live state.",
      "held_by": [{ "pointer": "file:test/writes.test.ts#\"only the sync worker writes\"", "result": "resolved", "path": "test/writes.test.ts" }],
      "status": "linked"
    }
  ],
  "findings": [{ "line": 63, "severity": "error", "code": "slug-mismatch", "message": "…" }],
  "errors": 1,
  "warnings": 1,
  "notes": 3
}
```

- `sections` has a count for each itemized section the plan has: its `items`, then what they break
  down into, as the text report shows them. That's `paths`, `planned` and `broken` for the Map, the
  five statuses for Constraints and Scenarios, `active` and `superseded` for Decisions, then
  `linked`, `planned`, `review` and `broken` for the Decisions that have a `held-by:`, and `open`
  and `resolved` for Questions and Ideas.
- `items` lists every item in the plan, in line order. Each has its `id`, `slug` (if it has one),
  `section`, `line` and `text`, plus the sub-lines it has: `because`, `paths`, `held_by`,
  `superseded_by` and `resolved_by`. Sub-line keys are written with underscores, so `held-by`
  becomes `held_by`.
- `adjusted_budgets` lists each budget the run adjusted, in the order the format lists the
  budgets. Each has its `name`, the `budget` in force, its `default`, and its `source`: `plan`,
  with the `decision` that declares it, or `flag`, with what the flag `overrides` when the plan
  declares another value: `{ "budget": 8, "decision": "D12" }`.
- IDs, slugs and keys appear in their usual form, whatever variant the plan used. `findings` lists
  every note separately, each with its own line.
- `text` is the item's prose without its ID or its sub-lines. Its lines are joined with `\n`, and
  their indentation is removed.
- Every path and pointer carries a `result`: `resolved`, `planned` or `broken`, or `review` for
  the `review` pointer. Constraints and Scenarios also carry their item `status`, and so does a
  Decision that has a `held-by:`.
- Each usable file pointer carries its declared, normalized plan-relative `path` after `result`,
  including missing, oversized and planned targets. Review, unparseable and escaping
  pointers omit it. A suggested move never changes it.
- Question items append valid `asked` and `owner` values. If any open Questions have valid
  dates, `sections.questions` adds their count as `dated` and their minimum as `earliest`.
  Any `resolved-by:` excludes a Question from both.

**Multiple plans keep report schema version 1.** The top-level fields still describe
the invocation plan. If it has a parent or checked descendants, `parts` lists the
other checked plans in order, flat, each with its own fields including
`adjusted_budgets`. `total` sums `errors`, `warnings` and `notes` across the run.
Use these totals for a gate and fall back to the top-level counts when absent.

- A part carries `parent`, for example
  `{"plan":"../../keyframes.md","id":"M3","slug":"sync"}`. Omit a missing slug.
  `part` is the name from the project root when unambiguous, such as `sync/queue`.
- A Map item's `plan` gives its single reached plan's location.
  `sections.map.plans` counts entries reaching plans, including aliases.
- For a reference to another plan, `superseded_by` or `resolved_by` holds the
  normalized Decision ID. A successful lookup adds `superseded_by_plan` or
  `resolved_by_plan` with the target plan's location.
- Join a normalized pointer path to its plan's directory before matching it to a job.
  Identify items by plan and ID together.

Ignore unfamiliar fields within a version. Pinned validators need the new finding
codes `two-plans`, `ambiguous-part` and `orphan-plan`, and the `depth` budget name.

### cite

Run `keyframes cite docs/rules.md test/writes.ts` or `keyframes cite --stdin` from the
directory holding the plan you want to start from. The caller selects literal files
or a single stdin stream. Use `./` before a filename
beginning with a dash. There is no file discovery, ignore list, Git lookup, JSON or strict
mode. `check` still checks only citations inside the plan.

1. Resolve both files and stdin from the invocation plan using the same
   [citation rules](#citations). The selected file's location never chooses the scope.
   Index all items including superseded Decisions and resolved Questions and Ideas.
   Duplicate normalized IDs within a consulted plan prevent a verdict. Other findings
   and unconsulted siblings have no bearing on this command.
2. Normalize dot and slash segments as for [context](#context). Keep literal spaces and
   backticks in filenames. Deduplicate and read in ascending UTF-16 code unit order.
   Each must be an exact-case regular file within the invocation directory, including after
   following links. Each file or stdin is at most 1 MiB before decoding. Stop reading stdin
   on the first excess byte. Require UTF-8 without NUL, strip a leading BOM and fold CRLF
   to LF. Empty text is valid.
3. Scan raw lines including comments, strings and code. Match only bracketed IDs with slugs
   using the plan's normalization, accepting variants silently. Ignore bare IDs, `[C3]`,
   unknown letters, zero numbers and unclosed brackets. An unreadable slug never matches.
4. A matching ID and slug pass. For a known ID with another slug, print `stale-citation`
   with the current citation (or ask for a slug) and other candidates. For an absent ID
   with exactly one slug candidate, print `moved-citation` and ask for confirmation. Otherwise
   print `unknown-citation`, including for a missing or ambiguous part. List candidates
   only in the eligible scopes, nearest first, then in plan order. For a qualified
   citation only the named plan is eligible. Never infer history or rewrite.
5. Print each invalid occurrence to stdout in sorted file order, then by line and column.
   Start each LF-terminated line with `file:line:column`, two spaces, code, two spaces and repair. Stdin is `<stdin>`.
   Count from 1 in Unicode code points to the opening bracket, with a tab counting as one.
   Exit 1 for findings, 0 with no output for a clean scan. Usage, plan lookup, duplicate ID
   and input problems discard all output and exit 2 with one `keyframes:` line on stderr.

### context

`context` prints the items in the plan that apply to some paths in the repo, so a harness that
builds an agent's context asks keyframes for them rather than parsing the report and picking
sections itself.

```text
keyframes context [path…] [--brief] [--decisions] [--matches] [--json] [--isolated]
```

- **Selection.** With no paths, select only the chain from the project root to
  the working directory's plan. A root session hook still gets the root alone.
  A path selects all enclosing plans. A broad directory also selects reached plans
  beneath it. For several paths take the union once, root first in Map order.
  Every scope keeps its directory limit. Additional paths on one Map entry never
  extend the scope of the plan it reaches.
- **Paths.** Use paths relative to the working directory, written as Map paths are
  ([The Map](#the-map)). `./` and doubled `/` fold to the usual form, which the output shows; a
  trailing `/` is kept as given. A path need not exist, since a step can name a file it will
  create. An absolute path, a `..` segment, a `\` or an empty path is a usage problem. A path given
  twice is listed once, where it first appears. An argument that starts with `-` is read as a flag.
- **What prints.** Principles, Constraints, Scenarios and Taste, in that order, the format's order,
  whatever order the plan writes them in. Items within a section keep their line order. With
  `--decisions`, active Decisions appear between Scenarios and Taste, including those without
  pointers. Any `superseded-by:` excludes a Decision. Intent, Map items, Questions and Ideas
  stay out of this list. Each selected plan contributes all its standing items.
  There is no cap or filtering by pointer or ID. Keep the standing instructions of
  enclosing plans when assembling a prompt.
- **What a path adds.** For each path, the Map parts it meets: a part meets a path when one of the
  part's `paths:` is the same path, or one is inside the other, compared without a trailing `/`.
  That's the rule `path-overlap` uses. So `src/report/` and `src/report/text.ts` both meet a part
  at `src/report/`, a file part meets only itself and the directories above it, and `src/` meets
  every part under it. Every path a part lists counts, `(new)` or not. A path that meets no part
  lists none. Parts are listed in their Map order.
- **Options.** `--brief` retains headings, IDs, slugs, full prose, continuation lines and Paths.
  It omits all sub-lines and conflicts with `--json`. These switches take no values.
  `--matches` appends `· constraints: C1, C2` or `· constraints: none` to each path and
  adds a `constraints` array of IDs to each JSON path entry. Include each Constraint once,
  in plan order, if a declared file path equals the input without its trailing slash or
  starts with that input plus `/`. Compare paths in common project coordinates.
  For both Map and Constraint matches, also compare the physical directory prefixes
  of safe aliases. Preserve declared paths and normalized arguments in the output.
  Include usable planned and broken paths. With no input
  paths there is nothing to add. Map matching and standing items stay the same.
- **Findings and exit codes.** A plan with findings still prints, and `context` exits 0, *because*
  an agent handed no intent at all is worse off than one handed a plan with a broken citation
  (the plan's [P6 (constrain-not-block)](../keyframes.md)). When the plan has errors, one line on
  stderr says so: `keyframes.md has 2 errors; run keyframes check to see them`, with `1 error` and
  `it` for one. With several plans, count only the selected plans' errors and print
  one line asking the reader to check at the root. Warnings and notes say nothing.
  A broken sibling outside the selection does not block output unless needed for lookup.
  `context` never exits 1. It exits 2 for a usage or read problem, exactly as `check` does: no
  plan, two plans whose names differ only in case, an unreadable or non-UTF-8 plan, a bad flag, a
  path it can't read, or an unexpected error.
- **Determinism.** The same plan, tree and arguments give byte-identical output, under the rules
  `check` follows ([check](#check)).

**The text output** is markdown, ready to paste into a prompt. With several plans
each gets a `##` heading giving its location and where its instructions apply.
Sections use `###` and item labels use root-qualified citations such as
`[/C1 (one-writer)]` and `[/sync/C1 (ordered)]` wherever the plan can be named.
This information survives `--brief`.

With one selected plan each section that has items gets a
`##` heading and its items, with their reported reasons and pointers
beneath them. An item's later lines are indented two spaces, and a `(new)` pointer keeps its
marker. When paths were given, a `## Paths` section closes it, one line for each path naming the
parts it meets, or `none`. A clean plan prints only this, and a plan with no such items and no
paths prints nothing. For `keyframes context src/sync/worker.ts docs/`:

```text
## Principles

- **P1 (boring-tech)**: Pick the dull tool that already works.
  - because: every new tool is one more thing to learn and keep.

## Constraints

- **C1 (one-writer)**: Only the sync worker writes to the database.
  - because: two writers made the replay disagree with the live state.
  - held-by: file:test/writes.test.ts#"only the sync worker writes"

## Scenarios

- **S1 (offline-week)**: Someone edits offline for a week, reconnects, and loses nothing.
  - held-by: review

## Taste

- **T1 (plain-errors)**: An error message says what to do next.

## Paths

- src/sync/worker.ts: M2 (sync)
- docs/: none
```

**The JSON output**, with `--json`, is one object. Its schema is `schema/context.schema.json`,
which ships in the package beside the report's, and has its own `schema_version`, so the two
outputs version apart. For the same command with `--json`:

```json
{
  "schema_version": 1,
  "plan": "keyframes.md",
  "items": [
    {
      "id": "P1",
      "slug": "boring-tech",
      "section": "principles",
      "line": 9,
      "text": "Pick the dull tool that already works.",
      "because": "every new tool is one more thing to learn and keep."
    },
    {
      "id": "C1",
      "slug": "one-writer",
      "section": "constraints",
      "line": 21,
      "text": "Only the sync worker writes to the database.",
      "because": "two writers made the replay disagree with the live state.",
      "held_by": [{ "pointer": "file:test/writes.test.ts#\"only the sync worker writes\"", "result": "resolved", "path": "test/writes.test.ts" }],
      "status": "linked"
    },
    {
      "id": "S1",
      "slug": "offline-week",
      "section": "scenarios",
      "line": 27,
      "text": "Someone edits offline for a week, reconnects, and loses nothing.",
      "held_by": [{ "pointer": "review", "result": "review" }],
      "status": "review"
    },
    {
      "id": "T1",
      "slug": "plain-errors",
      "section": "taste",
      "line": 32,
      "text": "An error message says what to do next."
    }
  ],
  "paths": [
    { "path": "src/sync/worker.ts", "parts": ["M2"] },
    { "path": "docs/", "parts": [] }
  ],
  "parts": [
    {
      "id": "M2",
      "slug": "sync",
      "section": "map",
      "line": 16,
      "text": "Sends local changes out and applies the ones that arrive.",
      "paths": [
        { "path": "src/sync/", "result": "resolved" },
        { "path": "test/sync/", "result": "resolved" }
      ]
    }
  ],
  "errors": 0,
  "warnings": 0
}
```

- `items` holds the items that print, in the order the text prints them. Each is exactly the
  report's item ([The report](#the-report)): the same fields under the same names, in the same
  order, with a field it doesn't have left out.
- `paths` has one entry for each path, in the order given, in its usual form, with the IDs of the
  parts it meets in Map order. With no paths it's empty.
- `parts` holds every part some path meets, once, in Map order, each the report's Map item, so a
  reader gets a part's own `paths:` without parsing the Map. With no paths it's empty.
- `errors` and `warnings` count findings in the selected plan alone.

**Multiple plans use context schema version 2.** The single-plan shape above remains
version 1. A reader must recognize version 2 before constructing a prompt with multiple
scopes, because matching IDs in different plans can carry different instructions.

- `plan` identifies the invocation plan. Top-level `paths` is an array of normalized
  strings, once each in input order, for example `["src/sync/worker.ts","docs/"]`.
  The top-level `errors` and `warnings` sum the selected plans' counts.
- Read every entry in `scopes` in order. It has `plan`, an optional root-relative
  `part` name and the single-plan fields `items`, `paths`, `parts`, `errors` and
  `warnings`. Locations start at the invocation directory. Each scope's `paths`
  contains only the arguments that selected it, still in invocation coordinates,
  with local Map IDs and, for `--matches`, local Constraint IDs.
- For the paths above, the root sees both. A plan at `src/sync/keyframes.md`
  sees only `src/sync/worker.ts`. Inside its `paths` entry, `"constraints":["C1"]`
  refers to sync's C1, even if the root also has a C1.

Within a `schema_version`, fields are only ever added, so a reader should ignore a field it doesn't
know.

### init

- Writes `<dir>/keyframes.md` from the [template](#appendix-a-the-template), titled with the
  directory's name. Turn line breaks into spaces and escape opening brackets so the
  title can't introduce citations. If a plan is already there, in any case, as `check` would find it, it refuses
  and exits 2, writing nothing. A missing directory exits 2 too. It's the only command that writes.
- With no readable enclosing plan, print a link to the guide for session hooks and
  budgets and the [agent snippet](#appendix-b-the-agent-snippet) with a paste hint.
  For a reached part, name the parent and the Map item. Otherwise suggest a Map entry
  in the nearest readable plan above with a fresh M number, a unique slug and the
  path from that plan's directory. If one path cannot express the directory's name,
  suggest renaming it. Never edit another plan.
- `check` on a fresh template exits 0 with exactly one finding, `no-intent`.
  Defer depth and stray warnings only while the starter is untouched.
- [`format.md`](format.md) is the format written for people, and [`agents.md`](agents.md) is the
  snippet and where it goes. A test checks every example plan in them, the template's examples
  included, and pins each report they show to what `check` prints.

## Agents

Agents learn about the plan through a short snippet that a person pastes into whatever file their
agents already read (`AGENTS.md`, `CLAUDE.md` and the like). The snippet is the same everywhere.
`docs/agents.md` shows where it goes for a few common harnesses, as examples, not integrations.

Agents read the root and the plans above the files they touch. Each part adds to
the enclosing instructions. Follow the section guidance in [The file](#the-file)
and cite the items used in the summary or commit message. Examples in the snippet
use `[C<n> (slug)]` and `[sync/C<n> (slug)]` so the external checker skips them.

An agent proposes changes to intent for a person to approve. It can mend `held-by:`
and `paths:` lines when moving their targets and reports that edit. After changing
a target, run `npx @robmclarty/keyframes check` at the project root, or
`pnpm dlx @robmclarty/keyframes check` in a pnpm project, where `npx` can refuse to run.

This part is guidance, and an agent can ignore it. H3 measures how much it doesn't.

## Build constraints

- TypeScript, ESM, Node 24 or later. **No runtime dependencies:** Node builtins only.
- The pure checker takes the root plan, a read-only repo, optional budget overrides and
  the invocation directory within the project. The repo supports exact-case stat,
  directory listing, file reads, scoped views and link detection. The CLI locates
  ancestors. The same core works against in-memory repos.
- The parser is line-based over the markdown subset defined here. It doesn't use a general
  markdown parser.
- `check`, `context` and `cite` write nothing, open no network connection and start no
  process. Only `src/init/` writes files.
- Commands return their exit code, and only `bin/keyframes.js` sets it, so everything in `src/`
  stays importable by tests.
- Functional style: no classes, `this` or inheritance, and a doc comment on every top-level
  function.
- This repo's existing scaffold and gate stay. They're how we build, not what we build. The
  ast-grep rules in `rules/` hold the constraints above, and `AGENTS.md` lists them.

## Steps

The steps that build the prototype, and the decisions they settled, live in this repo's plumbbob
build:
[`.plumbbob/builds/2026-10-08-keyframes-prototype/intent.md`](../.plumbbob/builds/2026-10-08-keyframes-prototype/intent.md).
Each step's done-when cites the section of this spec it's measured against. This spec stays the
living reference for the format and the tool, so a change here that moves a step goes through
`/plumbbob:refine`.

## Pilots

*Not run.* The pilots were stopped on 2026-11-02, before any ran, and the prototype closed without
them ([`pilots.md`](pilots.md)). This section stays as the protocol they would have followed.

- **Repos.** Three, chosen by their owners. At least one isn't TypeScript, at least one has a
  second regular contributor, and at least one gets a real share of its code from agents.
- **H1.** The owner runs `init`, writes the plan and times it. They note anything they wanted to
  say and couldn't place.
- **H2.** A second person reads the plan cold, timed, and explains the project back in three
  sentences. Then they make one edit of their choice and run `check`.
- **H3.** Pick four real tasks per repo, at least two of which touch a constraint or a decision.
  Run each task in fresh agent sessions, once with the plan and the snippet and once with
  neither, on two models: a frontier model, and a local model in a harness with a small built-in
  prompt. The local runs matter *because* a plan probably helps the weaker model most, and a large
  built-in prompt can cost a local model minutes of reading before it reaches the plan. For each
  run, record:
  - the items cited;
  - the constraints crossed;
  - whether the agent asked before crossing one;
  - whether it followed the taste, in the owner's judgment;
  - roughly how many tokens the plan and the snippet added to its context.

  That's 48 runs. Agents vary from run to run, so repeat any condition that's cheap to repeat,
  and treat the result as a direction, not proof. If a repo has an agent that runs unattended,
  also give it one of the four tasks, with and without the plan. With nobody to ask, "asked
  before crossing one" means it stopped and flagged the crossing instead.
- **H4.** The owner triages every finding: useful, noise or wrong.
- **Close.** Keep, change or cut each section, pointer form, variant and finding. Then choose what
  to build next. The candidates:
  - checking the Map against the code;
  - a formatter that puts the file in one canonical form;
  - scanning code and commits for citations;
  - giving agents a scoped slice of the plan;
  - something the pilots surface.

## Open questions

- **Q1 (section-names):** *resolved 2026-10-04.* Constraints stays, because "Rules" is too vague:
  principles are rules too. Taste stays, because it says what it holds. Questions holds only real
  questions, and a separate Ideas section holds statements for future consideration. Each section
  has exactly one name, with no aliases, so the parser stays simple. A singular heading is a
  [variant](#variants) of that name, not an alias. H1 still watches for misplaced items.
- **Q2 (unlinked-warns):** *resolved 2026-11-02.* No: a constraint with no `held-by:` is counted,
  not warned, as `D5 (counts-not-nags)` in [`keyframes.md`](../keyframes.md) says. The pilots
  that would have revisited it never ran.
- **Q3 (intent-structure):** should Intent have parsed parts (problem, who it's for, what good
  looks like, what it isn't)? *Lean:* no. The template suggests them, and Intent stays prose.
- **Q4 (one-file):** *resolved 2026-10-27.* A large project grows by scope, as `D8
  (grow-by-scope)` in [`keyframes.md`](../keyframes.md) says: a plan that outgrows its budgets
  splits, unless its maintainers adjust a budget instead, in the plan as `D12 (budgets-in-plan)`
  says, or with `check --budget` for one run. The root plan keeps the core, which holds everywhere, and a part
  with reason to stand alone gets its own plan beside its code, which cites the root and adds to it
  without overriding it. A project's decision history stays in a log outside the plan, as `D9
  (log-apart)` says. [Scoped plans](scoped-plans.md) describes how the Map connects
  those plans for checking, citations and context.

## Appendix A: the template

What `init` writes. Everything but the headings sits in comments, so the template checks clean
apart from `no-intent`.

````markdown
# <directory name>

<!--
keyframes.md holds the intent behind this project: what it's for, what matters, what must hold,
and how it should feel. People write it. Everyone who works here, human or agent, works from it.
Keep it short enough to read in ten minutes. Every section is optional. Delete these comments
whenever you like, and run `keyframes check` after you edit.
-->

## Intent

<!--
Why does this exist, and who is it for? What should it feel like to use? What does "good" look
like? What is it deliberately not? Write it the way you'd explain it to a new teammate.
-->

## Principles

<!--
The values that settle judgment calls when nothing else does. For example:

- **P1 (no-lost-work)**: Losing someone's work is worse than being slow.
  - because: people forgive a spinner; they don't forgive a blank page.
-->

## Map

<!--
The main parts, seven or fewer: what each is for, and where each lives. For example:

- **M1 (api)**: The HTTP API: requests in, events out.
  - paths: src/api/

A Mermaid diagram is welcome here. It's a picture, and nothing checks it.
-->

## Constraints

<!--
Things that must always be true. Breaking one is a bug. Say what checks it, if anything does:

- **C1 (one-writer)**: Only the sync worker writes to the database.
  - because: two writers made the replay disagree with the live state.
  - held-by: file:test/writes.test.ts#"only the sync worker writes"

Write `held-by: review` if a person checks it. Add (new) after a pointer that doesn't exist yet.
-->

## Scenarios

<!--
Journeys the system must support, a sentence or two each:

- **S1 (offline-edit)**: Someone edits on a plane, lands, and their changes sync without a prompt.
  - held-by: review
-->

## Decisions

<!--
Choices made, and why. When a decision changes, don't delete it: add the new one, and mark the
old one `superseded-by: D2`.

- **D1 (sqlite)**: One SQLite file holds all state.
  - because: one boring database beats two clever ones.
-->

## Taste

<!--
How it should look, read and feel:

- **T1 (calm-errors)**: Error messages are calm, specific, and say what to do next.
-->

## Questions

<!--
Questions that still need an answer. When one is settled, record a decision and mark the question
`resolved-by: D3`.

- **Q1 (sharing)**: Should plans be shareable by link, or is that a different product?
-->

## Ideas

<!--
Things worth considering someday: possibilities, hunches, directions. Writing one down doesn't
mean anyone agreed to it. If one is taken up or turned down, record a decision and mark the idea
`resolved-by: D4`.

- **I1 (dark-mode)**: A dark theme that follows the system setting.
-->
````

## Appendix B: the agent snippet

What `init` prints for a standalone project, ready to paste into the file agents read.

```markdown
## Keyframes

This project's intent is in `keyframes.md`. Read it before you change code. Follow the Map and
read each part's `keyframes.md` above the files you touch. Inside its directory a part adds to
the plans above it and overrides none.

- **Constraints (C)** must always hold. If a change would break one, stop and ask.
- **Scenarios (S)** must keep working.
- **Decisions (D)** are settled. Don't reverse one without asking.
- **Questions (Q)** are open. Raise them; don't settle them on your own.
- **Ideas (I)** aren't agreed yet. Don't build one unless a person asks.
- **Principles (P)** decide judgment calls the plan doesn't cover.
- **Taste (T)** is preference. Follow it unless you have a reason, and say what the reason was.
- **Map (M)** says where things live. Put new code in the part it belongs to.
- In your summary or commit message, cite each item you relied on as `[C<n> (slug)]` or
  `[sync/C<n> (slug)]` for a part. A leading `/` starts the lookup at the root.
- Don't edit `keyframes.md` unless a person asks you to. If it looks wrong or incomplete, say so
  and propose the change.
- The one exception: when you move or rename what a `held-by:` or `paths:` line points at, update
  that line to match, and say that you did.
- After changing anything a plan points at, run `npx @robmclarty/keyframes check` from the root,
  or `pnpm dlx @robmclarty/keyframes check` in a pnpm project.
```

## Appendix C: this repo's plan, a draft

The starting point for the step `test(dogfood): give this repo its own plan`, and the fullest
example of the format. That step committed it, edited, as `keyframes.md` at the repo root, which is
the plan to change; this draft stays as the example. Every target it points at exists now, so it
marks none `(new)`.

````markdown
# keyframes

## Intent

Every project carries intent that never gets written down in one place: why it exists, what
matters, what must never happen, how it should feel. keyframes is one short markdown file where
people write that down, so that others, human or agent, can work from it and refine it.

- **For:** solo builders and small teams who work alongside coding agents.
- **Good looks like:** someone new reads the file in ten minutes and can explain the project
  back. An agent working in the repo cites the items it relied on, and stops before crossing a
  constraint.
- **Not:** a spec for every feature, a code generator, a project tracker or a judge of prose.

## Principles

- **P1 (people-own-it)**: People decide what the file says. Agents propose; a person accepts.
  - because: the file is only worth trusting if someone stands behind every line.
- **P2 (expression-first)**: When ease of writing and ease of checking conflict, writing wins.
  - because: a perfectly checkable file that nobody writes is worth nothing.
- **P3 (same-answer-everywhere)**: The same files give the same answer on every machine.
  - because: people stop trusting a check they can't reproduce.
- **P4 (narrow-words)**: The report claims only what it checked, in the narrowest true words.
  - because: "linked" read as "enforced" is how intent and code drift apart without anyone
    noticing.
- **P5 (easy-to-get-right)**: Each thing has one usual form that everything shows. Common variants
  work too, with a note, and only what's unclear or broken is an error.
  - because: nobody learns a format that punishes every slip, and nobody trusts one that guesses.

## Map

- **M1 (scan)**: Reads markdown into sections, items, sub-lines and citations.
  - paths: src/scan/, src/items/, src/cite/
- **M2 (repo)**: A read-only, exact-case view of the repo for pointers and paths.
  - paths: src/repo/
- **M3 (check)**: Turns a parsed plan and a repo view into findings and counts.
  - paths: src/check/
- **M4 (report)**: Renders the result as text or JSON.
  - paths: src/report/, schema/report.schema.json
- **M5 (cli)**: Commands, flags, exit codes and the starter template.
  - paths: src/cli.ts, src/init/, bin/keyframes.js

## Constraints

- **C1 (read-only-check)**: `check` writes nothing, opens no network connection and starts no
  process.
  - held-by: file:rules/writes-only-in-init.yml#"id: writes-only-in-init",
    file:rules/no-network.yml#"id: no-network",
    file:rules/no-subprocess.yml#"id: no-subprocess"
- **C2 (byte-identical)**: The same plan and tree give byte-identical output on any OS, from any
  working directory.
  - held-by: file:test/integration/determinism.test.ts#"byte-identical"
- **C3 (no-runtime-deps)**: The published package has no runtime dependencies.
  - held-by: review
- **C4 (fresh-template)**: `check` on a fresh template reports exactly one finding, `no-intent`.
  - held-by: file:src/init/__tests__/init.test.ts#"fresh template"
- **C5 (stands-alone)**: No format rule names a language, toolchain or product.

## Scenarios

- **S1 (first-plan)**: Someone runs `init`, writes a little intent and a few items, runs `check`,
  and gets either a clean report or a finding that says exactly how to fix it.
  - held-by: file:test/e2e/first-plan.test.ts#"first plan"
- **S2 (second-editor)**: A second person replaces a decision, marks the old one superseded,
  cites the new one elsewhere, and `check` passes.
  - held-by: file:test/e2e/second-editor.test.ts#"second editor"
- **S3 (agent-cites)**: An agent working in a repo with the snippet cites the items it relied on.
  - held-by: review

## Decisions

- **D1 (one-file)**: One `keyframes.md` at the repo root.
  - because: one place to look, and budgets keep it small.
- **D2 (bracket-citations)**: A citation is only the bracketed form, `[C3 (slug)]`.
  - because: bare IDs collide with ordinary words like S3 and D3.
- **D3 (file-pointers)**: `held-by:` has one pointer kind, `file:`, with optional `#"text"`.
  - because: every test, rule and config entry lives in a file, and naming tools would tie the
    format to them.
- **D4 (no-config)**: The prototype has no config file.
  - because: the pilots should show what needs configuring before we add knobs.
- **D5 (counts-not-nags)**: Unlinked and review-only items are counted, not warned.
  - because: a warning should mean "probably a mistake".
- **D6 (map-is-a-picture)**: The Map's Mermaid diagram isn't parsed in the prototype.
  - because: checking the map against the code waits on what the pilots show.
- **D7 (section-names)**: Keep Constraints and Taste. Questions hold only real questions, and
  Ideas hold statements for future consideration.
  - because: "Rules" is too vague, since principles are rules too, and an idea written down
    shouldn't read as a question someone has to answer.

## Taste

- **T1 (fixable-messages)**: Every finding says what's wrong and how to fix it, with the expected
  form.
- **T2 (quiet-when-fine)**: A clean report is short. Nothing celebrates.
- **T3 (warm-template)**: The template reads like a note from a teammate, not a form.

## Questions

- **Q1 (section-names)**: Are these the right section names?
  - resolved-by: D7
- **Q2 (unlinked-warns)**: Should an unlinked constraint warn? Decide after the pilots.
- **Q3 (map-vs-code)**: Is checking the Map against the code the next thing to build?

## Ideas

- **I1 (formatter)**: A formatter that puts the file in one canonical form, so diffs between
  editors show only real changes.
- **I2 (scoped-slice)**: Give an agent only the part of the plan that touches the files it's
  changing, once plans outgrow one read.
- **I3 (code-citations)**: Check citations in code comments and commit messages too, so they
  break loudly when the plan changes.
- **I4 (skill-form)**: Ship the snippet and a short guide to the format as an Agent Skill
  (`SKILL.md`), so an agent asked to draft a plan edit knows the grammar even in repos without
  the format docs. The snippet itself stays in `AGENTS.md`, since a skill loads only when it
  looks relevant.
- **I5 (scoped-plans)**: A plan scoped to one part or capability, such as a package or a skill's
  folder, checked the same way and citing the root plan.
- **I6 (drafting-interview)**: An agent that interviews the owner, or drafts a first plan from
  existing notes, for a person to edit. Only after the pilots, since it would muddy H1.
````

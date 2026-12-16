# Field notes from a week with keyframes

**Implementation spec** · [Issue #2](https://github.com/robmclarty/keyframes/issues/2) ·
[Project intent](../../keyframes.md)

A team put `check --strict` in its gate. Four of its constraints pointed to paid,
opt-in evaluations and one to a pull request job. All five looked the same in the
summary as checks run on every commit. Meanwhile, renaming an item could leave a
test citing its old name, and agents were reading two copies of the rules.

This spec describes changes against v0.4.2. The [prototype](../prototype.md) is
the living reference. Path matching in `context` uses the parsed paths from the
report change. See [scope and verification](#scope-and-verification) for the accepted choices.

## What a user can do

| Task | Interface | What the answer establishes |
| --- | --- | --- |
| Read a gate summary | `keyframes check` | How many items have resolving file pointers and how many rely on review |
| Match those pointers to a job | `keyframes check --json` | The repo path each pointer names |
| Find stale citations after an edit | `keyframes cite <file…>` | Whether each full citation in the selected text matches the root plan |
| Check a proposed commit message | `keyframes cite --stdin` | The same verdict for text supplied by a hook |
| Start an agent session | `keyframes context --brief --decisions` | Standing instructions and active decisions in a short form |
| See which constraints point into a directory | `keyframes context --matches public/` | IDs of constraints with pointers there |
| Review unanswered questions | `keyframes check` and `check --json` | Earliest recorded date among open questions and any owners the author supplied |
| See a word limit approaching | Runner reading `check --json` | How much room remains under the effective budget |

All commands here read the root plan. Keep the existing exact-case repo view, local
files only, deterministic ordering, and zero runtime dependencies. No command reads
the clock, invokes Git, runs checks named by pointers, or writes a log. The caller
chooses files, knows which jobs ran and decides what to deliver to an agent
[C1 (read-only-check)], [C2 (byte-identical)], [C3 (no-runtime-deps)], [D4 (no-config)].

## 1. File pointers in the report

### Text

Keep the existing item statuses. For the fifteen constraints in the issue, the
summary would read

```text
constraints   15 · 14 with resolved file pointers · 1 review only
```

If two of those fourteen also list `review`, print this instead.

```text
constraints   15 · 14 with resolved file pointers (2 also need review) · 1 review only
```

Apply the same labels to Scenarios and to Decisions with a status. Keep the current
section order, item totals, active and superseded counts, and omission of zero counts.

| Existing status | Text after the count | When it applies, in precedence order |
| --- | --- | --- |
| `broken` | `broken` | Any pointer is broken |
| `planned` | `planned` | At least one pointer is planned |
| `review` | `review only` | All pointers are review and there is at least one |
| `linked` | `with resolved file pointers` | At least one file pointer resolves and every other pointer resolves or is review |
| `unlinked` | `unlinked` | A Constraint or Scenario has no `held-by:` |

The parenthesis counts linked items with a review entry, once per item. Use
`(1 also needs review)` for one. Omit it for zero. Never count a planned or broken
item in that subset. A Decision without a status contributes only to the existing
Decision totals. Keep the existing handling of superseded Decisions and of a
`(new)` target that already resolves [D13 (held-decisions)].

### JSON

In both reports append an optional string `path` after `result` in each
`items[].held_by[]` entry. For example, the value of `held_by` for
`review, file:./test//writes.ts#"only one writer"` is

```json
[
  { "pointer": "review", "result": "review" },
  { "pointer": "file:test/writes.ts#\"only one writer\"", "result": "resolved", "path": "test/writes.ts" }
]
```

- Carry the parsed path through resolution. Keep spelling and case, normalize
  separators as the [pointer rules](../prototype.md#pointers) do, and omit the
  prefix, anchor, backticks and planned marker. Never substitute a suggested move.
- Include the declared path for a missing file, missing anchor, oversized file or
  planned target. Omit it for review, an unparseable pointer or a path rejected for
  leaving the repo. Never expose a resolved filesystem location in `path`.
- Keep the existing `status`, `pointer`, `result` and section counts. A reader can
  derive the mixed subset by testing for `status === 'linked'` and a review result.

A runner can look up each resolved path in its own job list. Group the matches by
item ID before counting. Two anchors in one test file can match the same job.
An absent match means the runner has no mapping. A job mapped to a file can still
skip a particular test. Only a runner with execution evidence can say what ran
[P4 (narrow-words)], [D3 (file-pointers)], [D5 (counts-not-nags)].

## 2. Citations outside the plan

The `cite` verb checks explicit inputs [I3 (code-citations)]. Ordinary
`check` keeps its current scope and diagnostics. Running both commands in a gate
checks the plan and the text the team chose.

```text
keyframes cite <file…>
keyframes cite --stdin
```

### Inputs and failures

1. Require one or more literal file arguments or exactly one `--stdin`. Mixing
   forms, no arguments, unknown flags, flag values or a repeated flag exit 2.
   Prefix a filename starting with a dash with `./`. There is no implicit tree walk,
   glob expansion, ignore file or Git lookup.
2. Find the plan in the working directory as `check` does. Build the same normalized
   item index, including superseded Decisions and resolved Questions and Ideas.
   A duplicate ID makes lookup ambiguous. Exit 2 and direct the reader to
   `keyframes check`. Unrelated plan findings do not affect the citation verdict.
3. Normalize file arguments as [context paths](../prototype.md#context). Require
   exact-case regular files inside the repo. Reject directories, escaping links,
   missing files and unreadable files. Deduplicate normalized names and read them
   in ascending UTF-16 code unit order. The caller may name a file with spaces.
4. Accept up to 1 MiB (1,048,576 bytes) per file or stdin stream, measured before
   decoding. Read stdin only in stdin mode and stop on the first excess byte.
   Require UTF-8 without NUL, strip an initial BOM and fold CRLF to LF. Empty input
   is valid. Use `<stdin>` as its displayed name.
5. If any input fails, discard pending findings. Print one line to stderr starting
   with `keyframes:` followed by a space, identifying the first problem and how to fix it. Leave
   stdout empty and exit 2. A partial scan cannot pass.

### Recognition and lookup

Scan raw lines, including comments, strings, inline code and fenced blocks. Reuse
the [citation grammar](../prototype.md#citations) for a bracketed ID with a slug
[D2 (bracket-citations)]. Apply the same ID and slug normalization, including NFC.
Accept recognized variants silently. Ignore bare IDs, `[C3]`, unknown item letters,
zero IDs and unclosed brackets. No match spans lines. An unreadable slug inside a
matched pair never matches an item.

Resolve each occurrence using this table from top to bottom. A slug candidate is
an item with the same normalized slug. List candidates in plan order.

| ID in plan | Slug match | Verdict and repair |
| --- | --- | --- |
| Yes | Same item | Valid, print nothing |
| Yes | Any other outcome | `stale-citation`. Show the ID's current citation and any other candidates. If the item lacks a slug, ask for one in the plan. |
| No | Exactly one candidate | `moved-citation`. Show the candidate and ask the author to confirm the intended item. |
| No | None or several | `unknown-citation`. List any candidates and ask the author to check the plan. |

A unique slug is a possible repair. It cannot establish history. For instance,
this repo's Q1 and D7 share `section-names`. Never choose between them. When an
existing ID and the written slug point to different items, show both possibilities.
Never rewrite a citation [P1 (people-own-it)], [T1 (fixable-messages)].

### Output

For a plan containing only C1 `one-writer` and C2 `no-logs`, take this input as
`test/rules.ts`.

```text
// [C1 (single-writer)]
// [C9 (no-logs)]
// [D4 (other-plan)]
```

`keyframes cite test/rules.ts` exits 1 and writes three lines to stdout.

```text
test/rules.ts:1:4  stale-citation  [C1 (single-writer)] cites C1, now [C1 (one-writer)]
test/rules.ts:2:4  moved-citation  [C9 (no-logs)] has no C9, did you mean [C2 (no-logs)]?
test/rules.ts:3:4  unknown-citation  [D4 (other-plan)] has no matching ID or slug, check keyframes.md
```

Print one line per invalid occurrence, in file order then line and column order.
Both positions start at 1. Count Unicode code points to the opening bracket, with
a tab counting as one. End each line with LF. No summary. A clean scan exits 0
with both streams empty. Stdin produces the same findings with only the name
changed. There is no `--strict` or JSON mode in this first version.

### Choosing the inputs

A gate can select files that cite a single plan. For example, a project with
rules in two files could run

```sh
keyframes check --strict && keyframes cite rules/links.ts rules/redirects.ts
```

A commit-message hook running from the root can pass the message file on stdin.

```sh
keyframes cite --stdin < "$1"
```

Use [this repo's pointer tests](../../src/repo/__tests__/repo.test.ts) as a
regression case. The real `[D13 (held-decisions)]` passes. Four occurrences of
`[C1 (one-writer)]` in examples fail against the root C1. Scanning that whole
file would therefore fail the gate. A caller can isolate examples in fixtures or
pass selected text on stdin. If this is common, reconsider file selection before
recommending a repo-wide gate.

In a separate fixture, place `[D13 (reads-through-check)]` in a build plan under
`.plumbbob/`. It should only be reported when that file is explicitly selected.
For agent instructions, replace the stock
literal `[C3 (slug)]` with `[C<n> (slug)]` in the snippet and its copies in the
guides. Existing copies need a manual edit before inclusion. The scanner has no
exception for the word `slug`. A qualifying prefix for another plan belongs with
[scoped plans](../scoped-plans.md) [D8 (grow-by-scope)].

## 3. Agent context

```text
keyframes context [path…] [--brief] [--decisions] [--matches] [--json]
```

| Option | Effect |
| --- | --- |
| `--brief` | Keep the section headings, ID, slug when present, and full item prose including continuation lines. Omit all item sub-lines. Keep the Paths section. |
| `--decisions` | Include active Decisions in plan order after Scenarios and before Taste. Include Decisions without pointers. Omit any with `superseded-by:`. |
| `--matches` | Add Constraint IDs to each path entry, alongside its existing Map parts. |
| `--json` | Use the existing context schema with the additions below. Combining it with `--brief` is a usage error. |

The three new switches take no values. They compose except as stated above.
Keep the [existing path, error and exit rules](../prototype.md#context), including
output when the plan has findings. With no new switches, preserve the existing
text byte for byte. JSON gains the shared pointer field from section 1.
No flag filters out standing rules [S4 (context-for-paths)], [D9 (log-apart)].

For `--matches`, compare a normalized input path without its trailing slash against
each Constraint's declared file paths. Match equality or a file below the input
path at a slash boundary. Thus `public` matches `public/index.html` and misses
`publicity/index.html`. Include planned and broken pointers with a usable path.
Ignore review and pointers without a path. Keep each ID once, in plan order.
No paths means no extra output. Do not change Map matching or reorder the items.

For a Constraint pointing to `public/_redirects`, the closing lines of
`keyframes context --matches public/ docs/` might read

```text
## Paths

- public/: M1 (site) · constraints: C1
- docs/: none · constraints: none
```

In JSON append `constraints` to each `paths[]` entry only for `--matches`. For
the same input the value of `paths` is

```json
[
  { "path": "public/", "parts": ["M1"], "constraints": ["C1"] },
  { "path": "docs/", "parts": [], "constraints": [] }
]
```

With `--decisions --json`, use the report's full Decision item shape. With
`--brief --decisions`, a Decision retains its text even when its reason and
pointers are omitted. Empty sections stay absent from the markdown.

### Getting the rules into a session

Update [getting started](../getting-started.md) and [the agent guide](../agents.md)
with tested session-start examples for harnesses that can inject command output.
Each example must run a pinned local CLI from the repo root, pass stdout to the
agent, keep diagnostics separate and explain how to verify the received text.
Use `keyframes context --brief --decisions` for short sessions. Keep the instruction
to read the full plan for reasons, open questions and omitted sections. Cite rules
in agent instructions instead of maintaining a second copy.

Have `init` print a pointer to the guide outside the pasteable snippet. Leave hook
installation to the user. A fresh template must still yield exactly `no-intent`
[C4 (fresh-template)]. To study agent behavior, a harness can record the IDs it
actually delivered after trimming JSON and compare them with later citations.
Citation overlap alone cannot establish compliance [S3 (agent-cites)].

## 4. Dates and owners for Questions

The first version accepts two independent optional sub-lines on Questions
[D7 (section-names)]. An author may supply either, both or neither.

```markdown
## Questions

- **Q1 (merging)**: How should two edits to the same line merge?
  - asked: 2026-12-09
  - owner: Sync team
```

| Key | Accepted value after trimming | Invalid value |
| --- | --- | --- |
| `asked` | One Gregorian calendar date in ASCII `YYYY-MM-DD`, years 0001 through 9999 | `bad-asked` error naming the expected form and a valid example |
| `owner` | Nonempty free text, preserving case and ordinary continuation lines | `bad-owner` error asking for a name or removal of the line |

Use the normal sub-line parser, duplicate-key errors and wrong-section
`key-not-allowed` warnings. An accepted key on a Question no longer raises
`unknown-key`. Validate resolved Questions too. Omit invalid values from the
reported metadata. Never consult today's date, a time zone or a directory of
people. Future dates are valid [P3 (same-answer-everywhere)].

Append valid `asked` and `owner` strings to the Question's report item. For the
section summary, retain the existing open and resolved counts. Among open items
with valid dates, count the dated items and take the minimum ISO string. Exclude
any item with `resolved-by:` from both calculations. If no open item has a valid
date, omit both additions in text and JSON. With partial coverage, show the
denominator explicitly through the open count.

```text
questions     7 · 6 open · 1 resolved · 4 dated · earliest 2026-12-09
```

The corresponding `sections.questions` value is

```json
{ "items": 7, "open": 6, "resolved": 1, "dated": 4, "earliest": "2026-12-09" }
```

Questions stay outside `context`. Ideas retain their current grammar. Leave age-based reminders to callers.

## 5. Budget guidance and early notice

Document a young plan's temporary increase in the getting-started guide. Link
to it from the starter guidance. Include a reason and a point at which a person
will review the increase [D12 (budgets-in-plan)].

```markdown
## Decisions

- **D6 (initial-budget)**: Allow 2,500 words while we collect the existing rules.
  - because: At the first release we can prune repeats and decide what belongs in a separate plan.
  - budget: words 2500
```

For the first version, document a runner example using the result of the same
`check --strict --json` invocation that supplies the gate verdict. If there is
a report, use its `words.count` and `words.budget`. Show the remaining word count
when `10 * count >= 9 * budget` and `count <= budget`. Preserve the command's
exit code, including exit 2 when there is no report. Avoid an extra warning that
would make strict mode fail early.

| Words of 2,000 | Runner message | Checker behavior from this budget alone |
| --- | --- | --- |
| 1,799 | None | Clean |
| 1,800 | 200 words left | Clean |
| 1,990 | 10 words left | Clean |
| 2,000 | 0 words left | Clean |
| 2,001 | None | Existing `over-budget` warning, exit 1 under strict mode |

The effective budget already accounts for defaults, the plan and a one-run
override. Repeat the boundary tests with each source. Leave per-section notices
and built-in thresholds for a follow-up if teams need them.

## Compatibility and acceptance

Update the [report schema](../../schema/report.schema.json) and
[context schema](../../schema/context.schema.json) with the optional fields above.
Keep both at version 1 under the existing additive policy. Extend the report's
finding-code list for the two new errors. Consumers validating these errors
against a pinned older schema will need the updated schema. The three external
citation codes appear only in `cite` output.

Before shipping each accepted change, update the relevant parts of the prototype,
format reference, CLI help and examples. Require the following evidence in
addition to a green `pnpm check`.

| Area | Acceptance test |
| --- | --- |
| Reports | Golden text and both JSON schemas cover review alone, mixed review, multiple anchors, planned and broken files, escapes, and superseded Decisions. The same tree produces the same report regardless of the runner's job schedule. |
| Citations | Exercise every lookup row, repeated slugs, a placeholder, Unicode normalization, several matches on a line, raw comments, stdin parity and path ordering. A bad second file yields exit 2 with empty stdout. Test both sides of the byte limit and an escaping link. |
| Context | Compare default text against existing fixtures. Combine switches, test the invalid combination, and cover duplicate, planned, unrelated and nested paths. Verify a hook actually supplies the expected items once. |
| Questions | Cover no metadata, owner alone, partial dates, resolved items, duplicate keys, wrong sections, empty values, 2000-02-29 and invalid 1900-02-29. Valid metadata passes strict mode on an otherwise clean plan. |
| Budgets | Run the table against the effective limit and preserve unrelated failures. |
| Whole project | Compare outputs from equivalent repo roots with LF and CRLF inputs. Verify the fresh template, existing scenarios and shipped schemas. |

## Scope and verification

The caller selects literal files or supplies stdin. Patterns and plan namespaces wait for
evidence from use. The stock snippet uses `[C<n> (slug)]` so an example cannot become a
stale citation. Path matches require `--matches` to keep existing prompts stable. Only
Questions take `asked` and `owner`. A date for an Idea has no agreed meaning yet.

The [runner test](../../test/integration/pointer-report.test.ts) maps four items to an
opt-in job and one to a pull request job. The [citation test](../../test/integration/cite.test.ts)
records four example citations in this repo's pointer tests that refer to another plan.
A separate build plan only produces a finding when selected.

The [session-start examples](../agents.md#at-session-start) were also tried with Codex CLI
0.177.4 and Claude Code 2.1.336 in temporary projects. With the hook trusted, each request to a local test endpoint
contained the sample Constraint and active Decision once each. Neither the reason nor the
plan error diagnostic appeared. This checks delivery. Agent behavior remains unmeasured.

Before closing issue #2, verify job mappings and record citation false positives on the
reporting project. The issue gives no location for that project, so that field trial
remains open. Keep age reminders and early budget notices in runners. Per-section
thresholds and built-in notices can wait for evidence that teams need them.

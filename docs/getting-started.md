# Getting started

This page takes you from a repo with no plan to one that people can read, agents work from, and
`keyframes check` keeps honest. It shows each step once, in the usual form.
[format.md](format.md) is the whole format, every finding included, and [agents.md](agents.md)
covers everything to do with agents.

## What keyframes does

Start with a file and a check.

- **`keyframes.md`** starts as a short markdown file at the root of your repo. People use it to write
  down the intent behind the project: why it exists, what must always hold, what's been decided
  and why, what's still open, and how it should feel. Intent is prose. Everything else is a list
  of short items, each with an ID and a slug such as `C1 (one-writer)`, so people and agents can
  cite them.
- **`keyframes check`** checks that file and [any plans its Map reaches](#when-it-outgrows-one-file)
  against the repo. Each finding includes a fix. The answer is the same on every machine.

The file gives agents and new people the context the code can't. The check tells you when the
plan has lost track of the repo, so it stays worth reading.

| `check` verifies | `check` doesn't |
| --- | --- |
| The file's structure: sections, items, IDs, slugs and sub-lines | Run your tests, or say whether they pass |
| Every citation in the plan names an item that exists, by its current slug | Judge whether the prose is true, clear or wise |
| Every file a `held-by:` line points at exists, and holds the text it quotes | Compare the code with the intent |
| Every Map path exists, as the file or directory it claims, in exact case | Notice code that no Map part claims |
| The plan stays within its budgets | Write, fetch or start anything |

“With resolved file pointers” means the files and any quoted text exist. When all file
pointers resolve and an item also lists `review`, the summary counts that item once and
adds “also needs review” in parentheses. “Review only” means a person checks
the whole item. Only your runner knows what ran. [Match paths to jobs](agents.md#for-harness-authors)
using the JSON report.

keyframes isn't a spec for every feature, a project tracker, a code generator or a judge of prose.
Tasks, tickets and feature specs belong elsewhere. The plan holds what stays true while they come
and go.

## Before you start

You need Node 24 or later. There's nothing to install, since `npx` fetches keyframes when it runs:

```sh
npx @robmclarty/keyframes --help
```

In a pnpm project, run `pnpm dlx @robmclarty/keyframes --help` instead. Recent versions of
`pnpm init` add a `devEngines` entry to `package.json` that makes `npx` stop with
`EBADDEVENGINES`.

To pin the version a repo uses, so that everyone and CI get the same answer from the same files,
add keyframes as an exact dev dependency and commit your lockfile:

```sh
npm install --save-dev --save-exact @robmclarty/keyframes   # npm
pnpm add --save-dev --save-exact @robmclarty/keyframes      # pnpm
```

The rest of this page writes `keyframes` for short. Type the form that fits your repo in its place:

| Repo | Not installed | Installed |
| --- | --- | --- |
| npm, or no `package.json` | `npx @robmclarty/keyframes` | `npx @robmclarty/keyframes` |
| pnpm | `pnpm dlx @robmclarty/keyframes` | `pnpm exec keyframes` |

For the hook and gate examples below, pick a build whose `--help`
lists `cite` and `context --brief`. Check your local installation from the repo root with
`node ./node_modules/@robmclarty/keyframes/bin/keyframes.js --help`.

The scoped examples require v0.5.0 or later. Earlier versions read only the root plan, so the root
check passes even when a part's plan is broken. `keyframes --version` says which you have. Current
versions of pnpm skip releases less than a day old by default, so just after a release they can
pick the one before.

## Start the file

```sh
cd path/to/your-repo
keyframes init
```

`init` writes a starter `keyframes.md` at the root, titled with the directory's name. Every
section is there, each with a note and an example inside an HTML comment, so none of it counts
yet. It never overwrites a plan that's already there.

For a standalone project it points to this guide for [session hooks](#start-each-session-with-the-rules) and
[temporary budgets](#give-a-young-plan-room). It prints a short snippet to paste when you
[tell your agents](#tell-your-agents), and [agents.md](agents.md) carries it too.

Run `keyframes check`. On the fresh file it finds one thing: a `no-intent` warning, because
Intent is empty. That's your first prompt.

## Write the Intent

Intent is prose. Write it the way you'd explain the project to a new teammate, in a paragraph or
three, covering:

- why it exists, and who it's for;
- what good looks like, in terms you'd notice;
- what it deliberately isn't.

The last is easy to skip and worth writing: it's what stops a well-meaning teammate, or agent,
from growing the project into something else.

<!-- check: clean -->

```markdown
# inkwell

## Intent

Inkwell keeps one person's notes in step between a phone and a laptop, for someone who writes on
planes. Good looks like an edit that's never lost, even after a week offline. It isn't a team
wiki or a publishing tool.
```

## Add the items that matter most

You don't need every section, and you don't need many items. Start with what someone new, or an
agent, would get wrong without being told. In most projects that's:

- **two or three Constraints**: what must always be true, so that breaking it is a bug;
- **the Decisions people keep reopening**, each with a `because:` line;
- **the open Questions**, so nobody settles one by accident.

<!-- check: no-intent -->

```markdown
## Constraints

- **C1 (one-writer)**: Only the sync worker writes to the database.
  - because: two writers made the replay disagree with the live state.

## Decisions

- **D1 (sqlite)**: Each device keeps its notes in one SQLite file, which only the sync worker
  writes, per [C1 (one-writer)].
  - because: one file is easy to back up and to reason about.

## Questions

- **Q1 (merging)**: How should two edits to the same line merge?
  - asked: 2026-12-09
  - owner: Sync team
```

- **The ID**, `C1`, is the section's letter and a number. Never reuse a number in the same
  section of the same plan, even after deleting its item. A new plan has its own IDs.
- **The slug**, `one-writer`, is a short name in lowercase words joined by hyphens.
- **Sub-lines** sit two spaces in, written `- key: value`. `because:` goes on any item, and
  [format.md](format.md#items) lists the rest.
- **Questions** can have a date, an owner, both or neither. `asked:` takes a calendar
  date in `YYYY-MM-DD` form. `owner:` takes a name or other text. The report shows the
  earliest recorded date among open Questions. It never checks today's date.
- **A citation** is an ID and slug in brackets, `[C1 (one-writer)]`. Cite items anywhere in the
  plan, and in commit messages and summaries. Rename a slug, and `check` lists every citation in
  the plan that still uses the old one.

When you're not sure where something goes, ask what it is:

| If it's | Put it in |
| --- | --- |
| Something that must always be true, so that breaking it is a bug | Constraints |
| A journey through the system that has to keep working | Scenarios |
| A choice between options that's been made | Decisions, with a `because:` |
| A value that settles judgment calls nothing else covers | Principles |
| How it should look, read or feel | Taste |
| One of the main parts, and where it lives | Map |
| Something nobody has decided yet | Questions |
| A possibility worth considering someday, not agreed | Ideas |

Agents treat each section differently, so the choice matters. A Constraint makes an agent stop
and ask, a Decision is settled, a Question waits for a person, and an Idea isn't built until
someone asks for it. [format.md](format.md#sections) has the full table.

## Point at the repo

Two kinds of sub-line tie the plan to files, and `check` follows both into the repo.

**`held-by:` says what holds a Constraint, a Scenario or a Decision.** Point at the test, lint
rule or config entry that enforces it, and quote a name from inside that file, so the plan notices
when it's renamed or deleted:

<!-- check: no-intent -->

```markdown
## Constraints

- **C1 (one-writer)**: Only the sync worker writes to the database.
  - because: two writers made the replay disagree with the live state.
  - held-by: file:test/writes.test.ts#"only the sync worker writes"
- **C2 (no-text-in-logs)**: Logs never hold a note's text.
  - held-by: file:test/logs.test.ts (new)
- **C3 (small-payloads)**: A sync payload stays under 64 KiB.
  - held-by: review
```

- **`(new)`** marks a pointer whose target you haven't written yet. It's counted as `planned`, not
  an error, and once the file exists `check` says the marker can go.
- **`review`** means a person checks it. That's honest, and it's fine for plenty of constraints.
- **No `held-by:` at all** is fine too. `check` counts the item as `unlinked` and doesn't warn,
  since most constraints start that way.

**`paths:` says where a Map part lives.** Keep the Map to the main parts, seven or fewer, so
someone new can find their way and an agent knows where new code goes:

<!-- check: no-intent -->

```markdown
## Map

- **M1 (sync)**: The sync worker, the only part that writes notes.
  - paths: src/sync/
- **M2 (api)**: The HTTP API the phone talks to.
  - paths: src/api/handler.ts
```

Paths start at the plan's directory and use `/`. A directory ends in `/`. Names match with exact
case on every OS, so a path that works on your laptop works in CI. [format.md](format.md#pointers)
has the details of both kinds of sub-line.

## Run the check

Here's the whole plan so far. The template's comments and its empty sections are left out here.
If you leave them in, the empty sections show as zeros in the counts.

<!-- check: clean -->

```markdown
# inkwell

## Intent

Inkwell keeps one person's notes in step between a phone and a laptop, for someone who writes on
planes. Good looks like an edit that's never lost, even after a week offline. It isn't a team
wiki or a publishing tool.

## Map

- **M1 (sync)**: The sync worker, the only part that writes notes.
  - paths: src/sync/
- **M2 (api)**: The HTTP API the phone talks to.
  - paths: src/api/handler.ts

## Constraints

- **C1 (one-writer)**: Only the sync worker writes to the database.
  - because: two writers made the replay disagree with the live state.
  - held-by: file:test/writes.test.ts#"only the sync worker writes"
- **C2 (no-text-in-logs)**: Logs never hold a note's text.
  - held-by: file:test/logs.test.ts (new)
- **C3 (small-payloads)**: A sync payload stays under 64 KiB.
  - held-by: review

## Decisions

- **D1 (sqlite)**: Each device keeps its notes in one SQLite file, which only the sync worker
  writes, per [C1 (one-writer)].
  - because: one file is easy to back up and to reason about.

## Questions

- **Q1 (merging)**: How should two edits to the same line merge?
  - asked: 2026-12-09
  - owner: Sync team
```

`keyframes check` prints:

```text
keyframes.md

intent        yes
map           2 parts · 2 paths
constraints   3 · 1 with resolved file pointers · 1 planned · 1 review only
decisions     1 · 1 active
questions     1 · 1 open · 1 dated · earliest 2026-12-09
words         190 of 2000

no findings
```

The counts come first: each section, what its items add up to, and the words against the budget.
Findings follow, if there are any. Each names its line, how much it matters, a code that never
changes, and a message that says how to fix it.

| Exit code | Means |
| --- | --- |
| 0 | No errors. Warnings and notes are allowed. |
| 1 | Errors, or any warning under `--strict` |
| 2 | No verdict: no plan, an unreadable one, a bad flag or directory, or an unexpected error |

Once a plan is clean, `--strict` keeps it that way, since warnings fail the run too. Notes never
fail a run. A note means `check` read a variant of a form fine, and it shows the usual form.

## Tell your agents

Agents learn about the plan from the snippet `init` printed. Paste it into the file your agents
already read at the start of a session: `AGENTS.md` for most agents, or `CLAUDE.md` for Claude
Code, which can pull in `AGENTS.md` with a line `@AGENTS.md`. [agents.md](agents.md#where-it-goes)
lists more, and shows the snippet in full. It's the same in every repo.

The snippet gives the agent five instructions.

- Read the root and each mapped plan above the files it changes.
- Stop and ask before crossing a Constraint, and leave Decisions, Questions and Ideas for
  people to change, settle or take up.
- Cite the items it relied on in its summary or commit message.
- Propose plan changes for approval, except to fix pointers to targets it moves or renames.
- Run `keyframes check` after changing anything a plan points at.

The snippet is guidance, and an agent can ignore it. Citations are how you see it working:

```text
fix(sync): batch the worker's writes

Writes still go only through the sync worker, per [C1 (one-writer)].
```

If an agent's work touches a constraint and its summary cites nothing, check that the snippet is
in a file that agent actually reads.

### Start each session with the rules

Cite the plan in agent instructions so you have one copy of each rule to maintain.
To give agents the rules directly, [pin the local CLI](#before-you-start) and launch
from the repo root. Merge this entry once into the project's `.codex/hooks.json` for
[Codex](https://developers.openai.com/codex/hooks) or `.claude/settings.json` for
[Claude Code](https://code.claude.com/docs/en/hooks). Review and approve the hook in
your harness. `init` leaves installation to you.

```json
{
  "hooks": {
    "SessionStart": [{
      "matcher": "startup",
      "hooks": [{
        "type": "command",
        "command": "node ./node_modules/@robmclarty/keyframes/bin/keyframes.js context --brief --decisions"
      }]
    }]
  }
}
```

Both harnesses add the command's stdout to a new session. Leave stderr separate for
diagnostics. Run the command by hand, then start a fresh session. Before the agent
reads files, have it quote the injected items and compare them with stdout. In the
example above each item starts one bullet. D1 also cites C1 in its prose. Keep the
instruction to read the full plan for reasons, open Questions and omitted sections. See the
[agent guide](agents.md#at-session-start) for more options.

At the root the hook includes only shared instructions. Once you know the files
you'll change, ask for their context with `keyframes context src/sync/worker.ts --decisions`.
It includes every applicable plan. Pass several paths together to get each plan once.

## Keep it in step

A plan is worth reading only while it's true. `check` can't tell you whether it's true, but it
can tell you when it has lost track of the repo.

### Run it where changes land

- **After any edit to the plan**, by anyone.
- **After renaming or moving anything the plan points at**, such as a test that holds a
  constraint.
- **In CI**, so a change that breaks a pointer fails before it merges:

  ```sh
  npx @robmclarty/keyframes check --strict
  ```

  Pin the version there, as [Before you start](#before-you-start) says, so CI and your machine
  give the same answer. Where pnpm pins it, run `pnpm exec keyframes check --strict`.

### Check citations outside the plan

From the root, name only files whose citations should resolve from there. For the example above,
you might put `[C1 (one-writer)]` in a test comment and check it alongside agent instructions.

```sh
keyframes check --strict && keyframes cite AGENTS.md test/writes.test.ts
```

A `commit-msg` hook can check the proposed message from the root with the pinned local CLI.

```sh
node ./node_modules/@robmclarty/keyframes/bin/keyframes.js cite --stdin < "$1"
```

`cite` reads raw text, including code and examples. Keep fixtures and other plans out
of the input list. For mixed text, pass only the relevant part on stdin. Each input
must be UTF-8 text without NUL, at most 1 MiB. A clean run is silent and exits 0.
Findings go to stdout and exit 1. An input problem goes to stderr and exits 2,
with no partial findings. See [agent citations](agents.md#checking-agent-citations)
for how to review suggestions.

`cite` uses the plan in your working directory even when a selected file sits inside a
different part. The same rule applies to stdin. In the [split below](#when-it-outgrows-one-file),
use `[sync/C1 (ordered)]` at the root for the sync worker's local C1. For text checked from several
places, `[/sync/C1 (ordered)]` always starts from the root Map.

### When check finds something

Say an agent tidies a test's name from "the worker is the only writer" to "only the sync worker
writes", and nobody touches the plan:

<!-- check: broken-pointer -->

```markdown
# inkwell

## Intent

Inkwell keeps one person's notes in step between a phone and a laptop.

## Constraints

- **C1 (one-writer)**: Only the sync worker writes to the database.
  - held-by: file:test/writes.test.ts#"the worker is the only writer"
```

```text
keyframes.md

intent        yes
constraints   1 · 1 broken
words         38 of 2000

keyframes.md:10  error  broken-pointer  file:test/writes.test.ts#"the worker is the only writer" doesn't contain that text; fix it, or add "(new)" if it's planned

1 error
```

The plan and the repo no longer agree, and a person decides which one is wrong:

- **The plan is stale.** The test still holds the constraint under its new name, so update the
  quoted text.
- **The code is wrong.** The change removed what held the constraint, so put it back.
- **The check isn't there yet.** Mark the pointer `(new)` until it is, or hold the item by
  `review` meanwhile.

There's always a legitimate way through. If the constraint itself no longer holds, that's a
change to the plan, and a person makes it.

### Change the plan

- **Add an item** with a number no item has used.
- **Replace a decision** by adding the new one and marking the old one `superseded-by: D2`. Keep
  the old one, so citations to it still resolve.
- **Settle a question or an idea** by recording a decision, and marking it `resolved-by: D3`.
- **Rename a slug** on the item, then run `check` for citations in the plan and
  [`cite`](#check-citations-outside-the-plan) for selected files.

The longer history, of how decisions changed and the debates behind them, belongs in a log
outside the plan, since the plan holds what's in force. [format.md](format.md#changing-the-plan)
has more.

## Using it well

- **Write the why.** A Decision without `because:` is a rule nobody can weigh when circumstances
  change, and `check` warns about one.
- **Keep it short.** Someone new should be able to read it in ten minutes. `check` warns past the
  [budgets](format.md#budgets): 2000 words for the file, 60 for an item, and a dozen or fewer
  items in most sections.
- **Keep constraints few and firm.** An agent honours a handful of standing rules better than a
  hundred.
- **Write only what's true now.** If the code already breaks something you'd like to be a
  constraint, it isn't one yet. Fix the code first, or write it as a Question.
- **People own it.** An agent can draft items, or a whole first plan from your README and notes,
  but a person reads and accepts every line. That's what makes the file worth trusting.

### In a project that already exists

You don't have to write it all at once. Good places to look:

- **Intent**: the opening of the README, and what you'd tell a new teammate on their first day.
- **Map**: the top-level directories. Name the main parts, not every folder.
- **Constraints**: the tests and lint rules that already enforce a rule, so you can point at
  them, and the corrections you've made in review more than once.
- **Decisions**: the choices people keep asking about.
- **Questions**: the arguments that are still open.

### Give a young plan room

While gathering existing rules, record a temporary increase and when someone will
review it. At that point, remove repeats, split out any independent parts and
supersede the Decision if the extra room is no longer needed.

<!-- check: no-intent -->

```markdown
## Decisions

- **D6 (initial-budget)**: Allow 2,500 words while we collect the existing rules.
  - because: At the first release we can prune repeats and decide what needs its own plan.
  - budget: words 2500
```

### See the word limit coming

A runner can give notice from 90% through the limit without adding a warning to
`--strict`. Save this as `gate.mjs` and run `node gate.mjs` from the root with the
pinned CLI installed. The one check supplies both the report and the exit code.

```js
import { spawn } from 'node:child_process';

const cli = './node_modules/@robmclarty/keyframes/bin/keyframes.js';
const args = [cli, 'check', '--strict', '--json', ...process.argv.slice(2)];
const check = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'] });
let report = '';
check.stdout.setEncoding('utf8').on('data', chunk => { report += chunk; });
check.on('error', error => console.error(error.message));
check.on('close', code => {
  process.exitCode = code === 0 || code === 1 ? code : 2;
  if (!report) return;
  process.stdout.write(report);
  const root = JSON.parse(report);
  for (const plan of [root, ...(root.parts ?? [])]) {
    const { count, budget } = plan.words;
    if (10 * count >= 9 * budget && count <= budget) {
      const label = root.parts ? `${plan.plan}: ` : '';
      console.error(`${label}${budget - count} words left`);
    }
  }
});
```

At the default 2,000 words, stderr shows `200 words left` at 1,800, `10 words left`
at 1,990 and `0 words left` at 2,000. At 1,799 there's no notice. At 2,001 the
usual `over-budget` warning fails the strict check. Other failures still count,
including exit 2 with no report. The same calculation uses a plan's limit or a
one-run override such as `node gate.mjs --budget=words:2100`.

### When it outgrows one file

A plan that outgrows its budgets splits by scope, as this repo's own
[`keyframes.md`](../keyframes.md) decides. The root plan keeps the core that holds everywhere. A
part with reason to stand alone, such as a deep module, gets its own `keyframes.md` beside its
code, which says why it stands alone and adds to the root without overriding it.

The budgets are defaults, though. If a split isn't worth it yet, say so in the plan, with a
Decision that adjusts the [budget](format.md#adjusting-a-budget):

<!-- check: no-intent -->

```markdown
## Decisions

- **D12 (eight-parts)**: The Map holds eight parts.
  - because: sync earned a part of its own, and a split isn't worth it yet.
  - budget: map 8
```

The report names each adjustment and the Decision that made it. That Decision changes only
its own plan. `check --budget=map:8` adjusts every checked plan for one run. Each plan also
has a `depth` budget of two plans above it. A deeper split warns so you can consider moving
the plan up a level or adjusting its budget.

#### Give Inkwell's sync worker a plan

Start with [Inkwell's full root plan](inkwell_keyframes.md). Its Map already gives the sync
worker a name, `M3 (sync)`, and a directory, `src/sync/`. Only the worker writes to the store.
That rule matters to everyone who could write to it, so keep C1 at the root. Put the
worker's ordering rules and retry policy into its directory.

Run `keyframes init src/sync` from the root. It names M3 and the plan that reaches it.
If a plan above has no part reaching your directory, `init` can suggest a Map entry for
you to review and add.
It leaves your other plans untouched.

Put the following plan in `src/sync/keyframes.md`. It assumes two subdirectories, `queue/`
and `apply/`, and a local `test/order.test.ts` containing the words `in order`. If you're
still writing the test, add `(new)` after the pointer.

<!-- check: scoped -->

```markdown
# sync

## Intent

The sync worker is the only part of inkwell that writes the store [C1 (one-writer)] and the
only part that talks to the relay [C2 (relay-is-blind)]. It stands alone because its rules are
about ordering and retries, which matter to nobody outside this directory.

## Principles

- **P1 (log-wins)**: When the live state and the replayed log disagree, the log wins.
  - because: the log is what every other device has already seen.

## Map

- **M1 (queue)**: Changes waiting to go out, in the order they were made.
  - paths: queue/
- **M2 (apply)**: Applying changes that arrive to the store.
  - paths: apply/

## Constraints

- **C1 (ordered)**: Changes from one device apply in the order they were made.
  - held-by: file:test/order.test.ts#"in order"
- **C2 (idempotent)**: Applying the same change twice changes nothing.
  - held-by: review

## Decisions

- **D1 (retry-backoff)**: A failed send waits twice as long each time, up to a minute, per
  [P3 (boring-tech)].
  - because: the relay fell over when every device retried at once.

## Questions

- **Q1 (batching)**: Should small changes share one payload, under [C5 (small-payloads)]?
```

The worker has its own C1. The slug in `[C1 (one-writer)]` still leads to the root's C1.
Inside the root plan, cite the worker's C1 as `[sync/C1 (ordered)]`. Review citations
when moving an item, update its local file pointers, then remove its old copy. If it
needs a pointer outside the part's directory, reconsider where the item belongs.

Run these commands from the root.

```sh
keyframes check --strict
keyframes check src/sync --strict
keyframes context src/sync/worker.ts --brief --decisions
keyframes context src/sync/test/ --matches --json
```

The first check reports two plans, 715 and 189 words, with no findings. The second
checks only the sync subtree. It shows `../../keyframes.md` as its parent and uses it
for lookup. To catch a broken pointer in a sibling, check that sibling or run the root check.

The worker's context includes `[/C1 (one-writer)]` and `[/sync/C1 (ordered)]`. In the
JSON example, only sync's C1 points into `src/sync/test/`. The other standing instructions
still appear. [Update context readers](agents.md#for-harness-authors) to handle version 2
before adopting multiple plans.

If a plan is missing from the report, check the Map. A directory path must lead
directly to it and end in `/`. Give each planned scope its own Map item and a
distinct slug. The checker warns about nearby stray plans but can miss deeper ones.

## Where next

- [format.md](format.md) is the whole format: every section, sub-line, variant, budget and
  finding.
- [agents.md](agents.md) has the snippet, where it goes for each agent, and the JSON report for
  [harness authors](agents.md#for-harness-authors).
- [`keyframes.md`](../keyframes.md) is keyframes' own plan, checked with `--strict` on every
  change, so it's a worked example.

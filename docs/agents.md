# Keyframes for agents

Paste this snippet into the file your agents already read. `keyframes init` prints it when
starting a standalone project. One copy at the root covers every mapped part.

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

The snippet is guidance, and an agent can ignore it. It names no agent or harness, so it works with
any agent that reads instructions from a file. It runs the check with `npx` or `pnpm dlx`, which
fetch keyframes when the repo doesn't install it, so the check needs only Node 24 or later.
`pnpm dlx` ignores the version a repo pins. If yours [pins one](getting-started.md#before-you-start)
with pnpm, change that command to `pnpm exec keyframes check`.

## Where it goes

Paste it into whichever file your agents read at the start of a session. These are some common
ones, as examples rather than integrations. Agents change what they read, so their own docs have
the final word.

| Agent | Where the snippet goes |
| --- | --- |
| Codex, Cursor, Amp, and many others | `AGENTS.md` at the repo root |
| Claude Code | `CLAUDE.md`, or a line `@AGENTS.md` in it that pulls in `AGENTS.md` |
| Gemini CLI | `GEMINI.md` |
| GitHub Copilot | `.github/copilot-instructions.md` |
| Aider | A conventions file you load with `--read`, such as `CONVENTIONS.md` |

With several agents in one repo, paste it once into `AGENTS.md`, and point the other files at it.

## What it asks of agents

- **Read from the root down.** For a change to `src/sync/worker.ts`, start with the root
  plan, then read any mapped plans in `src/` and `src/sync/`. A local Constraint adds
  a requirement inside its directory. It can never waive a shared one. Use the
  [section guide](format.md#sections) to distinguish settled Decisions from open Questions.
- **Cite the items they relied on**, the way the plan cites them, in their summary or commit
  message:

  ```text
  fix(sync): batch the worker's writes

  Writes still go only through the sync worker, per [C1 (one-writer)].
  Each device's edits still apply in order, per [sync/C1 (ordered)].
  ```

- **Leave intent to people.** An agent proposes a change when the plan looks wrong
  or incomplete, and a person decides. When an agent moves a target, it updates the
  affected `paths:` and `held-by:` lines in any plan and reports that edit.
- **Run `npx @robmclarty/keyframes check`**, or its pnpm form, after changing anything the plan
  points at, such as a test that holds a constraint.

## At session start

Use citations in agent instructions to keep each rule in one place. To supply the rules
at startup, [pin the CLI locally](getting-started.md#before-you-start) and launch from
the repo root. Merge this into `.codex/hooks.json` for
[Codex](https://developers.openai.com/codex/hooks) or `.claude/settings.json` for
[Claude Code](https://code.claude.com/docs/en/hooks). Register it once per harness,
review the command and trust it in the project. In Codex, check `/hooks` for pending reviews.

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

The harness adds plain stdout to a new session. Keep stderr separate, since a plan with
errors still prints context and sends a diagnostic to stderr. Compare the command's
stdout with the received text in a fresh session. Before reading files, ask the agent to
quote an item from each section and check that each was supplied once. Check for duplicate
hook registrations or trimming if they differ.

`--brief` keeps the full item text and omits sub-lines. `--decisions` includes active
Decisions, even those without pointers. Keep the instruction to read the full plan for
reasons, open Questions and omitted sections.

Without paths the root hook supplies only the root's standing instructions. From a
part, a pathless `context` includes the chain down to that part. Once the task is
known, run `keyframes context src/sync/worker.ts docs/ --decisions` from the root.
This includes the shared instructions again. When assembling a single prompt, use
that result once. A directory such as `src/` can select several parts. Keep each
scope heading with its instructions so an agent knows which files they apply to.

## Checking agent citations

Before adding an existing instruction file to a [citation gate](getting-started.md#check-citations-outside-the-plan),
replace the old literal `[C3 (slug)]` by hand with the snippet's `[C<n> (slug)]`.
A numeric ID makes even a placeholder a candidate for checking. Agents should cite
real items by their current ID and slug. For example, in a repo with C1 named
`one-writer`, this passes.

```sh
printf '%s\n' 'Keep writes in the worker, per [C1 (one-writer)].' | keyframes cite --stdin
```

For both files and stdin, `cite` starts in the working directory's plan. Selecting
`src/sync/test/order.test.ts` from the root does not switch to the sync plan.
In the [Inkwell split](getting-started.md#when-it-outgrows-one-file), the test
can cite `[sync/C1 (ordered)]` for a gate at the root. If some readers start in
a part, use `[/sync/C1 (ordered)]` and `[/C1 (one-writer)]` to make both targets
explicit. A leading slash follows names from the root Map, independent of nearer
items or part names. Multi-plan context uses this form for item labels in named scopes.
Citations inside prose and `because:` lines keep their original meaning in the
displayed plan. Use the qualified labels when citing those items in a shared summary.

A `stale-citation` names an existing ID with the wrong slug. A `moved-citation`
suggests one item with that slug under another ID. An `unknown-citation` can mean
the part name leads to no single plan, or the ID is missing and the slug matches
zero or several items. Read the candidates and confirm the intended item before
editing. A matching slug alone can't establish a move.

## For harness authors

When an independent checkout sits under a directory in another project's Map,
pass `--isolated` to both `check` and `context` at the checkout root. Neither command
looks for plans above that directory. For parts of one project, keep the default so
their enclosing instructions and citations still apply.

`keyframes check --json` keeps [report version 1](../schema/report.schema.json).
The top-level items, findings and counts describe the invocation plan. In a scoped
run, iterate that plan and the flat `parts` array for the checked subtree. Use
`total` when present for the full verdict, or preserve the command's exit code.
A part check reads ancestors for lookup and leaves their findings out of that total.
Refresh pinned schemas for the added finding codes and the `depth` budget.

For an agent prompt, run `keyframes context --json` with the paths a task touches.
Check `schema_version` before assembling text. Both shapes appear in
[`schema/context.schema.json`](../schema/context.schema.json).

| Context version | How to assemble the prompt |
| --- | --- |
| 1, one selected plan | Read `items`, `paths` and `parts` as before. Here `parts` holds Map items. |
| 2, multiple plans | Keep the invocation `plan` and normalized `paths`. Read every entry in `scopes` in order, starting with the root. Each has its own `plan`, items, path associations, Map parts and counts. |

In v2, each scope's `paths` shows which arguments selected it. Keep the scope's
directory with its items and use its `part` name when available to qualify citations.
Keep both C1s even when they share a slug. Use the plan path and ID together for
identity. If a reader only understands v1, update it before splitting or request
markdown instead. Reject unknown versions to avoid dropping instructions.

The [context command](prototype.md#context) includes all standing items, even with
findings. Top-level `errors` and `warnings` sum findings across the selected plans. Errors also
produce one stderr line. The exit code stays 0 unless a usage or read problem
prevents output, in which case it is 2.

For active Decisions in JSON, add `--decisions`. Use `--brief` only with markdown.
Try `keyframes context --matches test/ --json` to add `paths[].constraints` beside the
Map parts in each selected scope. These IDs name Constraints with a declared file at or below the path,
including planned and broken pointers with usable paths. All standing items still print.

To compare the plans with a job list, take each `items[].held_by[]` entry whose
`result` is `resolved`. Join its normalized `path` to the declaring plan's directory
before looking it up. For `src/sync/keyframes.md`, the local `test/order.test.ts`
means `src/sync/test/order.test.ts` from the root. Count each plan and ID pair once
per job, even when two anchors name the same test file.
A missing match means the runner has no mapping. Even a mapped job may skip the test.
Use the runner's execution records to tell what ran.

To study agent behavior, record which plans and IDs the harness actually delivered
after any trimming. Compare those with later citations. Overlap alone can't tell whether
the agent followed a rule.

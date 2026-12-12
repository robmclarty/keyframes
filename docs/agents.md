# Keyframes for agents

Agents learn about `keyframes.md` from a short snippet that you paste into the file they already
read. `keyframes init` prints it after it writes a starter plan, and it's the same in every repo:

```markdown
## Keyframes

This project's intent is in `keyframes.md`. Read it before you change code.

- **Constraints (C)** must always hold. If a change would break one, stop and ask.
- **Scenarios (S)** must keep working.
- **Decisions (D)** are settled. Don't reverse one without asking.
- **Questions (Q)** are open. Raise them; don't settle them on your own.
- **Ideas (I)** aren't agreed yet. Don't build one unless a person asks.
- **Principles (P)** decide judgment calls the plan doesn't cover.
- **Taste (T)** is preference. Follow it unless you have a reason, and say what the reason was.
- **Map (M)** says where things live. Put new code in the part it belongs to.
- When your work relies on an item, cite it as `[C3 (slug)]` in your summary or commit message.
- Don't edit `keyframes.md` unless a person asks you to. If it looks wrong or incomplete, say so
  and propose the change.
- The one exception: when you move or rename what a `held-by:` or `paths:` line points at, update
  that line to match, and say that you did.
- After changing anything the plan points at, run `npx @robmclarty/keyframes check`.
```

The snippet is guidance, and an agent can ignore it. It names no agent or harness, so it works with
any agent that reads instructions from a file. It runs the check with `npx`, which fetches
keyframes when the repo doesn't install it, so the check needs only Node 24 or later.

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

- **Read the plan first**, and treat each section the way the
  [format's table](format.md#sections) says: a Constraint is a hard limit, a Decision is settled,
  a Question is open, an Idea isn't agreed.
- **Cite the items they relied on**, the way the plan cites them, in their summary or commit
  message:

  ```text
  fix(sync): batch the worker's writes

  Writes still go only through the sync worker, per [C1 (one-writer)].
  ```

- **Leave the plan to people.** An agent proposes a change to `keyframes.md` when it looks wrong
  or incomplete, and a person decides.
- **Run `npx @robmclarty/keyframes check`** after changing anything the plan points at, such as a
  test that holds a constraint.

## For harness authors

`keyframes check --json` prints the whole plan as one JSON object: every item with its text, its
sub-lines and what each pointer and path resolved to, beside the counts and findings. Its shape is
[`schema/report.schema.json`](../schema/report.schema.json). A harness can hand an agent just the
items that touch its work, without parsing markdown, and keyframes needs to know nothing about the
harness.

For a context pack, the call is `keyframes context --json` with the paths a task touches, run from
the repo root: `keyframes context src/sync/worker.ts docs/ --json`. It prints the plan's
Principles, Constraints, Scenarios and Taste, in that order, each item exactly as the report
carries it, and for each path the Map parts it meets, so the harness picks no sections itself.
Every item prints, with no cap, so a harness that needs to cut cuts from the bottom: Taste first,
Constraints last. Its shape is [`schema/context.schema.json`](../schema/context.schema.json), and
the spec's [context](prototype.md#context) section says how paths meet parts. A plan with findings
still prints and exits 0, and the JSON's `errors` and `warnings` say whether to trust it.

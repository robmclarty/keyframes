# keyframes

*People set the keyframes. Everyone who works on the project, human or agent, works from them.*

## What is this?

In animation, the keyframes are the poses that define a motion, and everything between them is
drawn to fit. Every project has keyframes of its own: why it exists, what matters, what must
always hold, and how it should feel. They usually live in people's heads, chat threads and stale
READMEs, where new people piece them together slowly and agents never see them at all.

keyframes starts with one short markdown file, `keyframes.md`, where people write that intent
down. Keep shared rules at the root. When one part needs more detail, give it a plan of its
own beside its code. The root Map leads people and agents to each part, and a small CLI checks
the plans together.

It sits beside the files agents already read. `AGENTS.md` says how to work in a repo: setup,
commands, style. A skill's `SKILL.md` says how to do one kind of task. `keyframes.md` says why
the project exists, what must hold and how it should feel, as items with IDs that people and
agents cite, and a short snippet in `AGENTS.md` points agents to it.

## What goes in it

| Section | What it holds |
| --- | --- |
| **Intent** | Why this exists, who it's for, what good looks like, and what it isn't |
| **Principles** | The values that settle judgment calls |
| **Map** | The main parts, and where each one lives |
| **Constraints** | What must always be true |
| **Scenarios** | The journeys the system must support |
| **Decisions** | Choices made, and why |
| **Taste** | How it should look, read and feel |
| **Questions** | Questions that still need an answer, optionally dated and assigned |
| **Ideas** | Things worth considering someday |

Intent is prose. Everything else is a list of short items, each with an ID and a slug that other
items cite, as in `[C3 (one-writer)]`:

```markdown
- **C3 (one-writer)**: Only the sync worker writes to the database.
  - because: two writers made the replay disagree with the live state.
  - held-by: file:test/writes.test.ts#"only the sync worker writes"
```

## Install

You need Node 24 or later. To try keyframes without installing it, run
`npx @robmclarty/keyframes --help`, or `pnpm dlx @robmclarty/keyframes --help` in a pnpm project.
Recent versions of `pnpm init` create projects where `npx` stops with `EBADDEVENGINES`.

To install it, add an exact dev dependency, so that everyone and CI run the same version. Then
start your plan:

```sh
# npm
npm install --save-dev --save-exact @robmclarty/keyframes
npx @robmclarty/keyframes init

# pnpm
pnpm add --save-dev --save-exact @robmclarty/keyframes
pnpm exec keyframes init
```

The rest of this page writes `keyframes` for short.

## How it works

- **People own it.** Start with `keyframes init`. An agent can propose edits and a person
  decides what the plan says.
- **Agents read it.** A short snippet in `AGENTS.md`, or whatever file your agents read, tells
  them to read the plan before changing code, to stop before crossing a constraint, to leave
  questions and ideas to people, and to cite the items they relied on.
- **`keyframes check`** follows the Map and checks structure, citations and file pointers.
  A resolved file pointer means the file and any quoted text exist. Your runner knows which
  tests ran. Use `check --json` to match pointer paths to its jobs.
- **`keyframes cite`** checks full citations in [files you choose](docs/getting-started.md#check-citations-outside-the-plan)
  or on stdin, including comments and commit messages.
- **`keyframes context`** prints each applicable plan's Principles, Constraints, Scenarios
  and Taste with the Map parts each path meets. Try `keyframes context --brief --decisions` in a
  [session hook](docs/agents.md#at-session-start) or `keyframes context --matches src/` to see
  which Constraints point into `src/`.

Only `init` writes a file. The other commands read local inputs and give the same answer
on every machine. When `check` finds something, a person decides what needs to change.

```text
             write · refine                    read
   people ───────────────────► keyframes.md ──────────► agents
     ▲                              │                     │
     │                              │ read                │ write
     │                              ▼       files exist?  ▼
     │                       keyframes check ◄────────── code
     │                              │
     └──────── findings ◄───────────┘
```

## When the plan grows

Suppose the root Map names `src/sync/` as `M3 (sync)`. Put the worker's retry policy in
`src/sync/keyframes.md`. It applies inside that directory, alongside every rule above it.
The worker's plan can cite the root's `[C3 (one-writer)]`. The root can cite the worker's
`[sync/D1 (retry-backoff)]`.

Run `keyframes check src/sync` to check that subtree and `keyframes check` from the root
to check the whole project. Use `keyframes context src/sync/worker.ts` to read both scopes.
This needs v0.5.0 or later. Earlier versions read only the root plan, so the root check passes
even when a part's plan is broken. `keyframes --version` says which you have.

See the [worked split](docs/getting-started.md#when-it-outgrows-one-file) and
[JSON migration guidance](docs/agents.md#for-harness-authors).

## Status

The prototype is built and closed. Work since then draws on experience using plans in projects.

- [`docs/getting-started.md`](docs/getting-started.md) walks through a first plan: writing it,
  pointing it at the repo, telling your agents and keeping it in step.
- [`docs/scoped-plans.md`](docs/scoped-plans.md) describes scoped plans in v0.5.0.
- [`keyframes.md`](keyframes.md) is this repo's own plan, and its gate runs
  `keyframes check --strict` on it.
- [`docs/prototype.md`](docs/prototype.md) is the spec the prototype was built to: the format,
  the tool, and the pilots it planned.
- [`docs/pilots.md`](docs/pilots.md) is the record the pilots would have filled in, kept with the
  reason they stopped.
- [`docs/keyframes-and-storyboard.md`](docs/keyframes-and-storyboard.md) is where keyframes ends
  and storyboard, the interviewer that drafts a plan, begins. In one line: keyframes reads the
  tree, storyboard reads the prose, and a person writes the why.
- [`docs/archive/`](docs/archive/) holds the first design and its research. It's historical
  reference, not current intent.

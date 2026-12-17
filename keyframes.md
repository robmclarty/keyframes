# keyframes

## Intent

Every project carries intent that never gets written down in one place: why it exists, what
matters, what must never happen, how it should feel. Left unwritten, it drifts: each agent and
harness in a repo fills the gap its own way, and someone catches it late, in review, after the
rework and the tokens are spent. keyframes starts with one short markdown file where people write that
down, so that others, human or agent, can work from it and refine it.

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
- **P6 (constrain-not-block)**: A finding narrows the next step; it never leaves someone stuck.
  There's always a legitimate way through: fix the line, mark the target `(new)`, or hold the
  item by `review`.
  - because: a check nobody can satisfy gets routed around, and then nobody trusts the plan
    either.

## Map

- **M1 (scan)**: Reads markdown into sections, items, sub-lines and citations.
  - paths: src/scan/, src/items/, src/cite/
- **M2 (repo)**: A read-only, exact-case view of the repo for pointers and paths.
  - paths: src/repo/
- **M3 (check)**: Turns a parsed plan and a repo view into findings and counts.
  - paths: src/check/
- **M4 (report)**: Renders the result as text or JSON.
  - paths: src/report/, schema/report.schema.json, schema/context.schema.json
- **M5 (cli)**: Commands, flags, exit codes and the starter template.
  - paths: src/cli.ts, src/init/, bin/keyframes.js
- **M6 (context)**: Picks the items and Map parts that apply to a set of paths.
  - paths: src/context/

## Constraints

- **C1 (read-only-check)**: `check` and `context` write nothing, open no network connection and
  start no process.
  - held-by: file:rules/writes-only-in-init.yml#"id: writes-only-in-init",
    file:rules/no-network.yml#"id: no-network",
    file:rules/no-subprocess.yml#"id: no-subprocess"
- **C2 (byte-identical)**: The same plan and tree give byte-identical output on any OS, from any
  working directory.
  - held-by: file:test/integration/determinism.test.ts#"byte-identical"
- **C3 (no-runtime-deps)**: The published package has no runtime dependencies.
  - held-by: review
- **C4 (fresh-template)**: `check` on a fresh template reports exactly one finding, `no-intent`.
  - held-by: `file:src/init/__tests__/init.test.ts#"fresh template"`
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
- **S4 (context-for-paths)**: A harness runs `context` with the paths a step touches and gets
  each applicable plan's principles, constraints, scenarios and taste, with the Map parts each path meets.
  - held-by: file:test/e2e/context.test.ts#"context for paths"
- **S5 (split-plan)**: Someone splits an over-budget plan, maps the part and cites the root
  from it. Both checks pass within budget without losing intent or agent instructions.
  - held-by: file:test/e2e/split-plan.test.ts#"split plan"

## Decisions

- **D1 (one-file)**: One `keyframes.md` at the repo root.
  - because: one place to look, and budgets keep it small.
  - superseded-by: D8
- **D2 (bracket-citations)**: A citation is only the bracketed form, `[C3 (slug)]`.
  - because: bare IDs collide with ordinary words like S3 and D3.
- **D3 (file-pointers)**: `held-by:` has one pointer kind, `file:`, with optional `#"text"`.
  - because: every test, rule and config entry lives in a file, and naming tools would tie the
    format to them.
- **D4 (no-config)**: The prototype has no config file.
  - because: use should show what needs configuring before we add knobs.
- **D5 (counts-not-nags)**: Unlinked and review-only items are counted, not warned.
  - because: a warning should mean "probably a mistake".
- **D6 (map-is-a-picture)**: The Map's Mermaid diagram isn't parsed in the prototype.
  - because: checking the map against the code waits until a project's Map drifts in use.
- **D7 (section-names)**: Keep Constraints and Taste. Questions hold only real questions, and
  Ideas hold statements for future consideration.
  - because: "Rules" is too vague, since principles are rules too, and an idea written down
    shouldn't read as a question someone has to answer.
- **D8 (grow-by-scope)**: The budgets are defaults, and splitting by scope is the usual way
  through them: the root keeps the core, which holds everywhere; a part with reason to stand alone
  gets its own plan beside its code, citing the root and adding to it. A project's maintainers may
  adjust a budget instead.
  - because: an agent honours a handful of standing rules better than a hundred, but where a
    split starts to pay off differs by project, and the people who own the plan decide.
- **D9 (log-apart)**: The plan holds only what's in force. The history of decisions, and why each
  one changed, lives in a log outside the plan.
  - because: history isn't instruction, and every Decision in the plan is one an agent mustn't
    reverse.
- **D10 (close-without-pilots)**: The prototype closes without running its pilots. Plans go into
  projects as their owner has time, and the next build waits until using them shows what it
  should be.
  - because: the owner would rather put plans into projects as time allows than run a measured
    trial.
- **D11 (context-now)**: Build `keyframes context [path…]` now, reading the root and applicable parts as
  `check` does.
  - because: runciter's keyframes pack section is the use [D10 (close-without-pilots)] waits
    for, and without a verb every reader parses `check --json` and picks the sections itself.
- **D12 (budgets-in-plan)**: A plan adjusts a budget with a `budget:` line on a Decision, as in
  `- budget: map 8`. Defaults apply first, then the plan, then `--budget` for one run, and the
  report says where each adjusted value came from.
  - because: a flag lives with whoever runs the command, so runners disagree
    [P3 (same-answer-everywhere)], and a loosened budget needs a reason and a person behind it in
    the file [P1 (people-own-it)].
- **D13 (held-decisions)**: A Decision may take `held-by:`, read the way a Constraint's is. It's
  optional, so a Decision without one isn't counted as unlinked, and one on a superseded Decision
  warns and isn't read.
  - because: a decision a test holds shouldn't need restating as a Constraint to say so, and most
    decisions are choices no test can hold.
  - held-by: `file:src/repo/__tests__/repo.test.ts#"[D13 (held-decisions)]"`
- **D14 (agents-mend-pointers)**: An agent that moves or renames what a `held-by:` or `paths:`
  line points at updates that line, and says so. It's the one edit to the plan an agent makes
  unasked.
  - because: where a target lives is a fact about the tree, not intent
    [P1 (people-own-it)], and a check an agent can break but not mend gets routed around
    [P6 (constrain-not-block)].
- **D15 (map-is-the-index)**: Follow Map directories to plans. Look for strays only directly
  below plans and beside or directly below mapped paths.
  - because: wider searches take in unrelated projects.
- **D16 (cite-by-part)**: Bare citations match ID and slug here, then upward. `[sync/C2 (ordered)]`
  starts at the nearest Map naming sync. A leading `/` starts at the root.
  - because: siblings can cite each other without complicating ordinary root citations.
- **D17 (parts-add)**: Inside its directory a part adds to enclosing plans and overrides none.
  No Decision below can settle or supersede an item here.
  - because: the root must hold everywhere.
- **D18 (one-plan-one-way)**: All plans share grammar, sections, budget defaults and checks.
  Each may have its own Principles.
  - because: a part can leave without changing formats.

## Taste

- **T1 (fixable-messages)**: Every finding says what's wrong and how to fix it, with the expected
  form.
- **T2 (quiet-when-fine)**: A clean report is short. Nothing celebrates.
- **T3 (warm-template)**: The template reads like a note from a teammate, not a form.

## Questions

- **Q1 (section-names)**: Are these the right section names?
  - resolved-by: D7
- **Q2 (unlinked-warns)**: Should an unlinked constraint warn?
  - resolved-by: D5
- **Q3 (map-vs-code)**: Is checking the Map against the code the next thing to build?
  - resolved-by: D10
- **Q4 (wide-part)**: Would a part spanning directories need one plan, and where?
- **Q5 (stray-walk)**: Do enough strays escape notice to justify searching the whole tree?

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
  - resolved-by: D8
- **I6 (drafting-interview)**: An agent that interviews the owner, or drafts a first plan from
  existing notes, for a person to edit.
- **I7 (brownfield-split)**: Read an existing project and draft its split for a person to accept:
  the root plan's core, a plan for each part that earns one, and a log for the rest. It's
  drafting, so it belongs with I6, outside the checker [C1 (read-only-check)].
- **I8 (tree-inventory)**: A read-only inventory of a tree, every line sourced: the directories
  under the root, files that look like tests or rules, docs that look like logs, README's opening.
  `init` could write it as comments beside each section, so `check` reports `no-intent`. It
  inventories, never judges, so it stays inside the checker, where the split in
  [I7 (brownfield-split)] doesn't.
- **I9 (context-verb)**: A `context` verb that prints the items that apply to the paths a task
  touches, so a harness building an agent's context asks keyframes instead of parsing the report.
  - resolved-by: D11
- **I10 (fenced-snippet)**: Print the snippet inside comment fences, `<!-- keyframes:begin -->` and
  `<!-- keyframes:end -->`, as checkride does for its own. A reader then sees where the stock text
  ends and a repo's own notes begin, and a later version can refresh it in place. numen fenced its
  copy by hand.
- **I11 (plan-stages)**: A plan names its stage, design or maintenance, and each stage has its
  own default budgets. Design churns decisions and needs room, as numen raised its caps to 100
  while still settling; maintenance keeps them few. Moving to maintenance is when the plan is
  pruned, so a raised budget has a planned end, not just a [D12 (budgets-in-plan)] reason.

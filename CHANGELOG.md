# Changelog

## v0.5.1 — 2026-12-22

- `check --isolated` and `context --isolated` let an independent checkout start at its own root even inside another project's Map. They skip parent lookup and keep the checkout's mapped parts. Default behaviour is unchanged.
- The agent snippet adds a pnpm form of its check, `pnpm dlx @robmclarty/keyframes check`. Recent versions of `pnpm init` name pnpm under `devEngines` in `package.json`, which makes `npx` stop with `EBADDEVENGINES`. If you pasted the snippet into a pnpm repo, copy its new last line from `docs/agents.md`.

## v0.5.0 — 2026-12-16

Projects can grow beyond one `keyframes.md`. Keep shared intent at the root, put a part's plan beside its code and name its directory in the Map. The part adds to the plans above it and inherits their standing instructions.

### Added

- `keyframes check` follows mapped directories and checks each reached plan once. Run it from a part or pass its directory to check just that subtree. The checker warns about nearby plans the Map misses and reports ambiguous part names.
- Citations can name a part, as in `[sync/C1 (ordered)]`. A leading slash starts at the root, as in `[/C1 (one-writer)]`. Bare citations look for the ID and slug together, starting in the current plan and working upward. A Decision in a descendant plan cannot resolve or supersede an item above it.
- Each plan has its own budgets. The new `depth` budget defaults to 2, with the root at 0. A `--budget` override applies to every plan checked in that run.
- `keyframes init` identifies the Map entry that reaches a new part or suggests an entry for the enclosing plan. It leaves existing plans untouched.

### Changed

- `context` includes the standing instructions for all supplied paths, grouped by plan. Without paths it prints only the chain down to the current plan, so root session hooks keep their existing scope.
- `context --json` keeps schema version 1 for a single plan. Update harnesses to read the ordered `scopes` array in version 2 before using multiple plans. IDs are local to each plan.
- `check --json` stays at schema version 1. Top-level counts describe the plan you asked to check. Scoped reports add `parts` for descendants and `total` for combined finding counts. File pointer paths are relative to their declaring plan. Pinned validators need the updated schemas for new finding codes and budgets.
- `cite` resolves both selected files and stdin from the current directory's plan. Selecting a file inside a part from the root keeps the root as the starting point.
- Budget counts must be positive integers no greater than 9,007,199,254,740,991 so the JSON report preserves them exactly.

## v0.4.3 — 2026-12-15

Changes from a team's week with keyframes: a command that checks citations outside the plan, dated and assigned Questions, shorter `context` output for session hooks, and a summary that's clearer about what a resolved pointer proves.

### Added

- `keyframes cite <file…>` and `keyframes cite --stdin` check full citations in files you choose, or in text such as a commit message, against the root plan. Each stale, moved or unknown citation prints as `file:line:column  code  repair`, and the command exits 1 when it finds one. It never discovers files, reads Git or rewrites anything.
- Questions take optional `asked:` (a `YYYY-MM-DD` date) and `owner:` sub-lines, with new `bad-asked` and `bad-owner` errors. The JSON report carries both values, and `sections.questions` adds `dated` and `earliest` for open Questions.
- `context --brief` drops sub-lines for a short session-start prompt, `--decisions` adds active Decisions, and `--matches` lists the Constraints whose file pointers fall under each path given.
- Each file pointer in the JSON report carries its normalized repo `path`, so a runner can match pointers to its jobs.

### Changed

- The text summary says `with resolved file pointers` instead of `linked` and `review only` instead of `review`, and notes linked items that also need review, as in `(1 also needs review)`.
- `init` now links the getting-started guide for session hooks and budgets, and the agent snippet cites as `[C<n> (slug)]`. Repos that pasted the snippet can take the new line from `keyframes init`.

## v0.4.2 — 2026-12-11

A fix for the search v0.4.1 added, which could run for a very long time on a tree built to make it.

### Fixed

- The search for where a broken pointer's target moved now counts every file and directory it visits against its 2,000 cap. It used to count only the files it found, so a tree of empty directories, or of links that loop back on themselves, could keep `check` walking far too long.

## v0.4.1 — 2026-12-11

A plan can now declare its own budgets, a Decision can say what holds it, and a broken pointer says where its target went.

### Added

- A Decision adjusts a budget with a `budget:` sub-line, as in `- budget: map 8`. Defaults apply first, then the plan, then `check --budget` for one run, so every runner gets the same answer.
- The text report's `budgets` row and the JSON report's `adjusted_budgets` name who set each adjusted budget: the Decision, or the flag and what it overrode. A new `bad-budget` error covers a `budget:` line that can't be read.
- `held-by:` is read on Decisions, resolved the way a Constraint's is. It's optional: a Decision without one is never counted as unlinked, and the `decisions` row and JSON count add the held ones, as in `decisions 14 · 13 active · 1 superseded · 1 linked`.
- A new `held-by-superseded` warning marks a `held-by:` on a superseded Decision, which isn't read.
- A `broken-pointer` message names the file its target may have moved to, when exactly one other file has the pointer's text, or its file name when it quotes none.

### Changed

- The agent snippet lets an agent update a `held-by:` or `paths:` line when it moves or renames what the line points at. Repos that pasted the snippet need the new bullet from `keyframes init`.
- `docs/format.md` recommends quoting a citation of the item itself in a pointer, as in `file:test/writes.test.ts#"[C1 (one-writer)]"`, so a test can be renamed without breaking it.
- The `key-not-allowed` message for `held-by:` now names Constraints, Scenarios and Decisions.

### Internal

- This repo's plan records that budgets are declared in the plan, that Decisions may be held, and that agents mend the pointers they break, plus ideas for a fenced snippet and plan stages.
- A new note records how volley guards its plan from agent edits.

## v0.4.0 — 2026-11-22

A new `context` command gives a harness the parts of a plan that apply to the files a task touches, and `check`'s budgets are now defaults a project can adjust.

### Added

- `keyframes context [path…] [--json]` prints the plan's Principles, Constraints, Scenarios and Taste, plus the Map parts each path falls under, as markdown or as JSON described by the new `schema/context.schema.json`. It exits 0 whatever the plan's findings, with one stderr line when the plan has errors, so a harness building an agent's context can ask keyframes instead of parsing `check --json`.
- `check --budget=name:n,…` adjusts any budget for one run: `words`, `item`, or any itemized section's count, as in `--budget=map:8,words:2500`. A later flag wins, and a bad name or count is a usage problem that exits 2.
- When a budget isn't its default, the text report adds a `budgets` row naming it with its default, and the JSON report adds an `adjusted_budgets` array (empty when nothing is adjusted). `schema_version` stays 1.
- `docs/getting-started.md` walks a first plan from `init` to CI, and `docs/inkwell_keyframes.md` is a full example plan, with `docs/what-makes-a-good-keyframes.md` explaining why it works.

### Changed

- The budgets are defaults: a plan that outgrows them usually splits by scope, but a project's maintainers may adjust a budget instead. `docs/format.md` and `docs/getting-started.md` say how.
- `--json` and `--strict` now say they take no value when given one, as in `--json=yes`.

### Internal

- This repo's plan records growing by scope, keeping decision history in a log outside the plan, closing the prototype without its pilots, and building the `context` verb now.
- The spec says how a plan splits by scope in enough detail to build from, and new notes cover user plans with runciter and the lookouts contract.
- An end-to-end test holds the context scenario, and a test holds the inkwell example to what its notes say.
- `/version` asks before pushing a release tag, since a pushed tag publishes.

## v0.3.0 — 2026-10-27

The first version published to npm (v0.2.0 was tagged but never reached it), so `npx @robmclarty/keyframes` runs it in any repo. `check` reads more of what people write, and the pilots have a record and a playbook.

### Added

- `check` reads more variants, each with an `alternate-form` note that shows the usual form: a section heading underlined with a line of `-`, an item line with no bullet (written as a paragraph) or with its bullet one to three spaces in, a slug in any script such as `(café-crème)`, and a `./` or doubled slash in a path.
- A comment that starts a line and never closes is now the `unclosed-comment` warning, since it hides the rest of the plan.
- `docs/pilots.md` is the record the pilots fill in, and `docs/pilot-playbook.md` is the order to run them in, with the evidence each one collects for the next build.

### Changed

- Item-line notes show the usual form with the item's own letter, such as `- **C<n> (<slug>)**: …`, so one habit across many items still groups onto one line of the report.
- Slugs compare in Unicode's NFC form, and the report schema's slug pattern accepts any script.

### Fixed

- The agent snippet's last line now runs `npx @robmclarty/keyframes check`, which works where `keyframes` isn't installed.
- The published package names no pnpm engine, so installing it with npm or yarn gives no engine warning.

### Internal

- CI runs the full gate on Linux and macOS at Node 24 and 26. A pushed `vX.Y.Z` tag packs the package in a job with no publish rights, publishes it from a separate approval-gated job through npm trusted publishing, and turns this changelog's section into a GitHub Release.
- End-to-end tests hold the first-plan and second-editor scenarios, so this repo's plan marks both linked.
- This repo's `AGENTS.md` carries the keyframes snippet, `CLAUDE.md` imports it, and the plan's I6 is finished.
- The prototype build is finished; its record is in `.plumbbob/builds/2026-10-08-keyframes-prototype/`.

## v0.2.0 — 2026-10-23

The first working `keyframes` CLI, and the first release published to npm, so `npx @robmclarty/keyframes` runs it in any repo.

### Added

- `keyframes check [dir]` reads `keyframes.md` (found in any case) and reports what it can check: sections, ID'd items and their sub-lines, citations and references, `held-by:` pointers, and Map paths, read against the repo with exact case.
- Findings, counts and budgets come in a text report or, with `--json`, a report carrying every item with its text, sub-lines and results, described by the shipped `schema/report.schema.json`.
- Exit codes: 0 for no errors, 1 for errors (or any warning under `--strict`), and 2 for a usage or read problem or an unexpected error, which prints one line.
- Common variants of each form read exactly like the usual form, with an `alternate-form` note that never fails a run, and case never matters.
- `keyframes init [dir]` writes a starter `keyframes.md`, and refuses if one exists.
- `docs/format.md` describes the format for people, and `docs/agents.md` gives the agent snippet and where it goes.

### Changed

- The design is reframed around a prototype: `docs/prototype.md` is the living spec, and the first design moved to `docs/archive/`.

### Internal

- This repo has its own `keyframes.md`, checked with `keyframes check --strict` as a slot in the gate.
- A `prepack` script deletes `dist/` and rebuilds it before every pack, and the package publishes publicly.
- The build plan and its record live in `.plumbbob/builds/2026-10-08-keyframes-prototype/`.

## v0.1.1 — 2026-10-04

Initial release. The design and an enforced repository shape are in place. The `keyframes`
CLI itself isn't built yet; `docs/SPEC.md` is the plan for it.

### Added

- The design record: what keyframes is (`README.md`), a verified inventory of the surrounding tools, the revised design, the first-slice spec, where keyframes sits in the wider ecosystem, and verified references.
- The `@robmclarty/keyframes` package scaffold, gated by checkride (`pnpm check`), with a `/version` release config.

### Internal

- 19 ast-grep rules enforce the test layout (unit tests in `__tests__/`; `test/{integration,e2e,contract,helpers,fixtures}`) and the spec's shape constraints: functional only, Node builtins only in the core, and a read-only checker.
- Rule fixtures run in the gate (`rule-tests`), location rules are verified by scanning a real tree, and `test/` is type-checked (`typecheck-tests`).

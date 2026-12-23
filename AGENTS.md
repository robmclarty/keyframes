# AGENTS.md

Instructions for any coding agent working in this repository.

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

In this repo, `pnpm check` runs it as its `keyframes` check, on the code in this tree rather than
the published package.

<!-- checkride:begin hash=v19d7d3f7611b901cd -->

## Checkride: the definition of done

`pnpm check` is the single source of truth for "done". Exit 0 means the work is
complete; any other exit code means it is not. Never claim a task is finished while
`pnpm check` is red.

When it fails:

1. Read `.check/summary.json` to see which check failed.
2. Read that check's raw output (`.check/<slot>.json` or `.check/<slot>.stdout.txt`).
3. Fix the root cause, then re-run.

`pnpm exec checkride triage` runs this procedure in full and reads `.check/` for you
(`/checkride:check` and `/checkride-check` are the same thing as a skill).

Tight feedback loops: `pnpm check --bail`, `pnpm check --only types,lint`, and
`pnpm check --changed`.

If a stop-gate hook is configured (`.claude/settings.json` or `.cursor/hooks.json`),
it runs the check when a turn ends — so while iterating, prefer the narrow commands
above rather than running the full check yourself every loop. Read the gate's verdict
rather than assuming it covered everything: a repo can narrow the gate with `gate` in
`checkride.config.json`, and a narrowed one names its narrowing (`only …`, `without …`,
`affected-only`) in every verdict. That green is not the "done" defined above; run
`pnpm check` in full before you claim the work is finished.

### Baseline

If `checkride.baseline.json` is present, checkride grandfathers the diagnostics it
lists: a slot is green as long as only baselined findings remain, while a genuinely
new diagnostic still fails it. Fixing a baselined finding prunes it from the file —
the ratchet, so the baseline only ever shrinks. Never add to the baseline to make a
check pass; fix the finding.

### Module boundaries

The `struct` check runs whatever ast-grep rules `sgconfig.yml` points at
(`rules/` by default). Those files are this repo's boundary convention —
read them rather than assuming one.

Active checks in this repo: types, lint, struct, dead, test, docs, links, spell, rule-tests, typecheck-tests, keyframes.

<!-- checkride:end -->

## Current plan

The build plan and its record live in
[`.plumbbob/builds/2026-10-08-keyframes-prototype/`](.plumbbob/builds/2026-10-08-keyframes-prototype/):
`intent.md` holds the steps, with the decisions and constraints they build to, and `build-log.md`
records each step as it lands. [`docs/prototype.md`](docs/prototype.md) is the spec the steps are
measured against, and the living reference for the format and the tool.
[`docs/archive/`](docs/archive/) is historical reference, not current intent, so don't build from
it.

## Repository layout

Each rule below fails the gate; the id in parentheses is the ast-grep rule in `rules/`.

- **Unit tests** sit in a `__tests__/` folder beside the code they cover, named
  `<thing>.test.ts` (`colocate-unit-tests`, `tests-dir-is-src-only`, `no-spec-suffix`).
- **`test/`** holds five things only (`test-dir-layout`):
  - `test/integration/`, `test/e2e/` and `test/contract/` for tests that span modules;
  - `test/helpers/` for shared test code;
  - `test/fixtures/` for data that is never run or linted (plans, fake repos).
- **Shipped code** never imports from `test/` (`src-never-imports-test`), and barrels
  re-export only (`no-logic-in-barrel`).
These rules hold the prototype spec's build constraints (`docs/prototype.md`, Build
constraints).

- **The checker stays read-only:**
  - no `child_process` anywhere in `src/` (`no-subprocess`);
  - filesystem writes only in `src/init/` (`writes-only-in-init`);
  - no network (`no-network`);
  - no `process.exit` in `src/`: commands return their exit code (`no-process-exit`).
- **No runtime dependencies:** `src/` imports Node builtins and relative paths only
  (`node-builtins-only`).
- **Functional style** (`no-class`, `no-this`, `no-extends`). Every top-level function
  carries a `/** */` doc comment (`function-doc-comment`).

Content rules have fixtures in `rule-tests/`; record snapshots with `pnpm exec ast-grep test -U`.
Location rules match on paths, which `ast-grep test` can't see, so
`test/integration/layout-rules.test.ts` checks them by scanning a real tree.

## Taste

Guidance, not gated:

- camelCase for functions and values, PascalCase for types.
- Single quotes and semicolons, as the scaffold's files use.

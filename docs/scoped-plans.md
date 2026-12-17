# Scoped plans

**Implemented in v0.5.0.** [The project plan](../keyframes.md) settles the
design in [D8 (grow-by-scope)], [D15 (map-is-the-index)], [D16 (cite-by-part)], [D17 (parts-add)]
and [D18 (one-plan-one-way)]. [The prototype](prototype.md) defines the format and existing
contracts. [Field notes](specs/field-notes.md) records the adoption work this extends.

A person can start with one short plan. When a part earns its own, move its local intent beside
its code. Keep shared items at the root, with longer history in a separate log [D9 (log-apart)].
A part can have Principles, Constraints, Scenarios, Decisions and Taste of its own. These add to
all the plans enclosing it. People decide whether the prose honours that rule. A checker can
verify the direction of a reference, never the intent behind a sentence.

## Discovering plans

- `check [dir]` and `init [dir]` take a directory, defaulting to the working directory.
  `context` and `cite` use the working directory. Require a plan there except for `init`.
  Use the existing case-insensitive plan filename lookup and note alternate case. Missing
  invocation plans, two spellings together, non-files, invalid UTF-8 and unreadable required
  plans exit 2 with a relative diagnostic and no partial report.
- A Map part reaches a plan directly inside a resolved directory in its `paths:`. Match paths
  in exact case. A file or absent plan reaches nothing. A missing path marked `(new)` stays
  planned. An existing directory marked `(new)` reaches its plan and earns `built-not-new`.
  Follow Maps recursively. Never search a whole tree to discover parts.
- Inspect physical ancestors up to the filesystem root for Map connections. Follow proven
  relationships only. Pass over unrelated or unreadable candidates that cannot establish
  reach. A plan with no proven parent stands alone. No repository metadata, ignore file,
  configuration, process, network or clock participates.
- The nearest reaching Map supplies the reported parent. Break ties in Map order. Keep other
  usable aliases. One part reaching multiple distinct plans earns `two-plans` on that item.
  Check them all once, but refuse that ambiguous qualifier. Duplicate normalized names in a
  Map involving a reached plan earn `ambiguous-part`. A slugless part still reaches its plan
  and earns `missing-slug`. Show a path when there is no unambiguous name.
- Every reached enclosing directory contributes to scope, including when a root names both
  `a/` and `a/b/` directly. A check inside `a/` includes that reached subtree. Keep local
  `path-overlap` warnings. Use the nearest enclosing scopes for ID lookup and depth.
- Resolve each plan's paths, pointers and moved-file suggestions inside its directory.
  Check containment before enumerating any prefix, including on planned paths. Follow safe
  explicit aliases, use physical directories for identity and require strict descent.
  Never expose absolute locations. Reject escapes, loops and non-descending Map links.
  Cache visited directories and avoid recursive expansion of aliases.
- Probe for strays only in immediate child directories, siblings of declared paths and
  immediate children of mapped directories without a plan. Skip hidden and symlink directories
  during those probes. Explicit hidden paths still work. Sort names by code unit, never
  read stray contents, exclude reached plans and report a stray once from the nearest
  discovering plan. Warn `orphan-plan` on its Map heading or line 1. Show where to add a
  part or fold in the intent. Deeper strays remain unseen.

## Naming items

- IDs are local. Resolve `[C1 (one-writer)]` here and upward, taking the nearest match of
  both ID and slug. A nearer C1 with another slug does not hide the match. If no ID
  exists, report `broken-citation`. For `slug-mismatch`, show the candidates with plan paths.
  Preserve the rules for missing slugs and for `[C1]` while C1 exists.
- In `[sync/queue/C1 (fifo)]`, look up the first name in the nearest Map that has it,
  even if that part reaches nothing. Resolve later names in that target's Map alone and
  the ID in the final plan alone. Distinguish absent, ambiguous and planless parts.
  A leading slash starts at the root, as in `[/C1 (one-writer)]` or `[/sync/C1 (ordered)]`.
  Aliases, siblings and cousins work. A self-qualified item earns an `alternate-form`
  note recommending the equivalent bare form. Keep case, Unicode NFC, spacing, leading
  zeros and slug variants consistent with the existing reader.
- `resolved-by:` and `superseded-by:` use the same lookup for Decisions, normally as
  `D3`, `sync/D3` or `/D3`. A descendant target by any route is `bad-reference`.
  Recommend settling it here or moving the item. Allow siblings and ancestors. Never
  suggest shortening a reference when that changes its target. Preserve the existing
  presence-based status rules, including on an invalid reference.
- `cite <file…>` and `cite --stdin` both resolve from the invocation plan. A root gate
  can use `[sync/C1 (ordered)]` for a local item. Use the same parser on raw text,
  silently accepting variants of full citations. Retain explicit selection, literal
  names, byte and decoding limits, sorted occurrences, code-point positions and atomic
  failures. Duplicate IDs within a consulted plan prevent a verdict. Unrelated sibling
  findings have no effect. Restrict stale, moved and unknown repairs to eligible scopes,
  nearest first and in plan order. Identify missing qualifiers and show useful repairs.
  Never infer a move from a matching slug.

## Checking and reporting

- Check each reached plan in the requested directory and below it once. Read enclosing
  plans and other named targets for lookup without counting their findings. Required
  read problems exit 2. Exit 1 for aggregate errors or any warning under `--strict`,
  otherwise 0. A note never fails.
- Apply defaults, then each plan's own active Decisions, then the run's `--budget` overrides
  to every checked plan [D12 (budgets-in-plan)]. Add `depth` with default 2. Counts must be positive
  safe integers, up to 9,007,199,254,740,991. Count enclosing plans from the project
  root even on a subtree invocation. Warn `over-budget` on line 1
  when exceeded. Preserve effective sources, superseded declarations and override details.
- Use one block per plan, invocation first, then Map order depth first. Name parents and
  parts. Group findings by plan, sorted as before, notes last. Sum the final verdict.
  Preserve single-plan bytes and the current resolved file pointer and review wording.
- Keep report JSON version 1. Top-level counts, items, findings and `adjusted_budgets`
  describe the invocation plan. For scoped runs include ordered flat `parts` with the
  same per-plan data, aggregate `total` errors, warnings and notes, `parent` (plan, Map
  ID and available slug) and `part` (canonical name from the root) where applicable.
  A Map item gains `plan` when it reaches one unambiguous target. The Map's `plans`
  counts reaching entries. Include target plan provenance for cross-plan references.
  Preserve Question metadata, held Decisions and all pointer results.
- Use slash-separated plan locations relative to the invocation directory throughout,
  including `../` for ancestors. Map paths and normalized file pointer paths remain
  relative to the declaring plan. Join them to its directory for job matching.
  Readers ignore added fields. Pinned validators need the new finding and budget enums.

## Agent context

- Keep `context [path…] [--brief] [--decisions] [--matches] [--json]`. Without paths
  select the chain down to the invocation plan only. A root session hook stays unchanged.
  For paths include enclosing plans and reached descendants of broad directories. Work
  from normalized invocation-relative arguments, including future files. Keep the first
  occurrence of each path. A second path on the same Map item cannot widen a plan's scope.
- Union the selected scopes once, root first in Map order. State each directory limit and
  show qualified names in multi-plan markdown. Preserve each scope's Principles, Constraints,
  Scenarios, optional active Decisions and Taste in section and line order. No filtering
  standing instructions by ID or pointer. Omit sub-lines only with `--brief`, retaining
  provenance and full prose. It still conflicts with `--json`.
- Keep two-way Map overlap and match declared Constraint file paths at or below each
  argument with `--matches`, including usable planned and broken paths. Compare in common
  coordinates, including physical directory prefixes of safe aliases. Keep IDs local to each scope. Show which paths selected each scope.
- Preserve v1 JSON for a single selected scope. Multiple scopes use v2, with invocation
  plan, normalized paths, ordered `scopes` carrying each plan's items, Map parts, path
  associations and counts, and aggregate errors and warnings. Both validate against
  the shipped context schema. Old readers must recognize v2 before constructing prompts.
- Count findings only in selected plans. Print context even with findings, with one
  stderr line on errors, exit 0. Usage and required reads exit 2. Unrelated bad siblings
  must not block hooks. Teach agents to request path context once the work is known.

## Initialization

Keep exclusive creation, the same starter and exactly `no-intent` on a fresh template
[C4 (fresh-template)]. Defer new depth and stray warnings only on the untouched starter.
Standalone initialization prints the guide and snippet. When reached, identify the
parent and part. Otherwise suggest a Map entry in the nearest readable plan above,
using the next M number and a usable slug. Ensure generated titles and Map suggestions
cannot introduce citations. Suggest renaming a directory a Map entry cannot express.
Never edit that plan. Keep the snippet's
pointer exception [D14 (agents-mend-pointers)] and nonnumeric placeholders
`[C<n> (slug)]` and `[sync/C<n> (slug)]` in every copy.

## A worked example

[inkwell's plan](inkwell_keyframes.md) has a Map part, M3 (sync), at `src/sync/`. This is the
plan `src/sync/keyframes.md` holds:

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

What resolves where:

- `[C1 (one-writer)]` and `[C2 (relay-is-blind)]` in the Intent resolve to the root's C1 and C2,
  although this plan has a C1 and a C2 of its own: the slugs differ, so the chain is searched.
- `[P3 (boring-tech)]` and `[C5 (small-payloads)]` resolve to the root, which is the only plan on
  the chain with them.
- From the root, `[sync/D1 (retry-backoff)]` cites this plan's decision, and `[sync/queue/…]`
  would cite the queue's plan once `src/sync/queue/keyframes.md` exists and M1 reaches it.
- From a sibling, say a plan at `src/editor/` that M1 (editor) reaches, `[sync/C1 (ordered)]`
  resolves through the root's Map.
- The part's pointer `file:test/order.test.ts` is `src/sync/test/order.test.ts` from the root,
  and `queue/` is `src/sync/queue/`.
- The root's Q3 (history-depth) can't be `resolved-by: sync/D1`: that's a reference below the
  root, and `bad-reference` says to settle it in the root or move the question down.

If someone adds `src/store/keyframes.md` without a part for it, the root's M2 (store) already
names `src/store/`, so it's reached. If they add `src/relay/keyframes.md` instead, the root's
check warns `orphan-plan`, since `src/relay/` sits beside the parts' paths, and names the part to
add.

## Execution and acceptance

| Wave | Owner and dependency | Acceptance and verification |
| --- | --- | --- |
| 1 | Integration after design approval | Baseline gate passed. [Project intent](../keyframes.md) fits the unchanged budgets. Shared plan, repository and lookup types established. |
| 2 | Repository and citation work in parallel on those types | [Memory and disk tests](../src/repo/__tests__/scope.test.ts) cover exact case, boundaries, aliases, cycles and strays. [Scoped lookups](../src/cite/__tests__/scoped.test.ts) and [external citations](../test/integration/scoped-cite.test.ts) cover routes, variants, collisions and repairs. |
| 3 | Checking, then reporting and context on shared report types | [Tree checks](../src/check/__tests__/tree.test.ts) cover local budgets and aggregate verdicts. [Report](../test/integration/report-schema.test.ts) and [context](../test/integration/context-schema.test.ts) tests cover both schemas, negative cases and compatibility. [Context selection](../src/context/__tests__/context.test.ts) covers path and flag combinations. |
| 4 | CLI, initialization and adoption on the integrated commands | [Split scenario](../test/e2e/split-plan.test.ts) exercises all three init outcomes and moves intent out of an over-budget plan. Both checks pass and standing instructions survive. [Adoption](../test/e2e/adoption.test.ts) and [documentation tests](../test/integration/docs.test.ts) check hooks, snippets and examples. |
| 5 | Independent review and verification after integration | [Workspace tests](../test/e2e/workspace.test.ts) compare root, part and context outputs across locations, directory orders and line endings. Independent reviews covered the spec, architecture, filesystem, contracts and agent workflows. The packed CLI and both schemas passed in a clean installation with an explicit prefix. All checks passed with `pnpm check`. |

Defer broader searches and plans spanning directories to Q4 and Q5. Shadowing warnings,
compact reports, drafting, automatic external input discovery and semantic judgments stay
outside this build.

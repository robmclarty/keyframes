import type { Item } from '../items/index.js';
import { finding, type Finding } from '../scan/index.js';
import { resolvePaths, type PathLink } from './map.js';
import { findMoved, topOf, type FindMoved } from './moved.js';
import { pointedAt, resolveHeldBy, type PointerLink, type Status } from './pointers.js';
import type { Repo } from './repo.js';

/**
 * What an item's pointers and paths resolved to: held-by and status on C and S, and on a D that has
 * a held-by, and paths on M.
 */
export type Links = {
  readonly id: string;
  readonly line: number;
  readonly heldBy: readonly PointerLink[] | undefined;
  readonly status: Status | undefined;
  readonly paths: readonly PathLink[] | undefined;
};

// The sections whose items are held by pointers. A Constraint or Scenario always carries a status,
// and a Decision only when it has a held-by, since most decisions are choices no test can hold.
const HELD: ReadonlySet<string> = new Set(['constraints', 'scenarios', 'decisions']);

/** What a held-by resolves to, or nothing on an item that doesn't carry one. */
type Held = ReturnType<typeof resolveHeldBy> | { readonly links: undefined; readonly status: undefined; readonly findings: readonly Finding[] };

const NONE: Held = { links: undefined, status: undefined, findings: [] };

/**
 * One item's held-by, resolved. A Decision's is optional, so without one it has no status, and on a
 * superseded Decision it's a warning and isn't read: a decision no longer in force holds nothing.
 */
const resolveHeld = (item: Item, repo: Repo, find: FindMoved): Held => {
  const sub = item.subLines.find((each) => each.key === 'held-by');
  if (!HELD.has(item.section) || (item.section === 'decisions' && sub === undefined)) {
    return NONE;
  }
  const by = item.subLines.find((each) => each.key === 'superseded-by');
  if (sub !== undefined && by !== undefined) {
    const message = `${item.id} is superseded by ${by.value.trim()}, so its "held-by:" isn't read; move it to the decision in force, or drop it`;
    return { ...NONE, findings: [finding('held-by-superseded', sub.line, message)] };
  }
  return resolveHeldBy(sub, repo, find);
};

/**
 * Resolves every item's pointers and Map paths against a read-only repo: each `held-by:` pointer on
 * a Constraint, Scenario or Decision, with the item's status, and each `paths:` path on a Map part.
 * Existence is checked in exact case, and a `(new)` target is planned until it exists. A broken
 * pointer's message names the file its target may have moved to, looked for under the top-level
 * directories the plan's Map paths and pointers are in.
 */
export const resolvePointers = (
  items: readonly Item[],
  repo: Repo,
): { readonly links: readonly Links[]; readonly findings: readonly Finding[] } => {
  const map = resolvePaths(items, repo);
  const pointed = items
    .filter((item) => HELD.has(item.section))
    .flatMap((item) => item.subLines.filter((sub) => sub.key === 'held-by').flatMap(pointedAt));
  const mapped = [...map.links.values()].flatMap((paths) => paths.map(({ path }) => path));
  const roots = [...mapped, ...pointed].flatMap((path) => topOf(path) ?? []);
  const find = findMoved(repo, roots);
  const held = items.map((item) => resolveHeld(item, repo, find));
  return {
    links: items.map((item, index) => ({
      id: item.id,
      line: item.line,
      heldBy: held[index]?.links,
      status: held[index]?.status,
      paths: map.links.get(item),
    })),
    findings: [...held.flatMap((each) => each.findings), ...map.findings].toSorted((a, b) => a.line - b.line),
  };
};

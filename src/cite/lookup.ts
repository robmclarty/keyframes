import type { Item } from '../items/index.js';
import { finding, type Finding } from '../scan/index.js';
import type { Name } from './name.js';
import type { CitationScope } from './scope.js';

type Index = {
  readonly scope: CitationScope;
  readonly byId: ReadonlyMap<string, readonly Item[]>;
  readonly bySlug: ReadonlyMap<string | undefined, readonly Item[]>;
};
type Problem = { readonly problem: string };
type Target = { readonly scope: CitationScope; readonly item: Item };

/** All eligible plans and same-ID candidates, in lookup order, for diagnostics and repairs. */
type Search = {
  readonly plans: readonly Index[];
  readonly matches: readonly Target[];
  readonly target: Target | undefined;
};

/** The environment for a single plan without a project tree. */
export const standalone = (items: readonly Item[]): CitationScope =>
  ({ plan: 'keyframes.md', items, ancestors: [], target: () => undefined });

/** The first Map naming a part decides, even if it has no plan or more than one. */
const part = (
  scopes: readonly CitationScope[],
  slug: string,
  index: (scope: CitationScope) => Index,
): CitationScope | Problem => {
  for (const scope of scopes) {
    const parts = index(scope).bySlug.get(slug)?.filter((item) => item.section === 'map') ?? [];
    const [entry] = parts;
    if (entry === undefined) {
      continue;
    }
    if (parts.length > 1) {
      const ids = parts.map((each) => each.id).join(', ');
      return { problem: `names an ambiguous part (${slug}) in ${scope.plan}. Give ${ids} distinct slugs` };
    }
    const target = scope.target(entry);
    const name = `${entry.id} (${slug}) in ${scope.plan}`;
    if (target === undefined) {
      return { problem: `names ${name}, which reaches no plan. Add a plan or cite another part` };
    }
    if (target === 'ambiguous') {
      return { problem: `names ${name}, which reaches multiple plans. Give each plan its own part` };
    }
    return target;
  }
  return { problem: `names a part (${slug}) missing from ${scopes.map((s) => s.plan).join(', ')}. Check the Map slugs` };
};

/**
 * Share scoped lookup across prose, references and external text. Index only consulted plans.
 * The external command refuses duplicate IDs before giving a verdict. Within one checked plan,
 * duplicate-id already flags duplicates and the first item retains its usual meaning.
 */
export const lookup = (origin: CitationScope) => {
  const indexes = new Map<string, Index>();
  const chain = [origin, ...origin.ancestors];
  const root = origin.ancestors.at(-1) ?? origin;
  let duplicate: Problem | undefined;
  const index = (scope: CitationScope): Index => {
    const seen = indexes.get(scope.plan);
    if (seen !== undefined) {
      return seen;
    }
    const byId = Map.groupBy(scope.items, (item) => item.id);
    const bySlug = Map.groupBy(scope.items, (item) => item.slug);
    if (byId.size !== scope.items.length) {
      duplicate ??= { problem: `duplicate IDs in ${scope.plan} make citations ambiguous. Run keyframes check to fix the plan` };
    }
    const built = { scope, byId, bySlug };
    indexes.set(scope.plan, built);
    return built;
  };
  index(origin);
  const find = (read: Name): Search | Problem => {
    let scopes = read.rooted ? [root] : chain;
    for (const name of read.names) {
      if (name === undefined) {
        return { problem: 'has an invalid part name. Use one Map slug per segment, as in sync/queue/C1' };
      }
      const next = part(scopes, name.slug, index);
      if ('problem' in next) {
        return next;
      }
      scopes = [next];
    }

    const plans: Index[] = [];
    const matches: Target[] = [];
    for (const scope of scopes) {
      const plan = index(scope);
      plans.push(plan);
      const [item, other] = plan.byId.get(read.id.id) ?? [];
      if (item === undefined) {
        continue;
      }
      if (other !== undefined && scope.plan !== origin.plan) {
        return { problem: `names a duplicate ID in ${scope.plan}. Give each item a unique ID` };
      }
      const target = { item, scope };
      matches.push(target);
      if (read.bareId || (read.slug !== undefined && read.slug.slug === item.slug)) {
        return { plans, matches, target };
      }
    }
    // A missing slug is already reported by the item reader. Never let it hide an exact match.
    return { plans, matches, target: matches.find(({ item }) => item.slug === undefined) };
  };
  return { origin, find, duplicate: () => duplicate };
};

export type Lookup = ReturnType<typeof lookup>;

/** Where an absent ID was sought. Preserve the single-plan message. */
export const missingId = (read: Name, search: Search): string =>
  read.prefix === '' && search.plans.length === 1
    ? 'no item has that ID'
    : `no item has that ID in ${search.plans.map(({ scope }) => scope.plan).join(', ')}. Check the ID and part name`;

/** Report every current slug when more than one plan might have been intended. */
export const slugMismatch = (written: string, read: Name, search: Search, line: number): Finding => {
  const names = search.matches.map(({ scope, item }) => `(${item.slug ?? ''}) in ${scope.plan}`);
  const now = read.prefix === '' && search.plans.length === 1
    ? `(${search.matches[0]?.item.slug ?? ''})`
    : `${names.join(', ')}. Check the intended plan and use its slug`;
  return finding('slug-mismatch', line, `${written} cites ${read.id.id}, which is now ${now}`);
};

import { posix } from 'node:path';

import type { CitationScope } from '../cite/index.js';
import { template } from '../init/index.js';
import { readItems, type Item } from '../items/index.js';
import { mapDirectory, resolvePaths, strayPlans, type Repo } from '../repo/index.js';
import { finding, scan, type Finding } from '../scan/index.js';
import { findPlan, PLAN, type Plan } from './plan.js';
import type { Report } from './report.js';

/** A mapped directory with a plan. Only read its contents when needed. */
type Target = { dir: string; repo: Repo; plan: string };

/** An indexed plan. Directory identities are project-relative, display paths invocation-relative. */
export type Node = {
  dir: string;
  repo: Repo;
  source: Plan;
  scanned: ReturnType<typeof scan>;
  read: ReturnType<typeof readItems>;
  map: ReturnType<typeof resolvePaths>;
  reaches: Map<Item, Target[]>;
  findings: Finding[];
  starter: boolean;
  scope: CitationScope;
  parent?: NonNullable<Report['parent']>;
};

/** Whether the directory contains this path, including the directory itself. */
const contains = (dir: string, path: string): boolean => dir === '' || dir === path || path.startsWith(dir + '/');

/** Convert from project to invocation coordinates without consulting the process's directory. */
const relative = (base: string, path: string): string => posix.relative('/' + base, '/' + path);

/** Read each claimed directory once and distinguish a planless directory from an unreadable plan. */
const targetsOf = (repo: Repo, dir: string, base: string, map: Node['map'], defer: (item: Item, path: string) => boolean) => {
  const reached = new Map<Item, Target[]>();
  for (const [item, paths] of map.links) {
    const targets = new Map<string, Target>();
    for (const path of paths) {
      if (path.result !== 'resolved' || !path.path.endsWith('/')) {
        continue;
      }
      const child = repo.scope(path.path.slice(0, -1));
      if (!child) {
        continue;
      }
      const location = posix.join(dir, child.path);
      let name: string | undefined;
      try {
        name = child.repo.list('')?.find((entry) => entry.toLowerCase() === PLAN);
      } catch {
        const problem = `${relative(base, location)}/ can't be read; check the directory and permissions`;
        if (!defer(item, child.path)) {
          throw new Error(problem);
        }
      }
      if (name !== undefined) {
        const plan = relative(base, posix.join(location, name));
        targets.set(location, { dir: location, plan, repo: child.repo });
      }
    }
    if (targets.size > 0) {
      reached.set(item, [...targets.values()]);
    }
  }
  return reached;
};

/** An unambiguous name needs a single target and a unique slug in its Map. */
const unique = (items: readonly Item[], item: Item): boolean =>
  item.slug !== undefined && !items.some((other) => other !== item && other.section === 'map' && other.slug === item.slug);

/** Explain every ambiguous name even if nothing tries to cite it. */
const mapFindings = (reaches: Node['reaches'], items: readonly Item[]): Finding[] => {
  const findings: Finding[] = [];
  for (const [item, targets] of reaches) {
    if (targets.length > 1) {
      const names = targets.map((entry) => entry.plan).join(', ');
      findings.push(finding('two-plans', item.line, `${item.id} reaches ${names}; give each plan its own Map part`));
    }
    if (item.slug !== undefined && !unique(items, item)) {
      findings.push(finding('ambiguous-part', item.line, `${item.id} shares (${item.slug}) with another Map part; give each part a distinct slug`));
    }
  }
  return findings;
};

/** Read a required plan, keeping filesystem locations out of the diagnostic. */
const required = (target: Target): Plan => {
  let found: ReturnType<typeof findPlan>;
  try {
    found = findPlan(target.repo);
  } catch {
    throw new Error(`${target.plan} can't be read; check the directory and permissions`);
  }
  if ('problem' in found) {
    throw new Error(`${target.plan}: ${found.problem}`);
  }
  return found.plan;
};

/** Open the subtree, or only the chains meeting the requested context paths. Named lookups stay lazy. */
export const discover = (source: Plan, repo: Repo, base: string, paths?: readonly string[]): Node[] => {
  const nodes = new Map<string, Node>();
  const wanted = (dir: string): boolean => contains(dir, base) || (contains(base, dir) &&
    (paths === undefined || paths.some((path) => contains(dir, path) || contains(path, dir))));
  const open = (target: Target, from?: Node, via?: Item): Node => {
    const { dir, plan } = target;
    const known = nodes.get(dir);
    if (known) {
      return known;
    }
    const input = dir === '' ? source : required(target);
    const scanned = scan(input.text);
    const read = readItems(scanned.lines);
    const blocked = new Map<Item, string>();
    const defer = (item: Item, path: string): boolean => {
      const location = posix.join(dir, path);
      if (wanted(location)) {
        return false;
      }
      blocked.set(item, `${relative(base, location)} can't be read; check the path and permissions`);
      return true;
    };
    const map = resolvePaths(read.items, target.repo, defer);
    const reaches = targetsOf(target.repo, dir, base, map, defer);
    const scope: CitationScope = {
      plan, items: read.items, ancestors: [],
      target: (item) => {
        const [child, other] = reaches.get(item) ?? [];
        if (other) {
          return 'ambiguous';
        }
        if (blocked.has(item)) {
          throw new Error(blocked.get(item));
        }
        return child ? open(child, node, item).scope : undefined;
      },
    };
    const text = input.text.replaceAll('\r\n', '\n');
    const node: Node = {
      dir, repo: target.repo, source: input, scanned, read, map, reaches, scope,
      starter: text.startsWith('# ') && text === template(text.slice(2, text.indexOf('\n'))),
      findings: mapFindings(reaches, read.items),
    };
    nodes.set(dir, node);
    if (from && via) {
      namePlan(node, enclosingPlans(nodes, dir), from, via);
    }
    return node;
  };

  open({ dir: '', repo, plan: relative(base, source.name) });
  // Map iterators visit later additions. Strict physical descent and the directory key bound the walk.
  for (const node of nodes.values()) {
    for (const targets of node.reaches.values()) {
      for (const target of targets) {
        if (wanted(target.dir)) {
          open(target);
        }
      }
    }
  }
  const ordered = orderPlans(nodes);
  if (!nodes.has(base)) {
    throw new Error('the Map no longer reaches this plan; check the paths and their case');
  }
  return paths === undefined ? ordered.filter((node) => contains(base, node.dir)) : ordered;
};

/** The nearest naming Map may skip over other enclosing plans. */
const namePlan = (node: Node, enclosing: Node[], parent: Node, item: Item): void => {
  const { slug, id } = item;
  node.parent = { plan: parent.scope.plan, id, ...(slug === undefined ? {} : { slug }) };
  // A missing or ambiguous slug on the first edge need not hide a usable alias.
  let part: string | undefined;
  for (const owner of enclosing) {
    if (owner.dir && !owner.scope.part) {
      continue;
    }
    for (const [alias, targets] of owner.reaches) {
      if (targets.length === 1 && targets[0]?.dir === node.dir && alias.slug && unique(owner.read.items, alias)) {
        part = owner.scope.part ? owner.scope.part + '/' + alias.slug : alias.slug;
        break;
      }
    }
    if (part) {
      break;
    }
  }
  node.scope = {
    ...node.scope,
    ancestors: enclosing.map((each) => each.scope),
    ...(part ? { part } : {}),
  };
};

/** Include every known physical ancestor, even on a lookup through a shortcut. */
const enclosingPlans = (nodes: ReadonlyMap<string, Node>, dir: string): Node[] => {
  const enclosing: Node[] = [];
  for (let path = dir; path !== ''; ) {
    path = path.slice(0, Math.max(0, path.lastIndexOf('/')));
    const ancestor = nodes.get(path);
    if (ancestor) {
      enclosing.push(ancestor);
    }
  }
  return enclosing;
};

/** Compute containment after discovery so a shortcut encountered first cannot hide a nearer plan. */
const orderPlans = (nodes: ReadonlyMap<string, Node>): Node[] => {
  const children = new Map<Node, Node[]>();
  const all = [...nodes.values()];
  // Invert the Map edges once. The first name within the nearest reaching Map wins.
  const incoming = new Map<string, { parent: Node; item: Item; rank: number }>();
  let rank = 0;
  for (const parent of all.toSorted((a, b) => b.dir.length - a.dir.length)) {
    for (const [item, targets] of parent.reaches) {
      for (const target of targets) {
        if (!incoming.has(target.dir)) {
          incoming.set(target.dir, { parent, item, rank: rank++ });
        }
      }
    }
  }
  for (const node of all.toSorted((a, b) => a.dir.length - b.dir.length)) {
    const enclosing = enclosingPlans(nodes, node.dir);
    const [nearest] = enclosing;
    const edge = incoming.get(node.dir);
    if (nearest && edge) {
      const siblings = children.get(nearest) ?? [];
      siblings.push(node);
      children.set(nearest, siblings);
      namePlan(node, enclosing, edge.parent, edge.item);
    }
  }
  const ordered: Node[] = [];
  const stack = all.slice(0, 1);
  const position = (node: Node): number => incoming.get(node.dir)?.rank ?? 0;
  while (stack.length) {
    const node = stack.pop();
    if (node) {
      ordered.push(node);
      const next = children.get(node) ?? [];
      stack.push(...next.toSorted((a, b) => position(b) - position(a)));
    }
  }
  return ordered;
};

/** Attribute a nearby stray once, to the closest selected plan. Never read its text. */
export const findStrays = (nodes: readonly Node[], base: string): void => {
  const reached = new Set(nodes.map((node) => node.dir));
  for (const node of nodes) {
    for (const targets of node.reaches.values()) {
      for (const target of targets) {
        reached.add(target.dir);
      }
    }
  }
  const selected = new Set(nodes.map((node) => node.dir));
  const omitted = [...reached].filter((dir) => !selected.has(dir));
  for (const node of nodes.toReversed()) {
    if (node.starter) {
      continue;
    }
    const line = node.scanned.sections.find((section) => section.name === 'map')?.line ?? 1;
    for (const name of strayPlans(node.repo, [...node.map.links.values()].flat())) {
      const path = posix.join(node.dir, name);
      const dir = posix.dirname(path);
      if (!reached.has(dir) && !omitted.some((parent) => contains(parent, dir))) {
        reached.add(dir);
        const claim = mapDirectory(posix.dirname(name));
        const repair = claim ? `add one with "paths: ${claim}"` : 'rename the directory so one Map path can name it';
        const location = relative(base, path);
        const shown = /[\r\n]/.test(location) ? JSON.stringify(location) : location;
        node.findings.push(finding('orphan-plan', line,
          `${shown} isn't reached by any part; ${repair}, or fold it into this plan`));
      }
    }
  }
};

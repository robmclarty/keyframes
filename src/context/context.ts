import { posix } from 'node:path';

import type { Report } from '../check/index.js';
import { readPath, type Repo } from '../repo/index.js';

/** An item as the report carries it. */
type ReportItem = Report['items'][number];

/** A normalized path, the Map parts it meets and, on request, the Constraints pointing into it. */
type PathParts = {
  readonly path: string;
  readonly parts: readonly string[];
  readonly constraints?: readonly string[];
};

/** One selected plan. Item, Constraint and Map IDs belong only to this plan. */
type Scope = {
  /** The plan's location from the invocation directory, and its citation name from the root. */
  readonly plan: string;
  readonly part?: string;
  /** Standing items in section order, optionally including active Decisions before Taste. */
  readonly items: readonly ReportItem[];
  /** One entry for each path, in the order given, a repeat listed once where it first appears. */
  readonly paths: readonly PathParts[];
  /** Every part some path meets, once, in Map order. */
  readonly parts: readonly ReportItem[];
  readonly errors: number;
  readonly warnings: number;
};

/** The invocation scope, with ordered scopes and aggregate counts when several plans apply. */
export type Context = Scope & { readonly scopes?: readonly Scope[] };

type Options = { readonly decisions?: boolean; readonly matches?: boolean; readonly repo?: Repo };

/** Keep the invocation spelling for display and compare declared paths in project coordinates. */
type Input = { readonly shown: string; readonly written: string; readonly physical: string };

// The sections that print, in the format's order.
const PRINTED = ['principles', 'constraints', 'scenarios', 'decisions', 'taste'] as const;

/** A path in its usual form without a trailing `/`, or undefined when it can't be read. */
const bare = (written: string): string | undefined => {
  const read = readPath(written);
  return 'problem' in read ? undefined : read.path;
};

/** Whether a declared path is the given path or lies below it at a slash boundary. */
const atOrBelow = (declared: string, path: string): boolean =>
  path === '.' || declared === path || declared.startsWith(`${path}/`);

/** Two paths meet when either one is at or below the other. */
const meets = (left: string, right: string): boolean => atOrBelow(left, right) || atOrBelow(right, left);

/** Resolve a normalized path's existing directory prefix without reparsing literal names. */
export const physicalPath = (repo: Repo, normalized: string): string => {
  const segments = normalized.split('/');
  let prefix = '';
  for (const [index, name] of segments.entries()) {
    const path = prefix ? prefix + '/' + name : name;
    const child = repo.scope(path);
    if (!child) {
      // A link to this directory is no new scope, but the path can still descend from it.
      if (repo.stat(path)?.kind === 'directory') {
        prefix = '';
        continue;
      }
      return [...(prefix ? [prefix] : []), ...segments.slice(index)].join('/');
    }
    prefix = child.path;
  }
  return prefix;
};

type Compare = (left: string, right: string) => boolean;

/** Compare both spellings of a directory alias, keeping the report's written paths intact. */
const comparisons = (dir: string, repo?: Repo) => {
  const physical = new Map<string, string>();
  return (claimed: string, path: Input, compare: Compare): boolean => {
    const declared = posix.join(dir, claimed);
    if (compare(declared, path.written) || compare(declared, path.physical)) {
      return true;
    }
    if (!repo) {
      return false;
    }
    let resolved = physical.get(claimed);
    if (resolved === undefined) {
      // A rejected Map link back to this plan must not match every input below it.
      resolved = posix.join(dir, physicalPath(repo, claimed) || claimed);
      physical.set(claimed, resolved);
    }
    return compare(resolved, path.physical);
  };
};

/** Constraint IDs in plan order, once per ID, including planned and broken file pointers. */
const matches = (items: readonly ReportItem[], compare: ReturnType<typeof comparisons>, path: Input): string[] => {
  const ids = new Set<string>();
  for (const item of items) {
    if (item.section !== 'constraints') {
      continue;
    }
    const pointsInto = item.heldBy?.some((pointer) => {
      if (pointer.path === undefined) {
        return false;
      }
      return compare(pointer.path, path, atOrBelow);
    });
    if (pointsInto) {
      ids.add(item.id);
    }
  }
  return [...ids];
};

/** Whether some path a Map part lists meets `path`. A part path that can't be read meets nothing. */
const partMeets = (part: ReportItem, compare: ReturnType<typeof comparisons>, path: Input): boolean =>
  (part.paths ?? []).some((each) => {
    const claimed = bare(each.path);
    if (claimed === undefined) {
      return false;
    }
    return compare(claimed, path, meets);
  });

/**
 * The paths as written, each in its usual form with its trailing `/` kept as given, a repeat
 * dropped, or the first one that can't be read and why: it's absolute, has a `..` segment, uses
 * `\`, or is empty.
 */
const readPaths = (
  written: readonly string[],
  physical: readonly string[],
  invocationDir: string,
): { readonly paths: readonly Input[] } | { readonly problem: string } => {
  const paths: Input[] = [];
  for (const [index, each] of written.entries()) {
    const read = readPath(each);
    if ('problem' in read) {
      return { problem: `"${each}" ${read.problem}` };
    }
    const shown = `${read.path}${read.directory ? '/' : ''}`;
    if (!paths.some((path) => path.shown === shown)) {
      paths.push({
        shown,
        written: posix.join(invocationDir, read.path),
        physical: posix.join(invocationDir, physical[index] ?? read.path).replace(/\/$/, ''),
      });
    }
  }
  return { paths };
};

/**
 * Selects all standing items and, on request, active Decisions. A path meets a Map part in
 * either direction. A Constraint matches only when it points at or below that path. A plan
 * with findings still yields its items. A second path of the same part never extends
 * the scope of the plan beyond its physical directory.
 */
const selectScope = (report: Report, dir: string, paths: readonly Input[], options: Options): Scope => {
  const map = report.items.filter((item) => item.section === 'map');
  const repo = dir === '.' ? options.repo : options.repo?.scope(dir)?.repo;
  const compare = comparisons(dir, repo);
  const meetings = paths.filter((path) => meets(dir, path.physical)).map((path) => ({
    path: path.shown,
    parts: map.filter((part) => partMeets(part, compare, path)),
    ...(options.matches ? { constraints: matches(report.items, compare, path) } : {}),
  }));
  const met = new Set(meetings.flatMap((each) => each.parts));
  return {
    plan: report.plan,
    ...(report.part === undefined ? {} : { part: report.part }),
    items: PRINTED.flatMap((section) => report.items.filter((item) =>
      item.section === section && (section !== 'decisions' || (options.decisions && item.supersededBy === undefined)),
    )),
    paths: meetings.map(({ path, parts, ...extra }) => ({ path, parts: parts.map((part) => part.id), ...extra })),
    parts: map.filter((part) => met.has(part)),
    errors: report.errors,
    warnings: report.warnings,
  };
};

/**
 * Combine the selected reports in root-first order. Resolve each input once, before
 * comparing it with each scope. A single plan keeps the original context contract.
 */
export const selectScopes = (
  reports: readonly Report[],
  plan: string,
  paths: readonly string[],
  options: Options = {},
  physical: readonly string[] = [],
  invocationDir = '',
): Context | { readonly problem: string } => {
  const read = readPaths(paths, physical, invocationDir);
  if ('problem' in read) {
    return read;
  }
  const scopes = reports.map((report) =>
    selectScope(report, posix.dirname(posix.join(invocationDir, report.plan)), read.paths, options),
  );
  const here = scopes.find((scope) => scope.plan === plan);
  if (here === undefined) {
    return { problem: `no context for ${plan}` };
  }
  return scopes.length === 1 ? here : {
    ...here,
    scopes,
    errors: scopes.reduce((total, scope) => total + scope.errors, 0),
    warnings: scopes.reduce((total, scope) => total + scope.warnings, 0),
  };
};

/** Select the standing instructions and path matches from a single checked plan. */
export const selectContext = (
  report: Report,
  written: readonly string[],
  options: Options = {},
): Context | { readonly problem: string } => selectScopes([report], report.plan, written, options);

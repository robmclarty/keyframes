import type { Report } from '../check/index.js';
import { readPath } from '../repo/index.js';

/** An item as the report carries it. */
type ReportItem = Report['items'][number];

/** A normalized path, the Map parts it meets and, on request, the Constraints pointing into it. */
type PathParts = {
  readonly path: string;
  readonly parts: readonly string[];
  readonly constraints?: readonly string[];
};

/** What `context` prints: the items that apply, each path's parts, the parts met, and the findings counted. */
export type Context = {
  /** The plan's name in the root, as the root spells it. */
  readonly plan: string;
  /** Standing items in section order, optionally including active Decisions before Taste. */
  readonly items: readonly ReportItem[];
  /** One entry for each path, in the order given, a repeat listed once where it first appears. */
  readonly paths: readonly PathParts[];
  /** Every part some path meets, once, in Map order. */
  readonly parts: readonly ReportItem[];
  readonly errors: number;
  readonly warnings: number;
};

// The sections that print, in the format's order.
const PRINTED = ['principles', 'constraints', 'scenarios', 'decisions', 'taste'] as const;

/** A path in its usual form without a trailing `/`, or undefined when it can't be read. */
const bare = (written: string): string | undefined => {
  const read = readPath(written);
  return 'problem' in read ? undefined : read.path;
};

/** Whether a declared path is the given path or lies below it at a slash boundary. */
const atOrBelow = (declared: string, path: string): boolean =>
  declared === path || declared.startsWith(`${path}/`);

/** Constraint IDs in plan order, once per ID, including planned and broken file pointers. */
const matches = (items: readonly ReportItem[], path: string): string[] => {
  const ids = new Set<string>();
  for (const item of items) {
    if (item.section === 'constraints' && item.heldBy?.some((p) => p.path !== undefined && atOrBelow(p.path, path))) {
      ids.add(item.id);
    }
  }
  return [...ids];
};

/** Whether some path a Map part lists meets `path`. A part path that can't be read meets nothing. */
const partMeets = (part: ReportItem, path: string): boolean =>
  (part.paths ?? []).some((each) => {
    const claimed = bare(each.path);
    return claimed !== undefined && (atOrBelow(claimed, path) || atOrBelow(path, claimed));
  });

/**
 * The paths as written, each in its usual form with its trailing `/` kept as given, a repeat
 * dropped, or the first one that can't be read and why: it's absolute, has a `..` segment, uses
 * `\`, or is empty.
 */
const readPaths = (
  written: readonly string[],
): { readonly paths: readonly { readonly shown: string; readonly path: string }[] } | { readonly problem: string } => {
  const paths: { readonly shown: string; readonly path: string }[] = [];
  for (const each of written) {
    const read = readPath(each);
    if ('problem' in read) {
      return { problem: `"${each}" ${read.problem}` };
    }
    const shown = `${read.path}${read.directory ? '/' : ''}`;
    if (!paths.some((path) => path.shown === shown)) {
      paths.push({ shown, path: read.path });
    }
  }
  return { paths };
};

/**
 * Selects all standing items and, on request, active Decisions. A path meets a Map part in
 * either direction. A Constraint matches only when it points at or below that path. A plan
 * with findings still yields its items. A path that can't be read is a problem.
 */
export const selectContext = (
  report: Report,
  written: readonly string[],
  options: { readonly decisions?: boolean; readonly matches?: boolean } = {},
): Context | { readonly problem: string } => {
  const read = readPaths(written);
  if ('problem' in read) {
    return read;
  }
  const map = report.items.filter((item) => item.section === 'map');
  const meetings = read.paths.map(({ shown, path }) => ({
    path: shown,
    parts: map.filter((part) => partMeets(part, path)),
    ...(options.matches ? { constraints: matches(report.items, path) } : {}),
  }));
  const met = new Set(meetings.flatMap((each) => each.parts));
  return {
    plan: report.plan,
    items: PRINTED.flatMap((section) => report.items.filter((item) =>
      item.section === section && (section !== 'decisions' || (options.decisions && item.supersededBy === undefined)),
    )),
    paths: meetings.map(({ path, parts, ...extra }) => ({ path, parts: parts.map((part) => part.id), ...extra })),
    parts: map.filter((part) => met.has(part)),
    errors: report.errors,
    warnings: report.warnings,
  };
};

import { probe, type Repo } from './repo.js';

/**
 * Finds where a pointer's target may have moved to: the one other file, near `path`, that
 * `matches`, or nothing when no file or more than one does.
 */
export type FindMoved = (path: string, matches: (candidate: string) => boolean) => string | undefined;

// The most entries, files and directories together, one top-level directory may hold and still be
// searched, and how deep it may go. Past either, nothing is suggested. Every entry visited counts,
// so a tree of empty directories, or of links that loop back on themselves, costs a bounded walk.
const MAX_ENTRIES = 2000;
const MAX_DEPTH = 32;
// A plan quotes its own pointers' text, so a plan is never where a target moved to.
const PLAN = 'keyframes.md';

/** A path's last segment. */
const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

/** A path's first segment when it has more than one: the top-level directory it's under. */
export const topOf = (path: string): string | undefined =>
  path.includes('/') ? path.slice(0, path.indexOf('/')) : undefined;

/** The entry limit and physical directories already visited during one bounded walk. */
type Room = { left: number; seen: Set<string> };

/** Every file under `directory`, in sorted order, or undefined once `room` runs out or past `depth` levels. */
const filesUnder = (repo: Repo, directory: string, room: Room, depth: number): readonly string[] | undefined => {
  const physical = repo.scope(directory)?.path;
  if (!physical || room.seen.has(physical)) {
    return [];
  }
  room.seen.add(physical);
  if (depth > MAX_DEPTH) {
    return undefined;
  }
  const files: string[] = [];
  for (const name of repo.list(directory) ?? []) {
    room.left -= 1;
    if (room.left < 0) {
      return undefined;
    }
    const path = `${directory}/${name}`;
    const kind = repo.stat(path)?.kind;
    const more = kind === 'directory' ? filesUnder(repo, path, room, depth + 1) : [];
    if (more === undefined) {
      return undefined;
    }
    files.push(...(kind === 'file' ? [path] : more));
  }
  return files;
};

/**
 * A finder that searches the top-level directories in `roots`, and the one the pointer itself is
 * under, each walked once at most. It only reads, in sorted order, so it answers the same way
 * everywhere. A directory too large to walk means no suggestion at all, never a partial one.
 */
export const findMoved = (repo: Repo, roots: readonly string[]): FindMoved => {
  const walked = new Map<string, readonly string[] | undefined>();
  const under = (root: string): readonly string[] | undefined => {
    if (!walked.has(root)) {
      const room: Room = { left: MAX_ENTRIES, seen: new Set() };
      walked.set(root, probe(() => repo.stat(root)?.kind === 'directory' ? filesUnder(repo, root, room, 1) : []));
    }
    return walked.get(root);
  };
  return (path, matches) => probe(() => {
    const own = topOf(path);
    const found = [...new Set(own === undefined ? roots : [...roots, own])].toSorted().map(under);
    if (found.includes(undefined)) {
      return undefined;
    }
    const [first, ...others] = found
      .flatMap((files) => files ?? [])
      .filter((candidate) => candidate !== path && nameOf(candidate).toLowerCase() !== PLAN && matches(candidate));
    return others.length === 0 ? first : undefined;
  });
};

/** Whether two paths end in the same file name. */
export const sameName = (a: string, b: string): boolean => nameOf(a) === nameOf(b);

import { lstatSync, readdirSync, readFileSync, readlinkSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

import type { Repo, Stat } from './repo.js';

/** The system code without the absolute path in the native error message. */
const codeOf = (error: unknown): string | undefined =>
  error instanceof Error && 'code' in error && typeof error.code === 'string' ? error.code : undefined;

/** Missing files and directories are normal. Other read problems must say where to look. */
const attempt = <T>(path: string, read: () => T): T | undefined => {
  try {
    return read();
  } catch (error) {
    const code = codeOf(error);
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      return undefined;
    }
    throw Object.assign(new Error(`${path || '.'} can't be read${code ? ` (${code})` : ''}`), { code });
  }
};

type Target = { readonly kind: 'inside'; readonly file: string } | { readonly kind: 'outside' | 'loop' };

/** Reject other drives and paths beyond a directory, including names beginning with its own. */
const outside = (root: string, target: string): boolean => {
  const path = relative(root, target);
  return isAbsolute(path) || path === '..' || path.startsWith(`..${sep}`);
};

/** Resolve a link before listing or reading its target, even if the next segment doesn't exist. */
const follow = (root: string, file: string, remaining = 40): Target => {
  let target: string;
  try {
    target = realpathSync.native(file);
  } catch (error) {
    if (codeOf(error) === 'ELOOP') {
      return { kind: 'loop' };
    }
    // A planned path may be missing after an escaping link. Check the target's existing
    // prefixes, bounding chains of dangling links even when the OS cannot resolve them.
    if (codeOf(error) === 'ENOENT' && lstatSync(file).isSymbolicLink()) {
      if (remaining === 0) {
        return { kind: 'loop' };
      }
      const destination = resolve(dirname(file), readlinkSync(file));
      if (outside(root, destination)) {
        return { kind: 'outside' };
      }
      let prefix = root;
      for (const segment of relative(root, destination).split(sep)) {
        const next = follow(root, join(prefix, segment), remaining - 1);
        if (next.kind !== 'inside') {
          return next;
        }
        prefix = next.file;
      }
    }
    throw error;
  }
  return outside(root, target) ? { kind: 'outside' } : { kind: 'inside', file: target };
};

/**
 * A read-only view of a tree on disk. Each plan has its own physical boundary. The views share
 * directory entries, so probing siblings and following aliases never re-enumerates a directory.
 */
export const diskRepo = (root: string): Repo => {
  const directories = new Map<string, ReadonlySet<string>>();
  const entries = (directory: string): ReadonlySet<string> => {
    let cached = directories.get(directory);
    if (!cached) {
      cached = new Set(readdirSync(directory));
      directories.set(directory, cached);
    }
    return cached;
  };
  const view = (base: string, scoped = false): Repo => {
    const locate = (path: string): Target | undefined => attempt(path, () => {
      let file = base;
      for (const segment of path.split('/')) {
        if (!entries(file).has(segment)) {
          return undefined;
        }
        const target = follow(base, join(file, segment));
        if (target.kind !== 'inside') {
          return target;
        }
        file = target.file;
      }
      return { kind: 'inside', file };
    });
    const inside = (path: string): string | undefined => {
      const target = locate(path);
      return target?.kind === 'inside' ? target.file : undefined;
    };
    const stat = (path: string): Stat | undefined => {
      const target = locate(path);
      if (target?.kind !== 'inside') {
        return target;
      }
      const stats = attempt(path, () => statSync(target.file));
      if (stats?.isFile()) {
        return { kind: 'file', size: stats.size };
      }
      return stats?.isDirectory() ? { kind: 'directory' } : undefined;
    };
    return {
      scoped,
      stat,
      scope: (path) => {
        const file = inside(path);
        if (!file || file === base || !attempt(path, () => statSync(file).isDirectory())) {
          return undefined;
        }
        return { path: relative(base, file).split(sep).join('/'), repo: view(file, true) };
      },
      isLink: (path) => {
        const split = path.lastIndexOf('/');
        const parent = split === -1 ? base : inside(path.slice(0, split));
        const name = path.slice(split + 1);
        return !!parent && attempt(path, () =>
          entries(parent).has(name) && lstatSync(join(parent, name)).isSymbolicLink()) === true;
      },
      list: (path) => {
        const file = path === '' ? base : inside(path);
        return file ? attempt(path, () => [...entries(file)].toSorted()) : undefined;
      },
      read: (path) => {
        const file = inside(path);
        const bytes = file && attempt(path, () => readFileSync(file));
        if (!bytes) {
          throw new Error(`no file at ${path}`);
        }
        return bytes;
      },
    };
  };
  const base = attempt('.', () => realpathSync.native(root));
  if (!base) {
    throw new Error("the plan's directory no longer exists");
  }
  return view(base);
};

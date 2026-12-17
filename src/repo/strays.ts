import type { PathLink } from './map.js';
import { readLiteralPath, readPath } from './paths.js';
import { probe, type Repo } from './repo.js';

/** Can a single Map claim name this directory without losing or splitting any characters? */
export const mapDirectory = (directory: string): string | undefined => {
  const written = directory + '/';
  const path = readPath(written);
  if ('problem' in path || path.path !== directory || /[,\r\n]/.test(directory)) {
    return undefined;
  }
  if (directory.includes('[') || directory.includes('<!--')) {
    return directory.includes('`') ? undefined : '`' + written + '`';
  }
  return written;
};

/** Incidental discovery never enters hidden directories or follows a directory link. */
const visible = (repo: Repo, directory: string): boolean => {
  let path = '';
  for (const name of directory.split('/')) {
    path = path ? `${path}/${name}` : name;
    if (name.startsWith('.') || repo.isLink(path)) {
      return false;
    }
  }
  return true;
};

/** Only names are needed. A stray plan's contents are never read. */
const planNames = (repo: Repo, directory: string): readonly string[] =>
  (probe(() => repo.list(directory)) ?? []).filter((name) => name.toLowerCase() === 'keyframes.md');

/**
 * Candidate strays one level under this plan, beside each claim and one level under each
 * planless mapped directory. The caller rules out plans reached anywhere in the tree.
 */
export const strayPlans = (repo: Repo, paths: readonly PathLink[]): readonly string[] => {
  const probes = new Set(['']);
  for (const link of paths) {
    const read = readLiteralPath(link.path);
    if ('problem' in read) {
      continue;
    }
    const { path, directory } = read;
    const parent = path.slice(0, Math.max(0, path.lastIndexOf('/')));
    if (parent && probe(() => visible(repo, parent))) {
      probes.add(parent);
    }
    if (directory && link.result === 'resolved' && probe(() => visible(repo, path)) && planNames(repo, path).length === 0) {
      probes.add(path);
    }
  }
  const found: string[] = [];
  for (const parent of probes) {
    for (const name of probe(() => repo.list(parent)) ?? []) {
      const path = parent ? `${parent}/${name}` : name;
      if (name.startsWith('.') || probe(() => !repo.isLink(path) && repo.stat(path)?.kind === 'directory') !== true) {
        continue;
      }
      for (const plan of planNames(repo, path)) {
        const file = `${path}/${plan}`;
        if (probe(() => repo.stat(file))?.kind === 'file') {
          found.push(file);
        }
      }
    }
  }
  return found.toSorted();
};

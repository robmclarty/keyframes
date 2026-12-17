import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import { readItems } from '../../items/index.js';
import { scan } from '../../scan/index.js';
import { diskRepo, memoryRepo, resolvePaths, resolvePointers, strayPlans, type Repo } from '../index.js';

const FILES = {
  'keyframes.md': 'Project',
  'A/keyframes.md': 'A',
  'A/test/item': 'a local test',
  'A/test/nested/keyframes.md': 'nested',
  'A/other/moved': 'moved',
  'A/hidden/keyframes.md': 'already below a plan',
  'pages/render/Keyframes.MD': 'beside a mapped file',
  'pages/layout/KEYFRAMES.md': 'beside a mapped file',
  'pages/page.ts': '',
  'lib/package/keyframes.md': 'beside a planned path',
  'src/api/nested/keyframes.md': 'under a mapped directory',
  'src/editor/keyframes.md': 'beside a mapped directory',
  'src/.hidden/keyframes.md': 'hidden sibling',
  '.hidden/package/keyframes.md': 'hidden parent',
  'deep/sub/keyframes.md': 'outside the search',
  'test/absent': 'another scope',
};
const root = mkdtempSync(join(tmpdir(), 'keyframes-scope-'));

beforeAll(() => {
  for (const [file, text] of Object.entries(FILES)) {
    const path = join(root, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
  symlinkSync('A', join(root, 'alias'));
  symlinkSync('deep', join(root, 'deep-alias'));
  symlinkSync('deep/sub', join(root, 'stray-alias'));
  symlinkSync('.', join(root, 'A/self'));
  symlinkSync('../test', join(root, 'A/escape'));
  symlinkSync('escape/missing', join(root, 'A/indirect'));
  symlinkSync('../missing', join(root, 'A/dangling'));
  symlinkSync('local', join(root, 'A/future'));
  symlinkSync('..', join(root, 'A/test/again'));
  symlinkSync('../other', join(root, 'A/test/first'));
  symlinkSync('../other', join(root, 'A/test/second'));
  symlinkSync('item', join(root, 'A/test/alias'));
  symlinkSync('loop', join(root, 'A/loop'));
});

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

/** Read a single Map entry and optional held item. */
const items = (paths: string, held?: string) => readItems(scan([
  '## Map',
  '- **M1 (code)**: Code.',
  `  - paths: ${paths}`,
  ...(held ? ['## Constraints', '- **C1 (only)**: One.', `  - held-by: ${held}`] : []),
].join('\n')).lines).items;

/** Candidate names, before the tree excludes the plans it reaches. */
const candidates = (repo: Repo, paths: string) => {
  const links = resolvePaths(items(paths), repo).links;
  return strayPlans(repo, [...links.values()].flat());
};

describe.each([
  ['memory', () => memoryRepo(FILES)],
  ['disk', () => diskRepo(root)],
] as const)('%s', (_, makeRepo) => {
  test('each view starts at its own plan, in exact case, and supports nesting', () => {
    const repo = makeRepo();
    expect(repo.scope('a')).toBeUndefined();
    expect(repo.scope('')).toBeUndefined();
    expect(repo.scope('keyframes.md')).toBeUndefined();
    const part = repo.scope('A');
    expect(part?.path).toBe('A');
    expect(new TextDecoder().decode(part?.repo.read('keyframes.md'))).toBe('A');
    expect(part?.repo.stat('test/absent')).toBeUndefined();
    expect(part?.repo.scope('Test/nested')).toBeUndefined();
    expect(part?.repo.scope('test/nested')?.path).toBe('test/nested');
    expect(part?.repo.scope('test')?.repo.scope('nested')?.path).toBe('nested');
    expect(part?.repo.list('../test')).toBeUndefined();
    expect(() => part?.repo.read('../keyframes.md')).toThrow();
  });

  test('Map and pointer repairs name the directory where this plan can look', () => {
    const part = makeRepo().scope('A')?.repo;
    if (!part) {
      throw new Error('missing part');
    }
    const plan = items('../lib/, /src/, missing/', 'file:../test, file:/test, file:, file:pages/page.ts, file:other/old/moved');
    expect(resolvePointers(plan, part).findings.map(({ message }) => message)).toEqual([
      `"../lib/" has a ".." segment; paths stay inside this plan's directory`,
      `"/src/" is absolute; paths are relative to this plan's directory, as in src/api/`,
      `missing/ isn't in this plan's directory; fix the path, or add "(new)" if it's planned`,
      `"file:../test" has a ".." segment; paths stay inside this plan's directory`,
      `"file:/test" is absolute; paths are relative to this plan's directory, as in src/api/`,
      `"file:" names no path; write one relative to this plan's directory, as in src/api/`,
      `file:pages/page.ts isn't in this plan's directory; fix the path, or add "(new)" if it's planned`,
      `file:other/old/moved isn't in this plan's directory, but other/moved is; point at it if the file moved, or add "(new)" if it's planned`,
    ]);
  });

  test('probe the three neighborhoods only, sorted by code unit, including explicit hidden claims [D15 (map-is-the-index)]', () => {
    const repo = makeRepo();
    const claims = 'A/ (new), pages/page.ts, pages/other, lib/future/ (new), src/api/, src/api/, .hidden/other/';
    expect(candidates(repo, claims)).toEqual([
      'A/keyframes.md',
      'lib/package/keyframes.md',
      'pages/layout/KEYFRAMES.md',
      'pages/render/Keyframes.MD',
      'src/api/nested/keyframes.md',
      'src/editor/keyframes.md',
    ]);
    const found = resolvePointers(items('.hidden/package/'), repo);
    expect(found.links[0]?.paths?.[0]?.result).toBe('resolved');
  });

  test('no Map means only immediate children, and no stray plan is read', () => {
    const repo = makeRepo();
    const list = (path: string) => {
      expect(path.split('/').length).toBeLessThanOrEqual(1);
      expect(path.startsWith('.')).toBe(false);
      return repo.list(path)?.toReversed();
    };
    expect(strayPlans({ ...repo, list, read: () => { throw new Error('read a stray'); } }, [])).toEqual(['A/keyframes.md']);
  });

  test('an inaccessible neighboring directory does not block discovery', () => {
    const repo = makeRepo();
    const list = (path: string) => {
      if (path === 'deep') {
        throw Object.assign(new Error('permission denied'), { code: 'EACCES' });
      }
      return repo.list(path);
    };
    expect(strayPlans({ ...repo, list }, [])).toEqual(['A/keyframes.md']);
  });
});

test('directory aliases share a physical identity but incidental discovery ignores them', () => {
  const repo = diskRepo(root);
  expect(repo.isLink('A')).toBe(false);
  expect(repo.isLink('alias')).toBe(true);
  expect(repo.scope('alias')?.path).toBe('A');
  expect(repo.scope('alias/test')?.path).toBe('A/test');
  expect(candidates(repo, 'deep-alias/, deep-alias/other/')).toEqual(['A/keyframes.md']);
});

test('escapes, loops and aliases back to the declaring directory cannot become parts', () => {
  const part = diskRepo(root).scope('alias')?.repo;
  if (!part) {
    throw new Error('missing part');
  }
  for (const path of ['escape', 'escape/absent', 'escape/future', 'dangling', 'indirect']) {
    expect(part.stat(path)).toEqual({ kind: 'outside' });
    expect(part.scope(path)).toBeUndefined();
    expect(part.list(path)).toBeUndefined();
    expect(() => part.read(path)).toThrow();
  }
  expect(part.stat('future')).toBeUndefined();
  expect(part.stat('loop')).toEqual({ kind: 'loop' });
  expect(part.scope('self')).toBeUndefined();
  expect(part.scope('test/again')).toBeUndefined();
  const map = 'escape/, escape/missing/ (new), loop/, self/, test/again/ (new)';
  const plan = items(map, 'file:escape/absent, file:escape/future (new), file:loop/item (new)');
  const found = resolvePointers(plan, part, resolvePaths(plan, part));
  expect(found.findings.map(({ code }) => code)).toEqual(Array(8).fill('bad-pointer'));
  expect(found.findings[0]?.message).toContain("escape/ resolves outside this plan's directory");
  expect(found.findings[5]?.message).toContain("file:escape/absent resolves outside this plan's directory");
  expect(found.findings.map(({ message }) => message).join('\n')).not.toContain(root);
  expect(found.links[1]?.heldBy?.map(({ path }) => path)).toEqual([undefined, undefined, undefined]);
});

test('safe file aliases still resolve and moved-file suggestions stay in the child', () => {
  const repo = diskRepo(join(root, 'A'));
  const plan = items('test/', 'file:test/alias#"a local test", file:test/absent');
  const found = resolvePointers(plan, repo);
  expect(found.links[1]?.heldBy?.map(({ result }) => result)).toEqual(['resolved', 'broken']);
  expect(found.findings.map(({ code }) => code)).toEqual(['broken-pointer']);
  expect(found.findings[0]?.message).not.toContain('but ');
  const moved = resolvePointers(items('test/', 'file:test/moved'), repo);
  expect(moved.findings[0]?.message).toContain('but test/first/moved is');
});

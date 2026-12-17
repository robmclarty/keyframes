import { expect, test } from 'vitest';

import { template } from '../../init/index.js';
import { memoryRepo } from '../../repo/index.js';
import { check, contextReports, exitCode } from '../index.js';

const INTENT = '## Intent\nMake notes.\n';

/** Map one or more directories in the given order. */
const map = (...dirs: string[]): string =>
  INTENT + '## Map\n' + dirs.map((dir, i) => `- **M${String(i + 1)} (part-${String(i + 1)})**: A part.\n  - paths: ${dir}\n`).join('');

/** Check a project from a specific directory. */
const run = (text: string, files: Record<string, string | Uint8Array>, base = '') =>
  check({ text, name: 'keyframes.md' }, memoryRepo(files), {}, base);

test('Map order, aliases and exact case survive physical deduplication', () => {
  const report = run(map('z/', 'a/', 'z/', 'A/') + '\n[part-3/C1 (local)]', {
    'a/keyframes.md': INTENT,
    'z/KEYFRAMES.md': INTENT + '## Constraints\n- **C1 (local)**: Local.',
  });
  expect(report.parts?.map(({ plan, part }) => [plan, part])).toEqual([
    ['z/KEYFRAMES.md', 'part-1'], ['a/keyframes.md', 'part-2'],
  ]);
  expect(report.sections[0]?.breakdown).toContainEqual(['plans', 3]);
  expect(report.findings.map((f) => f.code)).toEqual(['path-overlap', 'broken-path']);
  expect(report.total).toEqual({ errors: 1, warnings: 1, notes: 1 });
});

test('one ambiguous entry checks both plans but cannot resolve a name', () => {
  const report = run(map('a/, b/') + '\n[part-1/C1 (first)]', {
    'a/keyframes.md': INTENT, 'b/keyframes.md': INTENT,
  });
  expect(report.parts?.map((part) => part.plan)).toEqual(['a/keyframes.md', 'b/keyframes.md']);
  expect(report.findings.map((f) => f.code)).toEqual(['two-plans', 'broken-citation']);
  expect(report.items[0]?.plan).toBeUndefined();
  expect(report.parts?.[0]?.part).toBeUndefined();
});

test('missing and duplicate normalized Map slugs retain the scope but never guess a name', () => {
  const text = map('a/', 'b/', 'c/').replace('part-2', 'PART-1').replace(' (part-3)', '');
  const report = run(text, { 'a/keyframes.md': INTENT, 'b/': '', 'c/keyframes.md': INTENT });
  expect(report.findings.map((f) => f.code)).toEqual(['ambiguous-part', 'missing-slug']);
  expect(report.parts?.map((part) => part.part)).toEqual([undefined, undefined]);
});

test('root shortcuts preserve the nearest enclosing rules even without a direct Map edge', () => {
  const root = map('a/b/', 'a/');
  const files = {
    'a/keyframes.md': INTENT + '## Constraints\n- **C1 (middle)**: Shared.\n',
    'a/b/keyframes.md': INTENT + '[C1 (middle)]',
  };
  const report = run(root, files, 'a');
  expect(report.parts?.[0]).toMatchObject({
    plan: 'b/keyframes.md', part: 'part-1', parent: { plan: '../keyframes.md' }, errors: 0,
  });
  expect(report.total).toEqual({ errors: 0, warnings: 0, notes: 0 });
  expect(run(root, files, 'a/b').errors).toBe(0);
  const nested = run(root, { ...files, 'a/keyframes.md': files['a/keyframes.md'] + map('b/').slice(INTENT.length) });
  expect(nested.parts?.[1]).toMatchObject({ parent: { plan: 'a/keyframes.md' }, part: 'part-2/part-1' });
});

test('only the nearest discovering plan reports a stray, and never reads its contents', () => {
  const report = run(map('a/', 'a/file'), {
    'a/file': '', 'a/keyframes.md': INTENT, 'a/unmapped/keyframes.md': new Uint8Array([255]),
  });
  expect(report.findings.map((f) => f.code)).toEqual(['path-overlap']);
  expect(report.parts?.[0]?.findings).toEqual([{
    code: 'orphan-plan', line: 1, severity: 'warning', message: expect.stringContaining('paths: unmapped/'),
  }]);
});

test('planned and broken paths, existing planned directories, and a file', () => {
  const report = run(map('a/ (new)', 'b/ (new)', 'c/', 'file'), { 'a/keyframes.md': INTENT, file: '' });
  expect(report.findings.map((f) => f.code)).toEqual(['built-not-new', 'broken-path']);
  expect(report.parts).toHaveLength(1);
});

test('a failure in a descendant, but never an unrelated sibling, determines the verdict', () => {
  const root = map('a/', 'b/');
  const files = { 'a/keyframes.md': INTENT, 'b/keyframes.md': INTENT + '[C9 (gone)]' };
  const report = run(root, files);
  expect(report.errors).toBe(0);
  expect(exitCode(report, false)).toBe(1);
  expect(exitCode(run(root, files, 'a'), true)).toBe(0);
  const binary = { ...files, 'b/keyframes.md': new Uint8Array([255]) };
  expect(() => run(root, binary)).toThrow(/b\/keyframes.md.*UTF-8/);
  expect(exitCode(run(root, binary, 'a'), true)).toBe(0);
  expect(() => run(root, { ...files, 'b/KEYFRAMES.md': '' })).toThrow(/differ only in case/);
});

test('absolute depth and local sources survive a subtree invocation and run-wide overrides', () => {
  const base = 'a/b/c';
  const root = map('a/') + '## Decisions\n- **D1 (limit)**: Limit.\n  - because: Small.\n  - budget: depth 4';
  const files = { 'a/keyframes.md': map('b/'), 'a/b/keyframes.md': map('c/'), 'a/b/c/keyframes.md': INTENT };
  const deep = run(root, files, base);
  expect(deep.findings).toEqual([expect.objectContaining({ code: 'over-budget', line: 1 })]);
  expect(exitCode(deep, false)).toBe(0);
  expect(exitCode(deep, true)).toBe(1);
  expect(exitCode(run(root, files), true)).toBe(1);
  const local = { ...files, 'a/b/c/keyframes.md': root.slice(root.indexOf('## Decisions')).replace('depth 4', 'depth 3') + '\n' + INTENT };
  expect(exitCode(run(root, local), true)).toBe(0);
  const report = check({ text: root, name: 'keyframes.md' }, memoryRepo(local), { depth: 2 });
  expect(report.parts?.[2]?.adjustedBudgets).toEqual([
    { name: 'depth', source: 'flag', budget: 2, default: 2, overrides: { decision: 'D1', budget: 3 } },
  ]);
  expect(report.total?.warnings).toBe(1);
});

test('the untouched starter defers topology warnings until edited', () => {
  const files = { 'first/keyframes.md': INTENT };
  const fresh = template('project');
  expect(run(fresh, files).findings.map((f) => f.code)).toEqual(['no-intent']);
  expect(run(fresh + '\n', files).findings.map((f) => f.code)).toEqual(['no-intent', 'orphan-plan']);
});

test('a shortcut cannot reorder a nearer Map or make its other plans appear stray in context', () => {
  const text = map('a/', 'a/y/');
  const files = { 'a/keyframes.md': map('x/', 'y/'), 'a/y/keyframes.md': INTENT, 'a/x/keyframes.md': INTENT };
  const report = run(text, files);
  expect(report.parts?.map((part) => part.part)).toEqual(['part-1', 'part-1/part-1', 'part-1/part-2']);
  const [root] = contextReports({ name: 'keyframes.md', text }, memoryRepo(files), '', []);
  expect(root?.findings.map((f) => f.code)).toEqual(['path-overlap']);
});

test('a usable alias remains citable even when the first Map entry lacks a slug', () => {
  const root = map('worker/', 'worker/').replace(' (part-1)', '');
  const report = run(root, { 'worker/keyframes.md': INTENT });
  expect(report.parts?.[0]).toMatchObject({ parent: { id: 'M1' }, part: 'part-2' });
});

test('a name with multiple targets fails without reading either target on a sibling check', () => {
  const root = map('a/, b/', 'c/');
  const report = run(root, {
    'a/keyframes.md': new Uint8Array([255]), 'b/keyframes.md': INTENT,
    'c/keyframes.md': INTENT + '[part-1/C1 (rule)]',
  }, 'c');
  expect(report.findings).toMatchObject([{ code: 'broken-citation', message: expect.stringContaining('multiple plans') }]);
});

/** Simulate a private directory even when tests run with elevated permissions. */
const denied = (): never => { throw Object.assign(new Error('denied'), { code: 'EACCES' }); };

test('a private directory cannot create a fictitious plan or prevent an unrelated lookup', () => {
  const source = { name: 'keyframes.md', text: map('a/, private/', 'private/docs/') };
  const repo = memoryRepo({ 'a/keyframes.md': INTENT, 'private/docs/file': '' });
  const view = {
    ...repo,
    scope: (path: string) => path === 'private' ? { path, repo: { ...repo, list: denied } } : repo.scope(path),
    stat: (path: string) => path === 'private/docs' ? denied() : repo.stat(path),
  };
  expect(() => check(source, view)).toThrow('denied');
  expect(check(source, view, {}, 'a')).toMatchObject({ part: 'part-1', errors: 0 });
  expect(contextReports(source, view, '', ['a/file'])).toMatchObject([
    { errors: 0 }, { part: 'part-1', errors: 0 },
  ]);
});

test('a private sibling suppresses move suggestions without blocking the standing instructions', () => {
  const text = map('good/', 'private/') + '## Constraints\n- **C1 (local)**: Local.\n  - held-by: file:good/lost.ts#"target"';
  const source = { name: 'keyframes.md', text };
  const repo = memoryRepo({ 'good/possible.ts': 'target', 'private/file.ts': 'private' });
  for (const inaccessible of ['private', 'private/file.ts']) {
    const view = {
      ...repo,
      scope: (path: string) => path === inaccessible ? { path, repo: { ...repo, list: denied } } : repo.scope(path),
      list: (path: string) => path === inaccessible ? denied() : repo.list(path),
      read: (path: string) => path === inaccessible ? denied() : repo.read(path),
    };
    const [root] = contextReports(source, view, '', ['good/new.ts']);
    expect(root?.findings).toMatchObject([{ code: 'broken-pointer' }]);
    expect(root?.findings[0]?.message).not.toContain('possible.ts');
  }
});

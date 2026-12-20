import { mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, expect, test } from 'vitest';

import { validate, type Schema } from '../helpers/json-schema.js';
import { buildScratch, runBin } from '../helpers/scratch.js';

const GOLDEN = fileURLToPath(new URL('../fixtures/golden/', import.meta.url));
const TREE = join(GOLDEN, 'workspace');
let bin = '';
let copy = '';

/** Exercise the same CLI from a different physical tree in reversed creation order. */
beforeAll(() => {
  bin = buildScratch();
  copy = join(bin, 'other/tree');
  for (const entry of readdirSync(TREE, { recursive: true, withFileTypes: true }).toReversed()) {
    if (entry.isDirectory()) {
      continue;
    }
    const file = join(entry.parentPath, entry.name);
    const target = join(copy, file.slice(TREE.length));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, readFileSync(file, 'utf8').replaceAll(/\r?\n/g, '\r\n'));
  }
  writeFileSync(join(bin, 'keyframes.md'), '## Intent\nUnrelated [C8 (missing)].\n');
}, 60_000);

afterAll(() => {
  if (bin) {
    rmSync(bin, { recursive: true, force: true });
  }
});

/** Read a golden output and validate every field against the shipped schema. */
const golden = (name: string, json: boolean): string => {
  const text = readFileSync(join(GOLDEN, name + (json ? '.json' : '.txt')), 'utf8');
  if (json) {
    const schema = name.endsWith('context') ? 'context' : 'report';
    const file = new URL(`../../schema/${schema}.schema.json`, import.meta.url);
    expect(validate(JSON.parse(text), JSON.parse(readFileSync(file, 'utf8')) as Schema)).toEqual([]);
  }
  return text;
};

test.each([true, false])('byte-identical workspace, subtree and context (JSON %s)', (json) => {
  const flags = json ? ['--json'] : [];
  for (const root of [TREE, copy]) {
    for (const [dir, name] of [['', 'workspace'], ['packages/sync', 'workspace-sync']] as const) {
      const expected = { status: 0, stderr: '', stdout: golden(name, json) };
      expect(runBin(bin, root, 'check', dir || '.', '--strict', ...flags)).toMatchObject(expected);
      expect(runBin(bin, join(root, dir), 'check', ...flags)).toMatchObject(expected);
    }
    expect(runBin(bin, root, 'context', ...json ? flags : ['--brief'], '--decisions', '--matches',
      'packages/sync/queue/', 'packages/editor/')).toMatchObject({
      status: 0, stderr: '', stdout: golden('workspace.context', json),
    });
  }
}, 30_000);

test('stdin and selected files share the invocation scope, including nested and sibling lookup', () => {
  const sync = join(copy, 'packages/sync');
  const input = '[C1 (ordered)] [/C1 (private)] [queue/C1 (fifo)] [editor/D1 (diff)]';
  writeFileSync(join(sync, 'summary.md'), input);
  const clean = { status: 0, stdout: '', stderr: '' };
  expect(runBin(bin, sync, 'cite', 'summary.md')).toMatchObject(clean);
  expect(spawnSync(process.execPath, [join(bin, 'bin/keyframes.js'), 'cite', '--stdin'],
    { input, cwd: sync, encoding: 'utf8' })).toMatchObject(clean);
  expect(runBin(bin, copy, 'cite', 'packages/sync/summary.md')).toMatchObject({
    status: 1, stdout: expect.stringContaining('stale-citation'),
  });
  expect(runBin(bin, copy, 'cite', 'packages/sync/queue/send.test.ts')).toMatchObject(clean);
});

test('isolated commands keep mapped descendants but skip a connected parent', () => {
  const root = join(bin, 'nested');
  const child = join(root, 'library');
  mkdirSync(join(child, 'parser'), { recursive: true });
  writeFileSync(join(root, 'keyframes.md'), [
    '## Intent', 'Outer.', '## Map', '- **M1 (library)**: Library.', '  - paths: library/',
    '## Constraints', '- **C1 (outer)**: Outer rule.',
  ].join('\n'));
  writeFileSync(join(child, 'keyframes.md'), [
    '## Intent', 'Independent.', '## Map', '- **M1 (parser)**: Parser.', '  - paths: parser/',
    '## Constraints', '- **C1 (inner)**: Inner rule.',
  ].join('\n'));
  writeFileSync(join(child, 'parser/keyframes.md'), '## Intent\nApply [C1 (inner)].\n## Constraints\n- **C1 (parse)**: Parse.');
  const check = () => runBin(bin, root, 'check', 'library', '--isolated', '--json', '--strict');
  const context = () => runBin(bin, child, 'context', '--isolated', '--json', 'parser/');
  const report = check();
  const selected = context();
  expect(report.status).toBe(0);
  expect(selected.status).toBe(0);
  expect(JSON.parse(report.stdout)).toMatchObject({ parts: [{ plan: 'parser/keyframes.md', part: 'parser' }] });
  expect(JSON.parse(report.stdout)).not.toHaveProperty('parent');
  expect(JSON.parse(selected.stdout)).toMatchObject({
    schema_version: 2,
    scopes: [
      { plan: 'keyframes.md', items: [{ slug: 'inner' }] },
      { plan: 'parser/keyframes.md', items: [{ slug: 'parse' }] },
    ],
  });
  expect(runBin(bin, child, 'context').stdout).toContain('Outer rule.');
  writeFileSync(join(root, 'keyframes.md'), '## Intent\nIndependent parent.');
  expect(check().stdout).toBe(report.stdout);
  expect(context().stdout).toBe(selected.stdout);
});

test('isolated lookup cannot borrow a citation target from above', () => {
  const child = join(copy, 'packages/sync');
  expect(runBin(bin, child, 'check', '--strict').status).toBe(0);
  expect(runBin(bin, child, 'check', '--isolated')).toMatchObject({
    status: 1, stdout: expect.stringContaining('broken-citation'),
  });
  expect(runBin(bin, child, 'cite', '--isolated', '--stdin').status).toBe(2);
});

test('a broken sibling affects only commands needing it, and fails atomically', () => {
  const root = join(bin, 'isolated');
  for (const name of ['good', 'bad']) {
    mkdirSync(join(root, name), { recursive: true });
  }
  writeFileSync(join(root, 'keyframes.md'), '## Intent\nTwo parts.\n## Map\n- **M1 (good)**: A.\n  - paths: good/\n- **M2 (bad)**: B.\n  - paths: bad/\n');
  writeFileSync(join(root, 'good/keyframes.md'), '## Intent\nGood.');
  writeFileSync(join(root, 'bad/keyframes.md'), new Uint8Array([255]));
  expect(runBin(bin, root, 'context', '--brief')).toMatchObject({ status: 0, stderr: '' });
  expect(runBin(bin, root, 'check', 'good')).toMatchObject({ status: 0 });
  expect(runBin(bin, root, 'context', 'good/later.ts')).toMatchObject({ status: 0 });
  writeFileSync(join(root, 'message'), '[C7 (oops)] [bad/C1 (local)]');
  for (const args of [['check'], ['cite', 'message'], ['context', 'bad/']]) {
    expect(runBin(bin, root, ...args)).toMatchObject({
      status: 2, stdout: '', stderr: expect.stringMatching(/^keyframes: bad\/keyframes.md: .*UTF-8.*\n$/),
    });
  }
});

test('safe aliases share a scope and escaping links in a child cannot reach a sibling', () => {
  const root = join(bin, 'aliases');
  mkdirSync(join(root, 'actual'), { recursive: true });
  symlinkSync('actual', join(root, 'alias'), 'dir');
  symlinkSync('..', join(root, 'actual/up'), 'dir');
  writeFileSync(join(root, 'keyframes.md'), '## Intent\nAliases.\n## Map\n- **M1 (worker)**: Work.\n  - paths: alias/, actual/\n');
  writeFileSync(join(root, 'actual/keyframes.md'), '## Intent\nPart.\n## Constraints\n- **C1 (safe)**: Local.\n  - held-by: file:up/keyframes.md');
  const result = runBin(bin, root, 'check', '--json');
  expect(result.status).toBe(1);
  expect(JSON.parse(result.stdout)).toMatchObject({
    parts: [{ plan: 'actual/keyframes.md', findings: [{ code: 'bad-pointer' }] }],
    total: { errors: 1, warnings: 0 },
  });
  const context = runBin(bin, root, 'context', 'alias/new.ts');
  expect(context.status).toBe(0);
  expect(context.stdout).toContain('[/worker/C1 (safe)]');
  expect(context.stderr).toContain('1 error');
  expect(runBin(bin, root, 'check', 'actual').stdout).toBe(runBin(bin, root, 'check', 'alias').stdout);
});

test('an unreached intermediate plan cannot intercept a direct root relationship', () => {
  const root = join(bin, 'direct');
  const child = join(root, 'a/b');
  mkdirSync(child, { recursive: true });
  writeFileSync(join(root, 'keyframes.md'), '## Intent\nGlobal.\n## Map\n- **M1 (worker)**: Work.\n  - paths: a/b/\n## Constraints\n- **C1 (global)**: Everywhere.');
  writeFileSync(join(root, 'a/keyframes.md'), '## Intent\nLocal.\n## Map\n- **M1 (other)**: Other.\n  - paths: b/\n## Constraints\n- **C1 (local)**: Independent.');
  expect(runBin(bin, root, 'init', 'a/b')).toMatchObject({
    status: 0, stdout: expect.stringContaining('M1 (worker) in ../../keyframes.md'),
  });
  writeFileSync(join(child, 'keyframes.md'), '## Intent\nRead [C1 (global)].');
  expect(runBin(bin, child, 'check', '--strict')).toMatchObject({
    status: 0, stdout: expect.stringContaining('../../keyframes.md · M1 (worker)'),
  });
  const prompt = runBin(bin, child, 'context', '--brief');
  expect(prompt.stdout).toContain('Everywhere.');
  expect(prompt.stdout).not.toContain('Independent.');
});

test('the parent matches a declared alias when invoked through the physical directory', () => {
  const root = join(bin, 'physical');
  const child = join(root, 'actual');
  mkdirSync(child, { recursive: true });
  symlinkSync('actual', join(root, 'alias'), 'dir');
  writeFileSync(join(root, 'keyframes.md'), [
    '## Intent', 'Share rules.', '## Map', '- **M1 (worker)**: Work.', '  - paths: alias/',
    '## Constraints', '- **C1 (shared)**: Global.', '  - held-by: file:alias/future.ts (new)',
  ].join('\n'));
  writeFileSync(join(child, 'keyframes.md'), '## Intent\nLocal.');
  for (const [cwd, path] of [[root, 'actual/future.ts'], [root, 'alias/future.ts'], [child, 'future.ts']] as const) {
    const result = runBin(bin, cwd, 'context', '--json', '--matches', path);
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      scopes: [
        { paths: [{ path, parts: ['M1'], constraints: ['C1'] }], items: [{ held_by: [{ path: 'alias/future.ts' }] }] },
        { part: 'worker' },
      ],
    });
  }
  symlinkSync('.', join(root, 'here'), 'dir');
  for (const path of ['here/actual/future.ts', 'here/']) {
    const result = runBin(bin, root, 'context', '--json', '--matches', path);
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      scopes: [{ paths: [{ path, parts: ['M1'], constraints: ['C1'] }] }, { part: 'worker' }],
    });
  }
  writeFileSync(join(root, 'keyframes.md'), '## Intent\nRules.\n## Map\n- **M1 (bad)**: This directory.\n  - paths: here/\n- **M2 (worker)**: Work.\n  - paths: alias/');
  const unrelated = runBin(bin, root, 'context', 'other.ts', '--json');
  expect(JSON.parse(unrelated.stdout)).toMatchObject({ paths: [{ parts: [] }] });
  for (const command of ['context', 'cite']) {
    expect(runBin(bin, child, command, '../summary')).toMatchObject({
      status: 2, stdout: '', stderr: expect.stringMatching(/plan('s)? directory/),
    });
  }
});

test('init and orphan-plan never suggest paths that split into multiple claims', () => {
  const root = join(bin, 'unusual');
  mkdirSync(join(root, 'a,b'), { recursive: true });
  writeFileSync(join(root, 'keyframes.md'), '## Intent\nShare rules.');
  for (const args of [['init', 'a,b'], ['check']]) {
    const result = runBin(bin, root, ...args);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('rename the directory');
    expect(result.stdout).not.toContain('paths: a,b/');
  }
});

test('a directory name cannot introduce a citation in the starter or Map suggestion', () => {
  const root = join(bin, 'brackets');
  const name = '[C1 (worker)]';
  mkdirSync(join(root, name), { recursive: true });
  const plan = '## Intent\nGlobal.\n## Constraints\n- **C1 (global)**: Global.\n  - held-by: review\n';
  writeFileSync(join(root, 'keyframes.md'), plan);
  const created = runBin(bin, root, 'init', name);
  expect(created.status).toBe(0);
  const entry = created.stdout.slice(created.stdout.indexOf('- **M1'));
  expect(entry).toContain('paths: `[C1 (worker)]/`');
  writeFileSync(join(root, 'keyframes.md'), plan + '## Map\n' + entry);
  const checked = runBin(bin, root, 'check', '--json');
  expect(JSON.parse(checked.stdout)).toMatchObject({
    findings: [], parts: [{ findings: [{ code: 'no-intent' }] }], total: { errors: 0, warnings: 1, notes: 0 },
  });
});

test('a looping invocation directory has a stable read diagnostic', () => {
  const root = join(bin, 'loop');
  mkdirSync(root);
  symlinkSync('again', join(root, 'again'), 'dir');
  const result = runBin(bin, root, 'check', 'again');
  expect(result).toMatchObject({ status: 2, stdout: '', stderr: expect.stringContaining('ELOOP') });
  expect(result.stderr).not.toContain(root);
});

test('a shortcut can name a child while its nearer Map still supplies the parent label', () => {
  const root = join(bin, 'alias-label');
  mkdirSync(join(root, 'a/b'), { recursive: true });
  writeFileSync(join(root, 'keyframes.md'), [
    '## Intent', 'Rules.', '## Map', '- **M1 (first)**: A.', '  - paths: a/',
    '- **M2 (near)**: A shortcut.', '  - paths: a/b/',
  ].join('\n'));
  writeFileSync(join(root, 'a/keyframes.md'), '## Intent\nLocal.\n## Map\n- **M9**: B.\n  - paths: b/');
  writeFileSync(join(root, 'a/b/keyframes.md'), '## Intent\nMore local.');
  expect(runBin(bin, root, 'check').stdout).toContain('a/b/keyframes.md · first/M9');
  expect(runBin(bin, root, 'context', 'a/b/').stdout).toContain('a/b/keyframes.md · /near');
});

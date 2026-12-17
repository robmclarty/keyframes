import { describe, expect, test } from 'vitest';

import { check, type Report } from '../../check/index.js';
import { memoryRepo } from '../../repo/index.js';
import { selectContext, selectScopes, type Context } from '../index.js';

/** A plan from its lines, each ending in a newline. */
const md = (...lines: string[]): string => lines.map((line) => `${line}\n`).join('');

/** The report on a plan, from its lines, against `files`. */
const report = (lines: readonly string[], files: Readonly<Record<string, string>> = {}): Report =>
  check({ name: 'keyframes.md', text: md(...lines) }, memoryRepo(files));

/** The context for `paths`, failing the test when a path can't be read. */
const context = (from: Report, paths: readonly string[] = [], options?: Parameters<typeof selectContext>[2]): Context => {
  const selected = selectContext(from, paths, options);
  if ('problem' in selected) {
    throw new Error(selected.problem);
  }
  return selected;
};

// Every section, with Taste written above Constraints and Principles last.
const PLAN = [
  '# Plan',
  '## Intent',
  'Why it exists.',
  '## Map',
  '- **M1 (report)**: Renders the report.',
  '  - paths: src/report/, schema/report.schema.json',
  '- **M2 (sync)**: Syncs.',
  '  - paths: src/sync/ (new)',
  '- **M3 (cli)**: The command line.',
  '  - paths: src/cli.ts',
  '## Taste',
  '- **T1 (plain-errors)**: An error says what to do next.',
  '## Constraints',
  '- **C1 (one-writer)**: Only the worker writes.',
  '  - held-by: review',
  '- **C2 (no-deps)**: No dependencies.',
  '  - held-by: review',
  '## Decisions',
  '- **D1 (boring)**: Use Node.',
  '  - because: it works.',
  '## Scenarios',
  '- **S1 (offline-week)**: Edits offline survive.',
  '  - held-by: review',
  '## Questions',
  '- **Q1 (when)**: When?',
  '## Ideas',
  '- **I1 (later)**: Later.',
  '## Principles',
  '- **P1 (dull-tools)**: Pick the dull tool.',
];

const FILES = { 'src/report/text.ts': '', 'schema/report.schema.json': '{}', 'src/cli.ts': '' };

/** The ID of each item that prints. */
const ids = (selected: Context): string[] => selected.items.map((item) => item.id);

describe('selectContext', () => {
  test('prints Principles, Constraints, Scenarios and Taste in the format order, whatever order the plan writes them', () => {
    expect(ids(context(report(PLAN, FILES)))).toEqual(['P1', 'C1', 'C2', 'S1', 'T1']);
  });

  test('by default skips Decisions, Questions, Ideas and the Map, even when a path meets a part', () => {
    const sections = context(report(PLAN, FILES), ['src/report/']).items.map((item) => item.section);
    expect(sections).not.toContain('decisions');
    expect(sections).not.toContain('questions');
    expect(sections).not.toContain('ideas');
    expect(sections).not.toContain('map');
  });

  test('includes only active Decisions in plan order, even on a plan with broken references', () => {
    const from = report([
      ...PLAN,
      '## Decisions',
      '- **D4 (old)**: Old.',
      '  - superseded-by: D1',
      '- **D3 (held)**: Held.',
      '  - held-by: review',
      '- **D2 (new)**: New.',
      '- **D5 (broken)**: Broken.',
      '  - superseded-by: missing',
    ]);
    const selected = context(from, [], { decisions: true });
    expect(ids(selected)).toEqual(['P1', 'C1', 'C2', 'S1', 'D1', 'D3', 'D2', 'T1']);
    expect(selected.items[5]).toBe(from.items.find((item) => item.id === 'D3'));
    expect(selected.errors).toBeGreaterThan(0);
  });

  test('matches only declared Constraint paths at or below the input, once per ID in plan order', () => {
    const from = report([
      '## Constraints',
      '- **C4 (anchors)**: Several anchors.',
      '  - held-by: file:./src//a#"one", file:src/a#"two", review',
      '- **C1 (planned)**: Planned.',
      '  - held-by: file:src/lib/b (new)',
      '- **C3 (broken)**: Broken.',
      '  - held-by: file:src/lib/c',
      '- **C1 (duplicate)**: Duplicate.',
      '  - held-by: file:src/lib/d',
      '- **C2 (prefix)**: Prefix.',
      '  - held-by: file:src2/a, file:src/b#bad, file:../src/out, review',
      '## Scenarios',
      '- **S1 (unrelated)**: A scenario.',
      '  - held-by: file:src/a',
      '## Decisions',
      '- **D1 (unrelated)**: A decision.',
      '  - held-by: file:src/a',
    ], { 'src/a': 'one two' });
    const paths = ['./src//', 'src/lib', 'src/', 'src/a', 'src/a/x', 'Src/', 'docs/'];
    const selected = context(from, paths, { matches: true, decisions: true });
    expect(selected.paths).toEqual([
      { path: 'src/', parts: [], constraints: ['C4', 'C1', 'C3'] },
      { path: 'src/lib', parts: [], constraints: ['C1', 'C3'] },
      { path: 'src/a', parts: [], constraints: ['C4'] },
      { path: 'src/a/x', parts: [], constraints: [] },
      { path: 'Src/', parts: [], constraints: [] },
      { path: 'docs/', parts: [], constraints: [] },
    ]);
    expect(ids(selected)).toEqual(['C4', 'C1', 'C3', 'C1', 'C2', 'S1', 'D1']);
    expect(context(from, [], { matches: true })).toEqual(context(from));
  });

  test('keeps line order within a section', () => {
    const plan = ['## Constraints', '- **C2 (b)**: B.', '  - held-by: review', '- **C1 (a)**: A.', '  - held-by: review'];
    expect(ids(context(report(plan)))).toEqual(['C2', 'C1']);
  });

  test('carries the report items unchanged', () => {
    const from = report(PLAN, FILES);
    const c1 = from.items.find((item) => item.id === 'C1');
    expect(context(from).items[1]).toBe(c1);
  });

  test('every item prints whatever the paths', () => {
    const from = report(PLAN, FILES);
    expect(ids(context(from, ['docs/']))).toEqual(ids(context(from)));
    expect(ids(context(from, ['src/report/text.ts', 'src/cli.ts']))).toEqual(ids(context(from)));
  });

  test('with no paths, lists no paths and no parts', () => {
    const selected = context(report(PLAN, FILES));
    expect(selected.paths).toEqual([]);
    expect(selected.parts).toEqual([]);
  });

  test.each<[string, string, string[]]>([
    ['a file part equal to the path', 'src/cli.ts', ['M3']],
    ['a file part, from the directory above it', 'src/', ['M1', 'M2', 'M3']],
    ['a directory part equal to the path', 'src/report/', ['M1']],
    ['a directory part equal to the path written without its "/"', 'src/report', ['M1']],
    ['a path inside a directory part', 'src/report/text.ts', ['M1']],
    ['a path deep inside a directory part', 'src/report/deep/er.ts', ['M1']],
    ['a "(new)" part path', 'src/sync/worker.ts', ['M2']],
    ['a path that meets no part', 'docs/', []],
    ['a path that only shares a prefix with a part', 'src/reporting/', []],
    ['a file a file part only shares a prefix with', 'src/cli.tsx', []],
    ['a path inside a file part', 'src/cli.ts/x', ['M3']],
  ])('meets %s', (_, path, parts) => {
    expect(context(report(PLAN, FILES), [path]).paths).toEqual([{ path, parts }]);
  });

  test('lists the parts the paths meet once, in Map order, as the report carries them', () => {
    const from = report(PLAN, FILES);
    const selected = context(from, ['src/cli.ts', 'src/report/text.ts', 'src/report/']);
    expect(selected.paths).toEqual([
      { path: 'src/cli.ts', parts: ['M3'] },
      { path: 'src/report/text.ts', parts: ['M1'] },
      { path: 'src/report/', parts: ['M1'] },
    ]);
    expect(selected.parts.map((part) => part.id)).toEqual(['M1', 'M3']);
    expect(selected.parts[0]).toBe(from.items.find((item) => item.id === 'M1'));
  });

  test('shows each path in its usual form, keeping a trailing "/" as given', () => {
    const selected = context(report(PLAN, FILES), ['./src//report/', 'src/./cli.ts', '`docs`']);
    expect(selected.paths.map((each) => each.path)).toEqual(['src/report/', 'src/cli.ts', 'docs']);
  });

  test('lists a path given twice once, where it first appears, after folding it', () => {
    const selected = context(report(PLAN, FILES), ['src/cli.ts', 'docs/', './src/cli.ts']);
    expect(selected.paths.map((each) => each.path)).toEqual(['src/cli.ts', 'docs/']);
  });

  test('keeps "src/report" and "src/report/" apart, as each was given', () => {
    const selected = context(report(PLAN, FILES), ['src/report', 'src/report/']);
    expect(selected.paths.map((each) => each.path)).toEqual(['src/report', 'src/report/']);
  });

  test.each<[string, string]>([
    ['/etc/passwd', 'is absolute'],
    ['C:/x', 'is absolute'],
    ['../outside', 'has a ".." segment'],
    ['src/../../x', 'has a ".." segment'],
    ['src\\cli.ts', 'uses "\\"'],
    ['', 'names no path'],
    ['./', 'names no path'],
  ])('a path %j is a problem that names it', (path, why) => {
    const selected = selectContext(report(PLAN, FILES), ['src/', path]);
    expect(selected).toEqual({ problem: expect.stringContaining(`"${path}" ${why}`) as unknown });
  });

  test('a Map path that cannot be read meets nothing', () => {
    const plan = ['## Map', '- **M1 (bad)**: Bad.', '  - paths: ../up/, src/ok/'];
    const from = report(plan, { 'src/ok/a.ts': '' });
    expect(context(from, ['up/', 'src/ok/a.ts']).paths).toEqual([
      { path: 'up/', parts: [] },
      { path: 'src/ok/a.ts', parts: ['M1'] },
    ]);
  });

  test('a plan with errors still yields its items, and carries the counts check reports', () => {
    const plan = [
      '## Constraints',
      '- **C1 (one-writer)**: Only the worker writes, as [D9 (gone)] says.',
      '  - held-by: file:missing.ts',
      '## Taste',
      '- **T1 (plain)**: Plain.',
    ];
    const from = report(plan);
    expect(from.errors).toBeGreaterThan(0);
    const selected = context(from);
    expect(ids(selected)).toEqual(['C1', 'T1']);
    expect([selected.errors, selected.warnings]).toEqual([from.errors, from.warnings]);
  });

  test('names the plan as the report does', () => {
    expect(context(report(PLAN, FILES)).plan).toBe('keyframes.md');
  });

  test('is pure: the same report and paths give equal contexts, and the report is unchanged', () => {
    const from = report(PLAN, FILES);
    const before = JSON.stringify(from);
    expect(context(from, ['src/'])).toEqual(context(from, ['src/']));
    expect(JSON.stringify(from)).toBe(before);
  });
});

describe('selectScopes', () => {
  const root = report([
    '## Intent', 'Keep notes.',
    '## Map',
    '- **M1 (sync)**: Sync devices.',
    '  - paths: pkg/sync/, docs/ (new)',
    '- **M2 (api)**: Send changes.',
    '  - paths: pkg/api/',
    '## Constraints',
    '- **C1 (local)**: Save locally.',
    '  - held-by: file:pkg/sync/test/order (new)',
  ], { 'pkg/sync/': '', 'pkg/api/': '' });
  const sync = {
    ...report([
      '## Intent', 'Sync devices.',
      '## Map',
      '- **M1 (queue)**: Ordered changes.',
      '  - paths: queue/ (new)',
      '## Constraints',
      '- **C1 (local)**: Keep a local queue.',
      '  - held-by: file:test/order, file:test/next (new)',
      '## Decisions',
      '- **D2 (order)**: Preserve order.',
      '  - because: avoid conflicts.',
      '- **D1 (old)**: Allow changes out of order.',
      '  - because: speed.',
      '  - superseded-by: D2',
    ]),
    plan: 'pkg/sync/keyframes.md', part: 'sync',
  };
  const api = { ...report(['## Taste', '- **T1 (clear)**: Keep errors clear.']), plan: 'pkg/api/keyframes.md', part: 'api' };

  test('keeps the plans in report order, associations in input order and repeated IDs local', () => {
    const result = selectScopes([root, sync, api], root.plan,
      ['pkg/api/new', './pkg//', 'pkg/', 'docs/', 'pkg/sync/test/', 'pkg/syncing/'],
      { matches: true, decisions: true });
    if ('problem' in result) {
      throw new Error(result.problem);
    }
    expect(result.scopes?.map((scope) => [scope.plan, ids(scope)])).toEqual([
      [root.plan, ['C1']], [sync.plan, ['C1', 'D2']], [api.plan, ['T1']],
    ]);
    expect(result.scopes?.map((scope) => scope.paths)).toEqual([
      [
        { path: 'pkg/api/new', parts: ['M2'], constraints: [] },
        { path: 'pkg/', parts: ['M1', 'M2'], constraints: ['C1'] },
        { path: 'docs/', parts: ['M1'], constraints: [] },
        { path: 'pkg/sync/test/', parts: ['M1'], constraints: ['C1'] },
        { path: 'pkg/syncing/', parts: [], constraints: [] },
      ],
      [
        { path: 'pkg/', parts: ['M1'], constraints: ['C1'] },
        { path: 'pkg/sync/test/', parts: [], constraints: ['C1'] },
      ],
      [
        { path: 'pkg/api/new', parts: [], constraints: [] },
        { path: 'pkg/', parts: [], constraints: [] },
      ],
    ]);
    expect(result.scopes?.[1]?.items[0]?.heldBy?.[0]?.path).toBe('test/order');
    expect(result).toMatchObject({ errors: 1, warnings: 1 });
  });

  test('compares ancestor claims and local pointers from a part, preserving input spelling', () => {
    const parent = { ...root, plan: '../../keyframes.md' };
    const here = { ...sync, plan: 'keyframes.md' };
    const result = selectScopes([parent, here], here.plan, ['test/order'], { matches: true }, [], 'pkg/sync');
    expect(result).toMatchObject({
      plan: here.plan,
      scopes: [
        { plan: parent.plan, paths: [{ path: 'test/order', parts: ['M1'], constraints: ['C1'] }] },
        { plan: here.plan, paths: [{ path: 'test/order', parts: [], constraints: ['C1'] }] },
      ],
    });
  });

  test('pairs aliases with their physical paths before discarding repeated arguments', () => {
    const result = selectScopes([root, sync], root.plan, ['docs/', './docs/', 'alias/'], { matches: true },
      ['docs', 'docs', 'pkg/sync/test/']);
    expect(result).toMatchObject({
      scopes: [
        { paths: [{ path: 'docs/', parts: ['M1'] }, { path: 'alias/', parts: ['M1'], constraints: ['C1'] }] },
        { paths: [{ path: 'alias/', parts: [], constraints: ['C1'] }] },
      ],
    });
  });

  test('retains all standing items with no paths and keeps matches out of the session hook', () => {
    const result = selectScopes([root, sync], sync.plan, [], { matches: true });
    expect(result).toMatchObject({ scopes: [
      { paths: [], items: [{ text: 'Save locally.' }] },
      { paths: [], items: [{ text: 'Keep a local queue.' }] },
    ] });
    expect(selectScopes([root], root.plan, [])).toEqual(context(root));
  });
});

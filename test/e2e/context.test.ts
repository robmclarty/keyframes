import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, expect, test } from 'vitest';

import { buildScratch, runBin } from '../helpers/scratch.js';

// S4 (context-for-paths) in keyframes.md: a harness runs context with the paths a step touches and
// gets the plan's principles, constraints, scenarios and taste, with the Map parts each path meets.

let root = '';

beforeAll(() => {
  root = buildScratch();
}, 60_000);

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

// What the plan's author writes, under the heading it goes under.
const WRITTEN: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['## Intent', ['Tally keeps score at board game nights, on one phone passed around the table.']],
  ['## Principles', ['- **P1 (quick-at-the-table)**: Recording a game takes less time than setting up the next.']],
  [
    '## Map',
    ['- **M1 (scoring)**: The scoring screen and what it writes.', '  - paths: src/scoring/ (new)'],
  ],
  ['## Constraints', ['- **C1 (one-scorer)**: Only the scoring screen writes scores.', '  - held-by: review']],
  ['## Scenarios', ['- **S1 (tied-game)**: Two players tie, and both see the tie.', '  - held-by: review']],
  [
    '## Decisions',
    ['- **D1 (on-the-phone)**: Scores live on the phone.', "  - because: game night happens where the wifi doesn't."],
  ],
  ['## Taste', ['- **T1 (big-buttons)**: Buttons big enough to hit after a few drinks.']],
];

/** The plan with `lines` written under `heading`, below the comment the template left there. */
const writeUnder = (plan: string, heading: string, lines: readonly string[]): string => {
  const at = plan.indexOf(`\n${heading}\n`);
  const end = plan.indexOf('\n-->\n', at);
  if (at === -1 || end === -1) {
    throw new Error(`the template has no "${heading}" with a comment under it`);
  }
  const cut = end + '\n-->\n'.length;
  return `${plan.slice(0, cut)}\n${lines.join('\n')}\n${plan.slice(cut)}`;
};

test('context for paths', () => {
  const dir = join(root, 'tally');
  mkdirSync(dir);
  const keyframes = (...args: string[]) => runBin(root, dir, ...args);
  const path = join(dir, 'keyframes.md');

  expect(keyframes('init')).toMatchObject({ status: 0, stderr: '' });
  writeFileSync(path, WRITTEN.reduce((text, [heading, lines]) => writeUnder(text, heading, lines), readFileSync(path, 'utf8')));

  const { status, stdout, stderr } = keyframes('context', 'src/scoring/screen.ts', 'docs/', '--json');
  expect({ status, stderr }).toEqual({ status: 0, stderr: '' });
  const context = JSON.parse(stdout) as {
    items: { id: string; section: string }[];
    paths: { path: string; parts: string[] }[];
    parts: { id: string; paths: { path: string; result: string }[] }[];
  };
  expect(context.items.map(({ id, section }) => [id, section])).toEqual([
    ['P1', 'principles'],
    ['C1', 'constraints'],
    ['S1', 'scenarios'],
    ['T1', 'taste'],
  ]);
  expect(context.paths).toEqual([
    { path: 'src/scoring/screen.ts', parts: ['M1'] },
    { path: 'docs/', parts: [] },
  ]);
  expect(context.parts).toMatchObject([{ id: 'M1', paths: [{ path: 'src/scoring/', result: 'planned' }] }]);
  expect(stdout).not.toContain('on-the-phone');
});

test('context switches compose on a plan with errors, with diagnostics kept separate', () => {
  const dir = join(root, 'broken');
  mkdirSync(dir);
  writeFileSync(join(dir, 'keyframes.md'), [
    '## Intent',
    'Score a game.',
    '## Constraints',
    '- **C1 (scores)**: Scores stay local.',
    '  - held-by: file:src/save.ts',
    '## Decisions',
    '- **D1 (phone)**: Use the phone.',
    '  - because: pocket-sized.',
  ].join('\r\n'));
  const keyframes = (...args: string[]) => runBin(root, dir, 'context', ...args);
  const stderr = 'keyframes.md has 1 error; run keyframes check to see it\n';
  expect(keyframes('--brief', 'src/', '--matches', '--decisions')).toMatchObject({
    status: 0,
    stderr,
    stdout: '## Constraints\n\n- **C1 (scores)**: Scores stay local.\n\n## Decisions\n\n- **D1 (phone)**: Use the phone.\n\n## Paths\n\n- src/: none · constraints: C1\n',
  });
  const full = keyframes('--decisions', '--json', '--matches', 'src/');
  expect(full).toMatchObject({ status: 0, stderr });
  expect(JSON.parse(full.stdout)).toMatchObject({
    items: [{ id: 'C1' }, { id: 'D1', because: 'pocket-sized.' }],
    paths: [{ path: 'src/', parts: [], constraints: ['C1'] }],
    errors: 1,
  });
  expect(keyframes('--brief', '--json')).toMatchObject({ status: 2, stdout: '' });
});

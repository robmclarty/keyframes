import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, expect, test } from 'vitest';

import { buildScratch } from '../helpers/scratch.js';

/** Run the examples in the guides, so a stale command or a lost exit code fails here. */
const example = (guide: string, language: string): string => {
  const text = readFileSync(new URL(`../../docs/${guide}.md`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  const block = text.split(`\`\`\`${language}\n`)[1]?.split('\n```')[0];
  if (!block) {
    throw new Error(`Missing ${language} example in ${guide}`);
  }
  return block;
};

let root = '';

beforeAll(() => {
  root = buildScratch();
  const installed = join(root, 'node_modules/@robmclarty/keyframes');
  mkdirSync(installed, { recursive: true });
  for (const name of ['package.json', 'bin', 'dist']) {
    renameSync(join(root, name), join(installed, name));
  }
  writeFileSync(join(root, 'gate.mjs'), example('getting-started', 'js'));
}, 60_000);

afterAll(() => {
  if (root) {
    rmSync(root, { recursive: true, force: true });
  }
});

/** Launch a documented Node command the way a caller in the project root would. */
const node = (...args: string[]) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8' });

test.each(['agents', 'getting-started'])('the %s hook supplies each item once, keeping diagnostics separate', (guide) => {
  writeFileSync(join(root, 'keyframes.md'), [
    '## Intent', 'Notes.',
    '## Constraints', '- **C1 (writer)**: One writer.', '  - held-by: file:missing.ts',
    '## Decisions', '- **D1 (store)**: Store locally.', '  - because: offline editing matters.',
  ].join('\n'));
  const { hooks } = JSON.parse(example(guide, 'json')) as {
    hooks: { SessionStart: { matcher: string; hooks: { type: string; command: string }[] }[] };
  };
  const context: string[] = [];
  for (const event of hooks.SessionStart) {
    if (new RegExp(event.matcher).test('startup')) {
      for (const hook of event.hooks) {
        const [program, ...args] = hook.command.split(' ');
        expect([hook.type, program]).toEqual(['command', 'node']);
        const result = node(...args);
        expect(result.status).toBe(0);
        expect(result.stderr).toBe('keyframes.md has 1 error; run keyframes check to see it\n');
        context.push(result.stdout);
      }
    }
  }
  expect(context).toEqual(['## Constraints\n\n- **C1 (writer)**: One writer.\n\n## Decisions\n\n- **D1 (store)**: Store locally.\n']);
});

test.each([
  ['default', 2000],
  ['plan', 2500],
  ['flag', 2100],
] as const)('the guide uses the %s word budget and keeps the strict verdict', (source, budget) => {
  const plan = source === 'default' ? '' : '\n## Decisions\n- **D1 (room)**: Allow more.\n  - because: collecting rules.\n  - budget: words 2500';
  const flags = source === 'flag' ? ['--budget=words:2100'] : [];
  const start = '## Intent\nNotes.';
  const base = (start + plan).split(/\s+/).length;
  const threshold = budget * 9 / 10;
  for (const [count, left] of [
    [threshold - 1, undefined], [threshold, budget - threshold], [budget - 10, 10], [budget, 0], [budget + 1, undefined],
  ] as const) {
    writeFileSync(join(root, 'keyframes.md'), start + ' text'.repeat(count - base) + plan);
    const result = node('gate.mjs', ...flags);
    expect(result.status).toBe(count > budget ? 1 : 0);
    expect(result.stderr).toBe(left === undefined ? '' : `${String(left)} words left\n`);
    expect(JSON.parse(result.stdout)).toMatchObject({ words: { count, budget } });
  }
}, 30_000);

test('the guide preserves unrelated failures, including no report', () => {
  const path = join(root, 'keyframes.md');
  writeFileSync(path, '## Intent\n' + 'text '.repeat(1796) + '[D1 (missing)]');
  const result = node('gate.mjs');
  expect(result.status).toBe(1);
  expect(result.stderr).toBe('200 words left\n');
  expect(result.stdout).toContain('broken-citation');
  rmSync(path);
  expect(node('gate.mjs')).toMatchObject({ status: 2, stdout: '', stderr: expect.stringContaining('no keyframes.md') });
});

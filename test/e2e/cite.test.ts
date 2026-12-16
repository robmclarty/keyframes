import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, expect, test } from 'vitest';

import { buildScratch, runBin } from '../helpers/scratch.js';

const PLAN = '## Constraints\n- **C1 (one-writer)**: One.\n- **C2 (no-logs)**: Two.\n';
const RULES = '// [C1 (single-writer)]\n// [C9 (no-logs)]\n// [D4 (other-plan)]\n';
const FINDINGS = [
  'test/rules.ts:1:4  stale-citation  [C1 (single-writer)] cites C1, now [C1 (one-writer)]',
  'test/rules.ts:2:4  moved-citation  [C9 (no-logs)] has no C9, did you mean [C2 (no-logs)]?',
  'test/rules.ts:3:4  unknown-citation  [D4 (other-plan)] has no matching ID or slug, check keyframes.md',
  '',
].join('\n');

let root = '';

beforeAll(() => {
  root = buildScratch();
  for (const [dir, ending] of [[root, '\n'], [join(root, 'copy'), '\r\n']] as const) {
    mkdirSync(join(dir, 'test'), { recursive: true });
    writeFileSync(join(dir, 'keyframes.md'), PLAN.replaceAll('\n', ending));
    writeFileSync(join(dir, 'test', 'rules.ts'), RULES.replaceAll('\n', ending));
  }
}, 60_000);

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

/** Feed the built command a message on stdin as a commit hook would. */
const stdin = (input: string) =>
  spawnSync(process.execPath, [join(root, 'bin', 'keyframes.js'), 'cite', '--stdin'], { cwd: root, input, encoding: 'utf8' });

test('cite reports the same findings in a file and on stdin, including CRLF and a BOM', () => {
  for (const dir of [root, join(root, 'copy')]) {
    expect(runBin(root, dir, 'cite', 'test/rules.ts')).toMatchObject({ status: 1, stdout: FINDINGS, stderr: '' });
  }
  expect(stdin(`\uFEFF${RULES.replaceAll('\n', '\r\n')}`)).toMatchObject({
    status: 1, stdout: FINDINGS.replaceAll('test/rules.ts', '<stdin>'), stderr: '',
  });
});

test('cite --stdin is silent on empty input and accepts exactly 1 MiB', () => {
  const full = '[C1 (one-writer)]'.padEnd(1024 * 1024);
  for (const input of ['', full]) {
    expect(stdin(input)).toMatchObject({ status: 0, stdout: '', stderr: '' });
  }
});

test('cite --stdin rejects the first excess byte even when the writer keeps the pipe open', async () => {
  const child = spawn(process.execPath, [join(root, 'bin', 'keyframes.js'), 'cite', '--stdin'], {
    cwd: root,
    timeout: 4000,
  });
  let stdout = '';
  let stderr = '';
  child.stdout.setEncoding('utf8').on('data', (text: string) => { stdout += text; });
  child.stderr.setEncoding('utf8').on('data', (text: string) => { stderr += text; });
  child.stdin.write('x'.repeat(1024 * 1024 + 1));
  const [status] = await once(child, 'close');
  expect({ status, stdout, stderr }).toEqual({ status: 2, stdout: '', stderr: expect.stringContaining('<stdin> exceeds 1 MiB') });
});

import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, expect, test } from 'vitest';

import { run } from '../../src/cli.js';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const BASE = mkdtempSync(join(tmpdir(), 'keyframes-cite-'));
const ROOT = join(BASE, 'site');
const BUILD = '.plumbbob/intent.md';

beforeAll(() => {
  mkdirSync(join(ROOT, '.plumbbob'), { recursive: true });
  writeFileSync(join(ROOT, 'KEYFRAMES.md'), '## Decisions\n- **D13 (held-decisions)**: Check.\n');
  writeFileSync(join(ROOT, BUILD), '[D13 (reads-through-check)]');
  writeFileSync(join(ROOT, '-two words'), '[D13 (held-decisions)]');
  writeFileSync(join(BASE, 'outside'), '[D13 (held-decisions)]');
  symlinkSync(join(BASE, 'outside'), join(ROOT, 'link'));
});

afterAll(() => {
  rmSync(BASE, { recursive: true, force: true });
});

/** Capture the full verdict of cite, which takes the working directory as root. */
const cite = (cwd: string, ...args: string[]) => {
  const start = process.cwd();
  process.chdir(cwd);
  let stdout = '';
  let stderr = '';
  try {
    const code = run(['cite', ...args], {
      stdout: (text) => { stdout += text; },
      stderr: (text) => { stderr += text; },
    });
    return { code, stdout, stderr };
  } finally {
    process.chdir(start);
  }
};

test('a build plan with a conflicting citation is checked only if selected', () => {
  expect(cite(ROOT, './-two words')).toEqual({ code: 0, stdout: '', stderr: '' });
  expect(cite(ROOT, './-two words', BUILD)).toEqual({
    code: 1,
    stdout: `${BUILD}:1:1  stale-citation  [D13 (reads-through-check)] cites D13, now [D13 (held-decisions)]\n`,
    stderr: '',
  });
});

test('a bad second file leaves no partial verdict, including a symlink outside the repo', () => {
  for (const file of ['link', 'missing', 'keyframes.md']) {
    const { code, stdout, stderr } = cite(ROOT, BUILD, file);
    expect({ code, stdout }).toEqual({ code: 2, stdout: '' });
    expect(stderr).toMatch(/^keyframes: .+\n$/);
    expect(stderr).toContain(file);
  }
});

test.each([[], ['--stdin', 'file'], ['--stdin', '--stdin'], ['--stdin=x'], ['--unknown'], ['--strict'], ['--json']])(
  'cite rejects invalid arguments with one diagnostic (%#)',
  (...args) => {
    expect(cite(ROOT, ...args)).toEqual({ code: 2, stdout: '', stderr: expect.stringMatching(/^keyframes: .+\n$/) });
  },
);

test('the pointer tests cite D13 correctly and contain four C1 examples for a different plan', () => {
  const { code, stdout, stderr } = cite(REPO, 'src/repo/__tests__/repo.test.ts');
  expect({ code, stderr }).toEqual({ code: 1, stderr: '' });
  const lines = stdout.trimEnd().split('\n');
  expect(lines).toHaveLength(4);
  for (const line of lines) {
    expect(line).toContain('stale-citation  [C1 (one-writer)] cites C1, now [C1 (read-only-check)]');
  }
});

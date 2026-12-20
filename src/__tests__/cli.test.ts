import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import { run } from '../cli.js';
import { SNIPPET, template } from '../init/index.js';

const VERSION = (
  JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as {
    version: string;
  }
).version;

/**
 * Runs the CLI on a whole command line, such as `keyframes check --json`, capturing its exit code
 * and both streams. The line splits on spaces, so no argument here contains one. `write` stands in
 * for stdout's own writing, so a test can make it fail.
 */
const cli = (line: string, write: (text: string) => void = () => {}) => {
  const [, ...argv] = line.split(' ');
  let stdout = '';
  let stderr = '';
  const code = run(argv, {
    stdout: (text) => {
      write(text);
      stdout += text;
    },
    stderr: (text) => {
      stderr += text;
    },
  });
  return { code, stdout, stderr };
};

describe('help', () => {
  test.each([
    'keyframes --help',
    'keyframes -h',
    'keyframes help',
    'keyframes check --help',
    'keyframes frob --help',
  ])('%s prints the usage to stdout and exits 0', (line) => {
    const { code, stdout, stderr } = cli(line);
    expect(code).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain('keyframes init [dir]');
    expect(stdout).toContain('keyframes check [dir] [--json] [--strict]');
    expect(stdout).toContain('keyframes context [path…] [--brief] [--decisions] [--matches] [--json]');
    expect(stdout).toContain('keyframes cite <file…>');
    expect(stdout).toContain('keyframes cite --stdin');
    expect(stdout).toContain('keyframes --help | --version');
    expect(stdout).toContain('--isolated to skip parent lookup');
    expect(stdout).toContain('every checked plan');
    expect(stdout).toContain('The default depth budget is 2');
    expect(stdout).toContain('Multi-plan context JSON uses schema version 2');
    expect(stdout).toContain('2  a usage or read problem, or an unexpected error');
  });
});

describe('version', () => {
  test.each(['keyframes --version', 'keyframes check --version'])(
    '%s prints the package version and exits 0',
    (line) => {
      expect(cli(line)).toEqual({ code: 0, stdout: `${VERSION}\n`, stderr: '' });
    },
  );
});

describe('usage problems exit 2, say what is wrong, and show the usage', () => {
  test.each([
    ['keyframes', 'missing a command'],
    ['keyframes frob', 'unknown command "frob"'],
    ['keyframes --frob', 'unknown flag "--frob"'],
    ['keyframes -v', 'unknown flag "-v"'],
    ['keyframes check --jsn', 'unknown flag "--jsn"'],
    ['keyframes init --json', "init doesn't take --json"],
    ['keyframes check a b', 'check takes one directory, not 2'],
    ['keyframes check --isolated=false', '--isolated takes no value'],
    ['keyframes context --isolated=yes', '--isolated takes no value'],
    ['keyframes init --isolated', "init doesn't take --isolated"],
    ['keyframes context --brief --json', 'context takes either --brief or --json'],
    ['keyframes context --brief=yes', '--brief takes no value'],
    ['keyframes context --matches=yes', '--matches takes no value'],
    ['keyframes context --decisions=no', '--decisions takes no value'],
    ['keyframes context --strict', "context doesn't take --strict"],
    ['keyframes context --budget=map:8', "context doesn't take --budget"],
    ['keyframes check --budget', '--budget takes a value, as in --budget=map:8'],
    ['keyframes check --json=yes', '--json takes no value'],
  ])('%s', (line, problem) => {
    const { code, stdout, stderr } = cli(line);
    expect(code).toBe(2);
    expect(stdout).toBe('');
    expect(stderr).toMatch(new RegExp(`^keyframes: ${problem}\n\nUsage:\n`));
  });
});

describe('a context path that escapes the root, has a backslash or is empty is a usage problem', () => {
  test.each([
    ['keyframes context /etc', '"/etc" is absolute; paths are relative to the repo root'],
    ['keyframes context src ../up', '"../up" has a ".." segment; paths stay inside the repo'],
    ['keyframes context src\\api', '"src\\api" uses "\\"; paths use "/"'],
    ['keyframes context ', '"" names no path'],
  ])('%s exits 2, saying why, and shows the usage', (line, problem) => {
    const { code, stdout, stderr } = cli(line);
    expect({ code, stdout }).toEqual({ code: 2, stdout: '' });
    expect(stderr.startsWith(`keyframes: ${problem}`)).toBe(true);
    expect(stderr).toMatch(/\n\nUsage:\n/);
  });
});

// The trees the check commands run on, in a scratch directory the tests run from, so each command
// line names its tree as a short relative path.
const TREES: Readonly<Record<string, string | Uint8Array>> = {
  'warns/keyframes.md': '## Intent\nWhy.\n## Taste\n- **T1**: No slug.\n',
  'notes/keyframes.md': '## Intent\nWhy.\n## Taste\n* **T1 (calm)**: A star bullet.\n',
  'fails/keyframes.md': '## Intent\nWhy.\n## Taste\n- **T1 (calm)**: Per [T9 (gone)].\n',
  'upper/KEYFRAMES.md': '## Intent\nWhy.\n',
  'binary/keyframes.md': new Uint8Array([0x23, 0x20, 0xff, 0x0a]),
  'empty/README.md': '',
  'blank/README.md': '',
  'here/README.md': '',
  'ctx/keyframes.md': [
    '## Intent',
    'Why.',
    '## Map',
    '- **M1 (api)**: The API.',
    '  - paths: src/api/',
    '## Taste',
    '- **T1 (calm)**: Calm.',
    '## Decisions',
    '- **D1 (node)**: Node.',
    '  - because: it works.',
    '',
  ].join('\n'),
  'ctx/src/api/a.ts': '',
  'declares/keyframes.md': [
    '## Intent',
    'Why.',
    '## Taste',
    '- **T1 (calm)**: Calm.',
    '- **T2 (short)**: Short.',
    '## Decisions',
    '- **D1 (one-taste)**: One taste item is plenty.',
    '  - because: it keeps the example small.',
    '  - budget: taste 1',
    '',
  ].join('\n'),
  'twice/keyframes.md': '## Intent\nWhy.\n## Taste\n- **T1 (a)**: Per [T8 (gone)] and [T9 (gone)].\n',
};

let scratch = '';
const START = process.cwd();

beforeAll(() => {
  scratch = mkdtempSync(join(tmpdir(), 'keyframes-cli-'));
  for (const [path, body] of Object.entries(TREES)) {
    mkdirSync(join(scratch, path, '..'), { recursive: true });
    writeFileSync(join(scratch, path), body);
  }
  process.chdir(scratch);
});

afterAll(() => {
  process.chdir(START);
  rmSync(scratch, { recursive: true, force: true });
});

describe('check exits by what it found', () => {
  test.each([
    ['keyframes check warns', 0, 'missing-slug'],
    ['keyframes check warns --strict', 1, 'missing-slug'],
    ['keyframes --strict check warns', 1, 'missing-slug'],
    ['keyframes check notes --strict', 0, 'alternate-form'],
    ['keyframes check fails', 1, 'broken-citation'],
  ])('%s exits %i, reporting %s', (line, code, found) => {
    const result = cli(line);
    expect(result.code).toBe(code);
    expect(result.stderr).toBe('');
    expect(result.stdout).toMatch(/^keyframes\.md\n\nintent {8}yes\n/);
    expect(result.stdout).toContain(`  ${found}  `);
  });

  test('keyframes check fails --json writes one JSON object instead', () => {
    const { code, stdout, stderr } = cli('keyframes check fails --json');
    expect({ code, stderr }).toEqual({ code: 1, stderr: '' });
    expect(JSON.parse(stdout)).toMatchObject({ schema_version: 1, plan: 'keyframes.md', errors: 1 });
  });

  test('keyframes check upper --strict finds KEYFRAMES.md, with a note that never fails the run', () => {
    expect(cli('keyframes check upper --strict')).toEqual({
      code: 0,
      stdout: [
        'KEYFRAMES.md',
        '',
        'intent        yes',
        'words         3 of 2000',
        '',
        'KEYFRAMES.md:1  note  alternate-form  "KEYFRAMES.md" reads fine; the usual form is "keyframes.md"',
        '',
        '1 note',
        '',
      ].join('\n'),
      stderr: '',
    });
  });
});

describe('check --budget adjusts a budget for the run', () => {
  test('a lower budget warns, a later flag wins, and the words row shows the budget in force', () => {
    const lowered = cli('keyframes check upper --strict --budget=words:2');
    expect(lowered.code).toBe(1);
    expect(lowered.stdout).toContain('words         3 of 2\n');
    expect(lowered.stdout).toContain('the plan has 3 words outside code and comments; the budget is 2, set by --budget');
    expect(cli('keyframes check upper --strict --budget=words:2 --budget=words:3,map:8').code).toBe(0);
  });

  test('the report names each adjusted budget with its default, and only those', () => {
    const { stdout } = cli('keyframes check upper --budget=map:8,words:2000,item:80');
    expect(stdout).toContain('budgets       item 80 (--budget; default 60) · map 8 (--budget; default 7)\n');
    expect(cli('keyframes check upper').stdout).not.toContain('budgets');
    const json = JSON.parse(cli('keyframes check upper --json --budget=map:8').stdout) as Record<string, unknown>;
    expect(json['adjusted_budgets']).toEqual([{ name: 'map', budget: 8, default: 7, source: 'flag' }]);
  });

  test('a repeated flag still wins where it last appears', () => {
    const { code, stdout } = cli('keyframes check upper --strict --budget=words:3 --budget=words:2 --budget=words:3');
    expect(code).toBe(0);
    expect(stdout).toContain('words         3 of 3\n');
  });

  test('a bad budget is a usage problem, found before the plan is looked for', () => {
    const { code, stderr } = cli('keyframes check no-such-dir --budget=frob:3');
    expect(code).toBe(2);
    expect(stderr).toContain('keyframes: --budget: "frob" isn\'t a budget');
  });

  test.each([
    ['keyframes check upper --budget=frob:3', '"frob" isn\'t a budget; the budgets are words, item, principles'],
    ['keyframes check upper --budget=map:0', '"map:0" needs a whole number above zero, as in map:7'],
    ['keyframes check upper --budget=map', '"map" needs a whole number above zero, as in map:7'],
  ])('%s exits 2, saying what is wrong with it', (line, problem) => {
    const { code, stdout, stderr } = cli(line);
    expect({ code, stdout }).toEqual({ code: 2, stdout: '' });
    expect(stderr).toContain(`keyframes: --budget: ${problem}`);
  });
});

describe('a plan declares its own budgets, and every command reads them', () => {
  test('keyframes check uses the declared budget with no flag, and says which Decision set it', () => {
    const { code, stdout } = cli('keyframes check declares --strict');
    expect(code).toBe(1);
    expect(stdout).toContain('budgets       taste 1 (D1; default 12)\n');
    expect(stdout).toContain('the plan has 2 taste items; the budget is 1, set by D1');
  });

  test('--budget wins for one run, and the report keeps what the plan declares', () => {
    const { code, stdout } = cli('keyframes check declares --strict --budget=taste:2');
    expect(code).toBe(0);
    expect(stdout).toContain("budgets       taste 2 (--budget, over D1's 1; default 12)\n");
    const json = JSON.parse(cli('keyframes check declares --json').stdout) as Record<string, unknown>;
    expect(json['adjusted_budgets']).toEqual([
      { name: 'taste', budget: 1, default: 12, source: 'plan', decision: 'D1' },
    ]);
  });

  test('keyframes context counts the same warning check does', () => {
    const { code, stdout } = cliIn('declares', 'keyframes context --json');
    expect(code).toBe(0);
    expect(JSON.parse(stdout)).toMatchObject({ errors: 0, warnings: 1 });
  });
});

describe('check exits 2 on a read problem, saying what it is on stderr', () => {
  test.each([
    ['keyframes check', `there's no keyframes.md to check; "keyframes init" writes one`],
    ['keyframes check empty', `there's no keyframes.md to check; "keyframes init" writes one`],
    ['keyframes check gone', "there's no directory gone"],
    ['keyframes check warns/keyframes.md', "warns/keyframes.md isn't a directory"],
    ['keyframes check binary', "keyframes.md isn't UTF-8 text"],
  ])('%s', (line, problem) => {
    expect(cli(line)).toEqual({ code: 2, stdout: '', stderr: `keyframes: ${problem}\n` });
  });
});

describe('an unexpected error prints one line and exits 2', () => {
  test.each(['keyframes --help', 'keyframes check warns'])('%s, when writing to stdout fails', (line) => {
    const { code, stderr } = cli(line, () => {
      throw new Error('stdout is closed:\n  EPIPE');
    });
    expect({ code, stderr }).toEqual({ code: 2, stderr: 'keyframes: stdout is closed: EPIPE\n' });
  });
});

/** What init prints once it has written `plan`: one line saying where the snippet goes, then the snippet. */
const wrote = (plan: string): string =>
  `Wrote ${plan}. For session hooks and temporary budgets, see https://github.com/robmclarty/keyframes/blob/main/docs/getting-started.md\nPaste this into the file your agents already read, such as AGENTS.md or CLAUDE.md:\n\n${SNIPPET}`;

describe('init writes a starter plan only where there is none', () => {
  test('keyframes init blank writes the template, titled blank, and prints the snippet; check then exits 0 with only no-intent', () => {
    expect(cli('keyframes init blank')).toEqual({ code: 0, stdout: wrote(join('blank', 'keyframes.md')), stderr: '' });
    expect(readFileSync(join('blank', 'keyframes.md'), 'utf8')).toBe(template('blank'));
    const { code, stdout } = cli('keyframes check blank');
    expect(code).toBe(0);
    expect(stdout).toContain('  no-intent  ');
    expect(stdout).toMatch(/\n1 warning\n$/);
  });

  test('keyframes init, from a directory with no plan, writes keyframes.md there', () => {
    process.chdir('here');
    try {
      expect(cli('keyframes init')).toEqual({ code: 0, stdout: wrote('keyframes.md'), stderr: '' });
      expect(readFileSync('keyframes.md', 'utf8')).toBe(template('here'));
    } finally {
      process.chdir('..');
    }
  });

  test.each([
    ['keyframes init warns', 'keyframes.md already exists; init never overwrites a plan'],
    ['keyframes init upper', 'KEYFRAMES.md already exists; init never overwrites a plan'],
    ['keyframes init gone', "there's no directory gone"],
    ['keyframes init warns/keyframes.md', "warns/keyframes.md isn't a directory"],
  ])('%s exits 2, writing nothing', (line, problem) => {
    const before = readFileSync(join('warns', 'keyframes.md'), 'utf8');
    expect(cli(line)).toEqual({ code: 2, stdout: '', stderr: `keyframes: ${problem}\n` });
    expect(readFileSync(join('warns', 'keyframes.md'), 'utf8')).toBe(before);
    expect(readdirSync('upper')).toEqual(['KEYFRAMES.md']);
  });
});

/** Runs `line` from `dir` inside the scratch directory, as context always reads the working directory. */
const cliIn = (dir: string, line: string) => {
  process.chdir(dir);
  try {
    return cli(line);
  } finally {
    process.chdir(scratch);
  }
};

describe('context prints the items that apply to the paths, from the working directory', () => {
  test('keyframes context prints the items and no paths', () => {
    expect(cliIn('ctx', 'keyframes context')).toEqual({
      code: 0,
      stdout: '## Taste\n\n- **T1 (calm)**: Calm.\n',
      stderr: '',
    });
  });

  test('keyframes context ./src//api/a.ts docs/ names the parts each path meets, in its usual form', () => {
    expect(cliIn('ctx', 'keyframes context ./src//api/a.ts docs/')).toEqual({
      code: 0,
      stdout: '## Taste\n\n- **T1 (calm)**: Calm.\n\n## Paths\n\n- src/api/a.ts: M1 (api)\n- docs/: none\n',
      stderr: '',
    });
  });

  test('keyframes context src/ --json writes one JSON object instead', () => {
    const { code, stdout, stderr } = cliIn('ctx', 'keyframes context src/ --json');
    expect({ code, stderr }).toEqual({ code: 0, stderr: '' });
    expect(JSON.parse(stdout)).toMatchObject({
      schema_version: 1,
      plan: 'keyframes.md',
      items: [{ id: 'T1' }],
      paths: [{ path: 'src/', parts: ['M1'] }],
      parts: [{ id: 'M1' }],
      errors: 0,
      warnings: 0,
    });
  });

  test('keyframes --json context gone/ takes the flag before the command, and a path that need not exist', () => {
    const { code, stdout } = cliIn('ctx', 'keyframes --json context gone/');
    expect(code).toBe(0);
    expect(JSON.parse(stdout)).toMatchObject({ paths: [{ path: 'gone/', parts: [] }] });
  });

  test('keyframes context, on a plan with an error, still prints and exits 0, with one line on stderr', () => {
    expect(cliIn('fails', 'keyframes context')).toEqual({
      code: 0,
      stdout: '## Taste\n\n- **T1 (calm)**: Per [T9 (gone)].\n',
      stderr: 'keyframes.md has 1 error; run keyframes check to see it\n',
    });
  });

  test('keyframes context --json, on a plan with an error, carries its count', () => {
    const { code, stdout, stderr } = cliIn('fails', 'keyframes context --json');
    expect({ code, stderr }).toEqual({ code: 0, stderr: 'keyframes.md has 1 error; run keyframes check to see it\n' });
    expect(JSON.parse(stdout)).toMatchObject({ errors: 1, warnings: 0 });
  });

  test('keyframes context, on a plan with two errors, says how many', () => {
    expect(cliIn('twice', 'keyframes context').stderr).toBe('keyframes.md has 2 errors; run keyframes check to see them\n');
  });

  test('keyframes context, on a plan with only a warning, says nothing on stderr', () => {
    expect(cliIn('warns', 'keyframes context')).toEqual({ code: 0, stdout: '## Taste\n\n- **T1**: No slug.\n', stderr: '' });
  });

  test.each([
    ['empty', `there's no keyframes.md to check; "keyframes init" writes one`],
    ['binary', "keyframes.md isn't UTF-8 text"],
  ])('keyframes context, in %s, exits 2 on a read problem', (dir, problem) => {
    expect(cliIn(dir, 'keyframes context')).toEqual({ code: 2, stdout: '', stderr: `keyframes: ${problem}\n` });
  });

  test('keyframes context src/, beside KEYFRAMES.md, finds the plan in any case', () => {
    expect(cliIn('upper', 'keyframes context src/')).toEqual({ code: 0, stdout: '## Paths\n\n- src/: none\n', stderr: '' });
  });
});

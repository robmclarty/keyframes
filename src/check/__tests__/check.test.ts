import { describe, expect, test } from 'vitest';

import { memoryRepo, type Repo } from '../../repo/index.js';
import { BUDGETS, check, exitCode, findPlan, readBudgets, type Report } from '../index.js';

/** A plan from its lines, each ending in a newline. */
const md = (...lines: string[]): string => lines.map((line) => `${line}\n`).join('');

/** The report on a plan, from its lines, against `files`. */
const report = (lines: readonly string[], files: Readonly<Record<string, string>> = {}): Report =>
  check({ name: 'keyframes.md', text: md(...lines) }, memoryRepo(files));

/** Each finding's line and code. */
const codes = (lines: readonly string[], files?: Readonly<Record<string, string>>): [number, string][] =>
  report(lines, files).findings.map(({ line, code }) => [line, code]);

/** `count` words, each `w`. */
const words = (count: number): string => Array.from({ length: count }, () => 'w').join(' ');

const INTENT = ['## Intent', 'Why it exists.'];

/** A decision's lines, superseded or not. */
const decision = (index: number, superseded: boolean): string[] => [
  `- **D${String(index)} (d${String(index)})**: A decision.`,
  '  - because: so.',
  ...(superseded ? ['  - superseded-by: D1'] : []),
];

/** A Decision that declares `budget`, with its reason. */
const declares = (id: string, budget: string): string[] => [
  `- **${id} (${id.toLowerCase()})**: Room to grow.`,
  '  - because: a split is not worth it yet.',
  `  - budget: ${budget}`,
];

/** Each finding's message, in report order. */
const messages = (found: Report): string[] => found.findings.map(({ message }) => message);

describe('findPlan', () => {
  test('finds keyframes.md, and reads it as UTF-8 with its BOM', () => {
    expect(findPlan(memoryRepo({ 'keyframes.md': '﻿## Intent\n', 'README.md': '' }))).toEqual({
      plan: { name: 'keyframes.md', text: '## Intent\n' },
    });
  });

  test.each(['KEYFRAMES.md', 'Keyframes.MD'])('finds %s, in any case', (name) => {
    expect(findPlan(memoryRepo({ [name]: 'x' }))).toEqual({ plan: { name, text: 'x' } });
  });

  test.each<[string, Repo, string]>([
    ['no plan', memoryRepo({ 'README.md': '' }), `there's no keyframes.md to check; "keyframes init" writes one`],
    [
      'two names that differ only in case',
      memoryRepo({ 'keyframes.md': '', 'KEYFRAMES.md': '' }),
      'KEYFRAMES.md and keyframes.md differ only in case, so neither is read as the plan; keep one',
    ],
    ['a directory', memoryRepo({ 'keyframes.md/': '' }), "keyframes.md isn't a file"],
    ['bytes that are not UTF-8', memoryRepo({ 'keyframes.md': new Uint8Array([0x23, 0xff, 0x0a]) }), "keyframes.md isn't UTF-8 text"],
  ])('%s is a read problem', (_, repo, problem) => {
    expect(findPlan(repo)).toEqual({ problem });
  });

  test('a plan that cannot be read is a read problem, naming the error code', () => {
    const repo = memoryRepo({ 'keyframes.md': '' });
    const locked: Repo = {
      ...repo,
      read: () => {
        throw Object.assign(new Error('EACCES: permission denied, open /abs/keyframes.md'), { code: 'EACCES' });
      },
    };
    expect(findPlan(locked)).toEqual({ problem: "keyframes.md can't be read (EACCES)" });
  });
});

describe('the plan name', () => {
  test('another case reads fine, with a note on line 1', () => {
    const { plan, findings } = check({ name: 'KEYFRAMES.md', text: md(...INTENT) }, memoryRepo({}));
    expect(plan).toBe('KEYFRAMES.md');
    expect(findings).toEqual([
      {
        line: 1,
        severity: 'note',
        code: 'alternate-form',
        message: '"KEYFRAMES.md" reads fine; the usual form is "keyframes.md"',
      },
    ]);
  });
});

describe('counts', () => {
  test('a section is counted when it has a heading or an item, in the table order', () => {
    const { sections, intent } = report([
      '## Taste',
      '## Notes',
      '- **C1 (stray)**: A constraint outside its section.',
      '## Intent',
      'Why.',
    ]);
    expect(intent).toBe(true);
    expect(sections).toEqual([
      {
        name: 'constraints',
        items: 1,
        breakdown: [
          ['linked', 0],
          ['planned', 0],
          ['review', 0],
          ['unlinked', 1],
          ['broken', 0],
        ],
      },
      { name: 'taste', items: 0, breakdown: [] },
    ]);
  });

  test('Map parts count their paths and what they resolved to', () => {
    const { sections } = report(
      [
        '## Map',
        '- **M1 (api)**: The API.',
        '  - paths: src/api/, src/jobs/ (new), src/gone/',
        '- **M2 (idea)**: A concept, with no paths.',
      ],
      { 'src/api/x.ts': '' },
    );
    expect(sections).toEqual([
      {
        name: 'map',
        items: 2,
        breakdown: [
          ['paths', 3],
          ['planned', 1],
          ['broken', 1],
        ],
      },
    ]);
  });

  test('Constraints and Scenarios count their statuses', () => {
    const { sections } = report(
      [
        '## Constraints',
        '- **C1 (a)**: Linked.',
        '  - held-by: file:a.ts',
        '- **C2 (b)**: Planned.',
        '  - held-by: file:b.ts (new)',
        '- **C3 (c)**: Review.',
        '  - held-by: review',
        '- **C4 (d)**: Unlinked.',
        '- **C5 (e)**: Broken.',
        '  - held-by: file:e.ts',
        '## Scenarios',
        '- **S1 (f)**: Linked.',
        '  - held-by: file:a.ts, review',
      ],
      { 'a.ts': '' },
    );
    expect(sections[1]?.alsoReview).toBe(1);
    expect(sections.map(({ name, items, breakdown }) => [name, items, breakdown.map(([, count]) => count)])).toEqual([
      ['constraints', 5, [1, 1, 1, 1, 1]],
      ['scenarios', 1, [1, 0, 0, 0, 0]],
    ]);
  });

  test('Decisions count the active, the superseded and the held, Questions and Ideas the open and the resolved', () => {
    const { sections } = report([
      '## Decisions',
      '- **D1 (old)**: Old.',
      '  - because: then.',
      '  - superseded-by: D2',
      '- **D2 (new)**: New.',
      '  - because: now.',
      '  - held-by: review',
      '## Questions',
      '- **Q1 (open)**: Open?',
      '- **Q2 (settled)**: Settled?',
      '  - resolved-by: D2',
      '## Ideas',
      '- **I1 (someday)**: Someday.',
    ]);
    expect(sections.map(({ name, breakdown }) => [name, breakdown])).toEqual([
      ['decisions', [['active', 1], ['superseded', 1], ['linked', 0], ['planned', 0], ['review', 1], ['broken', 0]]],
      ['questions', [['open', 1], ['resolved', 1]]],
      ['ideas', [['open', 1], ['resolved', 0]]],
    ]);
  });

  test('an Intent with nothing in it is no intent', () => {
    expect(report(['## Intent', '<!-- say why -->']).intent).toBe(false);
    expect(report([]).intent).toBe(false);
  });
});

describe('items', () => {
  test('every item carries its text, its sub-lines in their usual form, and what they resolved to', () => {
    const { items } = report(
      [
        '## Map',
        '- **M1 (api)**: The API,',
        '  across two lines.',
        '  - Path: src/api/, src/jobs/ (new)',
        '## Constraints',
        '* __C3 (One Writer):__ Only the sync worker writes.',
        '  - because: two writers',
        '    disagreed.',
        '  - held by: file:test/w.ts#"one writer", review',
        '- **C4**: No slug.',
        '## Decisions',
        '- **D1 (postgres)**: Postgres.',
        '  - because: we knew it.',
        '  - superseded-by: [D2 (sqlite)]',
        '- **D2 (sqlite)**: SQLite.',
        '  - because: one file.',
        '## Ideas',
        '- **I1 (viewer)**: A viewer.',
        '  - resolved-by: not a decision',
      ],
      { 'src/api/x.ts': '', 'test/w.ts': 'one writer' },
    );
    const none = { slug: undefined, because: undefined, paths: undefined, heldBy: undefined, status: undefined };
    const unsettled = { supersededBy: undefined, resolvedBy: undefined };
    expect(items).toEqual([
      {
        ...none,
        ...unsettled,
        id: 'M1',
        slug: 'api',
        section: 'map',
        line: 2,
        text: 'The API,\nacross two lines.',
        paths: [
          { path: 'src/api/', result: 'resolved' },
          { path: 'src/jobs/', result: 'planned' },
        ],
      },
      {
        ...none,
        ...unsettled,
        id: 'C3',
        slug: 'one-writer',
        section: 'constraints',
        line: 6,
        text: 'Only the sync worker writes.',
        because: 'two writers\ndisagreed.',
        heldBy: [
          { pointer: 'file:test/w.ts#"one writer"', result: 'resolved', path: 'test/w.ts' },
          { pointer: 'review', result: 'review' },
        ],
        status: 'linked',
      },
      { ...none, ...unsettled, id: 'C4', section: 'constraints', line: 10, text: 'No slug.', status: 'unlinked' },
      {
        ...none,
        ...unsettled,
        id: 'D1',
        slug: 'postgres',
        section: 'decisions',
        line: 12,
        text: 'Postgres.',
        because: 'we knew it.',
        supersededBy: 'D2',
      },
      { ...none, ...unsettled, id: 'D2', slug: 'sqlite', section: 'decisions', line: 15, text: 'SQLite.', because: 'one file.' },
      {
        ...none,
        ...unsettled,
        id: 'I1',
        slug: 'viewer',
        section: 'ideas',
        line: 18,
        text: 'A viewer.',
        resolvedBy: 'not a decision',
      },
    ]);
  });
});

describe('budgets', () => {
  test('the whole file warns past 2000 words outside code and comments, on line 1', () => {
    const at = (body: readonly string[]) => report([...INTENT, ...body]);
    // The intent is 5 words: "##", "Intent", "Why", "it", "exists.".
    expect(at([words(1995)]).words).toEqual({ count: 2000, budget: 2000 });
    expect(at([words(1995)]).findings).toEqual([]);
    expect(at([words(1996)]).findings).toEqual([
      {
        line: 1,
        severity: 'warning',
        code: 'over-budget',
        message: 'the plan has 2001 words outside code and comments; the budget is 2000',
      },
    ]);
    const hidden = ['```', words(50), '```', `<!-- ${words(50)} -->`, `\`${words(50)}\` w`];
    expect(at(hidden).words.count).toBe(6);
  });

  test("an item's text warns past 60 words, on the item's line, whatever its sub-lines hold", () => {
    const item = (count: number) => [
      ...INTENT,
      '## Principles',
      `- **P1 (long)**: ${words(count - 5)}`,
      `  ${words(5)}`,
      `  - because: ${words(100)}`,
    ];
    expect(codes(item(60))).toEqual([]);
    expect(report(item(61)).findings).toEqual([
      { line: 4, severity: 'warning', code: 'over-budget', message: "P1's text has 61 words; the budget is 60" },
    ]);
  });

  test.each([
    ['principles', 'P', 7, 'principles'],
    ['map', 'M', 7, 'parts'],
    ['constraints', 'C', 12, 'constraints'],
    ['scenarios', 'S', 10, 'scenarios'],
    ['taste', 'T', 12, 'taste items'],
    ['questions', 'Q', 10, 'open questions'],
    ['ideas', 'I', 10, 'open ideas'],
  ])('%s warn past %s items, on the heading', (section, letter, limit, noun) => {
    const plan = (count: number) => [
      ...INTENT,
      `## ${section}`,
      ...Array.from({ length: count }, (_, index) => `- **${letter}${String(index + 1)} (x${String(index)})**: An item.`),
    ];
    expect(codes(plan(limit))).toEqual([]);
    expect(report(plan(limit + 1)).findings).toEqual([
      {
        line: 3,
        severity: 'warning',
        code: 'over-budget',
        message: `the plan has ${String(limit + 1)} ${noun}; the budget is ${String(limit)}`,
      },
    ]);
  });

  test('only active Decisions and open Questions count', () => {
    const decisions = (active: number) => [
      ...INTENT,
      '## Decisions',
      ...Array.from({ length: 25 }, (_, index) => decision(index + 1, index >= active)).flat(),
    ];
    expect(codes(decisions(20))).toEqual([]);
    expect(report(decisions(21)).findings.map(({ message }) => message)).toEqual([
      'the plan has 21 active decisions; the budget is 20',
    ]);
    const questions = [
      ...INTENT,
      '## Decisions',
      '- **D1 (d)**: Decided.',
      '  - because: so.',
      '## Questions',
      ...Array.from({ length: 12 }, (_, index) => [
        `- **Q${String(index + 1)} (q${String(index)})**: A question?`,
        ...(index < 2 ? ['  - resolved-by: D1'] : []),
      ]).flat(),
    ];
    expect(codes(questions)).toEqual([]);
  });

  test('items with no heading of their own warn on the first of them', () => {
    const plan = [
      ...INTENT,
      ...Array.from({ length: 8 }, (_, index) => `- **P${String(index + 1)} (p${String(index)})**: Loose.`),
    ];
    expect(codes(plan).filter(([, code]) => code === 'over-budget')).toEqual([[3, 'over-budget']]);
  });
});

describe('adjusted budgets', () => {
  /** A plan with `count` Map parts, then the lines of its Decisions. */
  const plan = (count: number, ...decisions: string[]): string[] => [
    ...INTENT,
    '## Map',
    ...Array.from({ length: count }, (_, index) => `- **M${String(index + 1)} (m${String(index)})**: A part.`),
    '## Decisions',
    ...decisions,
  ];
  /** The report on `lines`, with `flag` as --budget set it. */
  const run = (lines: readonly string[], flag: Parameters<typeof check>[2] = {}): Report =>
    check({ name: 'keyframes.md', text: md(...lines) }, memoryRepo({}), flag);

  test('a flag raises a budget for the run, and a breach says the flag set it', () => {
    expect(run(plan(8), { map: 8 }).findings).toEqual([]);
    expect(messages(run(plan(9), { map: 8 }))).toEqual(['the plan has 9 parts; the budget is 8, set by --budget']);
    expect(run(plan(8), { map: 8 }).adjustedBudgets).toEqual([{ name: 'map', budget: 8, default: 7, source: 'flag' }]);
    expect(run(plan(7), { ...BUDGETS }).adjustedBudgets).toEqual([]);
  });

  test('a Decision raises a budget for every run, and a breach names the Decision', () => {
    expect(run(plan(8, ...declares('D1', 'map 8'))).findings).toEqual([]);
    expect(run(plan(8, ...declares('D1', 'map 8'))).adjustedBudgets).toEqual([
      { name: 'map', budget: 8, default: 7, source: 'plan', decision: 'D1' },
    ]);
    expect(run(plan(9, ...declares('D1', 'map 8'))).findings).toEqual([
      { line: 3, severity: 'warning', code: 'over-budget', message: 'the plan has 9 parts; the budget is 8, set by D1' },
    ]);
  });

  test('one line declares several budgets, and each is in force', () => {
    const found = run(plan(1, ...declares('D1', 'words 12, item 1')));
    expect(found.words.budget).toBe(12);
    expect(found.adjustedBudgets.map((each) => [each.name, each.budget, each.decision])).toEqual([
      ['words', 12, 'D1'],
      ['item', 1, 'D1'],
    ]);
    expect(messages(found)).toEqual([
      `the plan has ${String(found.words.count)} words outside code and comments; the budget is 12, set by D1`,
      "M1's text has 2 words; the budget is 1, set by D1",
      "D1's text has 3 words; the budget is 1, set by D1",
    ]);
  });

  test('the flag wins over the plan, and the report keeps what the plan declares', () => {
    const lines = plan(9, ...declares('D1', 'map 8'));
    expect(run(lines, { map: 9 }).findings).toEqual([]);
    expect(run(lines, { map: 9 }).adjustedBudgets).toEqual([
      { name: 'map', budget: 9, default: 7, source: 'flag', overrides: { budget: 8, decision: 'D1' } },
    ]);
    // Back on the default, it's still listed: the run didn't check against what the plan says.
    expect(run(lines, { map: 7 }).adjustedBudgets).toEqual([
      { name: 'map', budget: 7, default: 7, source: 'flag', overrides: { budget: 8, decision: 'D1' } },
    ]);
    expect(messages(run(lines, { map: 7 }))).toEqual(['the plan has 9 parts; the budget is 7, set by --budget']);
    // A flag that asks for what the plan declares changes nothing, so the plan is still the source.
    expect(run(lines, { map: 8 }).adjustedBudgets).toEqual([
      { name: 'map', budget: 8, default: 7, source: 'plan', decision: 'D1' },
    ]);
  });

  test('a superseded Decision declares nothing, and a declared default adjusts nothing', () => {
    const superseded = plan(
      8,
      ...declares('D1', 'map 8'),
      '  - superseded-by: D2',
      '- **D2 (d2)**: Seven after all.',
      '  - because: the split happened.',
    );
    expect(run(superseded).adjustedBudgets).toEqual([]);
    expect(messages(run(superseded))).toEqual(['the plan has 8 parts; the budget is 7']);
    const same = run(plan(7, ...declares('D1', 'map 7')));
    expect({ adjusted: same.adjustedBudgets, findings: same.findings }).toEqual({ adjusted: [], findings: [] });
  });

  test('a flag-form pair reads the same, with a note', () => {
    const found = run(plan(8, ...declares('D1', 'map:8')));
    expect(found.adjustedBudgets).toMatchObject([{ name: 'map', budget: 8, source: 'plan' }]);
    expect(found.findings).toEqual([
      { line: 15, severity: 'note', code: 'alternate-form', message: '"map:8" reads fine; the usual form is "map 8"' },
    ]);
  });

  test.each([
    [
      'parts 8',
      `"parts" isn't a budget; the budgets are words, item, principles, map, constraints, scenarios, decisions, taste, questions, ideas, depth; the usual form is - budget: map 8`,
    ],
    ['8', `"8" isn't a budget; the budgets are words, item, principles, map, constraints, scenarios, decisions, taste, questions, ideas, depth; the usual form is - budget: map 8`],
    ['map 0', '"map 0" needs a whole number above zero, as in - budget: map 7'],
    ['map 8.5', '"map 8.5" needs a whole number above zero, as in - budget: map 7'],
    ['map -1', '"map -1" needs a whole number above zero, as in - budget: map 7'],
    ['words', '"words" needs a whole number above zero, as in - budget: words 2000'],
    ['', `D1's "budget:" is empty; the usual form is - budget: map 8`],
    ['map 8, map 9', 'D1 sets map twice; keep one "map <count>"'],
  ])('budget: %s is bad-budget, an error, and sets nothing it cannot read', (budget, message) => {
    const found = run(plan(1, ...declares('D1', budget)));
    expect(found.findings).toEqual([{ line: 8, severity: 'error', code: 'bad-budget', message }]);
    expect(found.adjustedBudgets.filter(({ budget: count }) => count !== 8)).toEqual([]);
    expect(exitCode(found, false)).toBe(1);
  });

  test('a budget two Decisions set is bad-budget on the second, and the first stands', () => {
    const found = run(plan(8, ...declares('D1', 'map 8'), ...declares('D2', 'map 9, item 80')));
    expect(found.findings).toEqual([
      {
        line: 18,
        severity: 'error',
        code: 'bad-budget',
        message: 'D2 sets map, which D1 already sets on line 15; keep one, or mark D1 superseded-by: D2',
      },
    ]);
    expect(found.adjustedBudgets.map((each) => [each.name, each.budget, each.decision])).toEqual([
      ['item', 80, 'D2'],
      ['map', 8, 'D1'],
    ]);
  });

  test('a declaration without a reason is missing-because, as on any Decision', () => {
    expect(codes(plan(1, '- **D1 (d1)**: Room to grow.', '  - budget: map 8'))).toEqual([[6, 'missing-because']]);
  });

  test('readBudgets sets the pairs it names over the base, and says what is wrong with a bad one', () => {
    expect(readBudgets('map:8, words:2500')).toEqual({ budgets: { map: 8, words: 2500 } });
    expect(readBudgets('item:80', { map: 8 })).toEqual({ budgets: { map: 8, item: 80 } });
    expect(readBudgets('maps:8')).toMatchObject({ problem: expect.stringContaining('"maps" isn\'t a budget') as string });
    expect(readBudgets('map:8.5')).toMatchObject({ problem: expect.stringContaining('whole number above zero') as string });
    expect(readBudgets('map:8:9')).toMatchObject({ problem: expect.stringContaining('whole number above zero') as string });
  });
});

describe('findings', () => {
  test('sort by line, then code, then message, with notes after errors and warnings', () => {
    expect(
      codes([
        '## Intent',
        '## Constraints',
        '* **C1 (a)**: [C9 (x)] and [C1 (b)], with [C8 (y)].',
        '- **C1 (dup)**: Again.',
        '* **C2**: No slug.',
      ]),
    ).toEqual([
      [1, 'no-intent'],
      [3, 'broken-citation'],
      [3, 'broken-citation'],
      [3, 'slug-mismatch'],
      [4, 'duplicate-id'],
      [5, 'missing-slug'],
      [3, 'alternate-form'],
      [5, 'alternate-form'],
    ]);
    expect(messages(report(['## Intent', 'x', '- [C9 (x)] and [C8 (y)]']))).toEqual([
      '[C8 (y)] cites C8, but no item has that ID',
      '[C9 (x)] cites C9, but no item has that ID',
    ]);
  });

  test('the counts of errors, warnings and notes match the findings', () => {
    const { errors, warnings, notes } = report(['## Constraints', '* **C1 (a)**: [C9 (x)].']);
    expect({ errors, warnings, notes }).toEqual({ errors: 1, warnings: 1, notes: 1 });
  });
});

describe('exitCode', () => {
  test.each([
    [{ errors: 0, warnings: 0, notes: 0 }, false, 0],
    [{ errors: 0, warnings: 0, notes: 3 }, true, 0],
    [{ errors: 0, warnings: 2, notes: 0 }, false, 0],
    [{ errors: 0, warnings: 2, notes: 0 }, true, 1],
    [{ errors: 1, warnings: 0, notes: 0 }, false, 1],
  ])('%j with --strict %s exits %i', (counts, strict, code) => {
    expect(exitCode({ ...report([]), ...counts }, strict)).toBe(code);
  });
});

test('a depth budget must be an exact JSON integer', () => {
  const huge = '9'.repeat(320);
  expect(readBudgets('depth:' + huge)).toMatchObject({ problem: expect.stringContaining('9007199254740991') });
  expect(readBudgets('depth:9007199254740991')).toEqual({ budgets: { depth: Number.MAX_SAFE_INTEGER } });
  const invalid = report([...INTENT, ...declares('D1', 'depth ' + huge)]);
  expect(invalid.findings.map((f) => f.code)).toContain('bad-budget');
  expect(invalid.adjustedBudgets).toEqual([]);
});

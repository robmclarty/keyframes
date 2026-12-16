import { describe, expect, test, vi } from 'vitest';

import { memoryRepo } from '../../repo/index.js';
import { checkCitations } from '../index.js';

const PLAN = [
  '## Constraints',
  '- **C01 (One Writer)**: Only one writer.',
  '  - held-by: file:missing',
  '- **C2 (café)**: A café.',
  '- **C3**: No slug.',
  '## Questions',
  '- **Q1 (shared)**: A question?',
  '  - resolved-by: D1',
  '## Decisions',
  '- **D1 (shared)**: A past decision.',
  '  - superseded-by: D2',
  '- **D2 (current)**: A decision.',
  '## Ideas',
  '- **I1 (future)**: An idea.',
  '  - resolved-by: D1',
].join('\n');

/** Findings for the text a caller passes to cite, including plan items with unrelated errors. */
const cited = (text: string): string => {
  const result = checkCitations(PLAN, memoryRepo({}), () => Buffer.from(text));
  if ('problem' in result) {
    throw new Error(result.problem);
  }
  return result.output;
};

describe('full citations outside a plan', () => {
  test('reads the same variants, resolved and superseded items, and silently ignores noncitations', () => {
    expect(cited([
      '[ c001(ONE_writer) ] [C2 (cafe\u0301)] [C1 (One Writer)]',
      '[Q1 (shared)] [D1 (shared)] [I1 (future)]',
      'C1 [C1] [Z1 (other)] [C0 (other)] [C<n> (slug)] [C3 (open)',
      '[C1 (no',
      'match)]',
    ].join('\n'))).toBe('');
  });

  test('keeps every plausible repair in plan order, even when the written ID is present', () => {
    expect(cited('[C1 (shared)]\n[C9 (shared)]\n[D2 (café)]')).toBe([
      '<stdin>:1:1  stale-citation  [C1 (shared)] cites C1, now [C1 (one-writer)]. Check whether you meant [Q1 (shared)], [D1 (shared)]',
      '<stdin>:2:1  unknown-citation  [C9 (shared)] has no C9 and a slug shared by [Q1 (shared)], [D1 (shared)], check keyframes.md',
      '<stdin>:3:1  stale-citation  [D2 (café)] cites D2, now [D2 (current)]. Check whether you meant [C2 (café)]',
      '',
    ].join('\n'));
  });

  test('unreadable slugs never match, even on a slugless item, and slug is no special placeholder', () => {
    expect(cited('[C3 (bad!)]\n[C9 ()]\n[C3 (slug)]')).toBe([
      '<stdin>:1:1  stale-citation  [C3 (bad!)] cites C3, add a slug to C3 in keyframes.md',
      '<stdin>:2:1  unknown-citation  [C9 ()] has no matching ID or slug, check keyframes.md',
      '<stdin>:3:1  stale-citation  [C3 (slug)] cites C3, add a slug to C3 in keyframes.md',
      '',
    ].join('\n'));
  });

  test('counts code points in raw comments, strings, inline code and fences, stripping the BOM', () => {
    const output = cited('\uFEFF😀\t[C1 (a)]😀[C1 (b)]\r\n<!-- [C9 (a)] -->\n"[C9 (b)]"\n`[C9 (c)]`\n~~~\n[C9 (d)]\n~~~');
    expect(output.match(/<stdin>:\d+:\d+/g)).toEqual([
      '<stdin>:1:3', '<stdin>:1:12', '<stdin>:2:6', '<stdin>:3:2', '<stdin>:4:2', '<stdin>:6:1',
    ]);
  });

  test('a duplicate normalized ID stops lookup before any read', () => {
    const input = vi.fn(() => Buffer.from(''));
    expect(checkCitations(`${PLAN}\n## Constraints\n- **C1 (other)**: Duplicate.`, memoryRepo({}), input))
      .toEqual({ problem: expect.stringContaining('keyframes check') });
    expect(input).not.toHaveBeenCalled();
  });
});

describe('citation input validation', () => {
  test('deduplicates normalized file names before reading, in UTF-16 order', () => {
    const names = ['x/b', 'x/Z', 'x/😀', 'x/\uE000'];
    const repo = memoryRepo(Object.fromEntries(names.map((name) => [name, '[C9 (ghost)]'])));
    const read = vi.fn(repo.read);
    const result = checkCitations(PLAN, { ...repo, read }, ['./x//b', ...names, 'x/./Z']);
    expect(read.mock.calls.flat()).toEqual(['x/Z', 'x/b', 'x/😀', 'x/\uE000']);
    expect(result).toEqual({ output: expect.stringMatching(/^x\/Z:.*\nx\/b:.*\nx\/😀:.*\nx\/\uE000:.*\n$/) });
  });

  test.each([' doc', 'doc ', '`doc`'])('reads the literal file %j even beside a clean doc', (name) => {
    const repo = memoryRepo({ doc: '', [name]: '[C9 (ghost)]' });
    expect(checkCitations(PLAN, repo, [name])).toEqual({
      output: expect.stringContaining(`${name}:1:1  unknown-citation`),
    });
  });

  test.each(['', '/root', '../file', 'file/', 'a\\b', 'File', 'dir', '*.md'])('rejects %j', (name) => {
    const repo = memoryRepo({ file: '', 'dir/': '', 'text.md': '' });
    expect(checkCitations(PLAN, repo, [name])).toEqual({ problem: expect.any(String) });
  });

  test('reports the first read failure without exposing system errors or earlier findings', () => {
    const repo = memoryRepo({ a: '[C3 (slug)]', b: '', c: '' });
    const read = (name: string) => {
      if (name === 'a') {
        return repo.read(name);
      }
      throw new Error('denied\n/private/path');
    };
    expect(checkCitations(PLAN, { ...repo, read }, ['c', 'b', 'a'])).toEqual({
      problem: "b can't be read. Check that the input is readable",
    });
  });

  test.each([
    [Buffer.from([0xff]), 'UTF-8'],
    [Buffer.from('x\0y'), 'NUL'],
    [Buffer.from('é'.repeat(524288) + 'x'), '1 MiB'],
  ] as const)('rejects invalid input on disk and stdin (%#)', (bytes, why) => {
    const repo = memoryRepo({ file: bytes });
    for (const input of [['file'], () => bytes]) {
      expect(checkCitations(PLAN, repo, input)).toEqual({ problem: expect.stringContaining(why) });
    }
  });

  test('accepts empty files and up to 1 MiB each before decoding', () => {
    const bytes = Buffer.from('é'.repeat(524288));
    const repo = memoryRepo({ empty: '', first: bytes, second: bytes });
    expect(checkCitations(PLAN, repo, ['empty', 'first', 'second'])).toEqual({ output: '' });
  });
});

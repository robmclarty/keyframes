import { describe, expect, test } from 'vitest';

import { readItems } from '../../items/index.js';
import { memoryRepo } from '../../repo/index.js';
import { scan } from '../../scan/index.js';
import { checkCitations, referenceId, resolveCitations, type CitationScope } from '../index.js';

/** A single plan parsed with the same normalization as a project tree. */
const plan = (
  path: string,
  text: string,
  target: CitationScope['target'],
  parent?: CitationScope,
): CitationScope => ({
  plan: `${path}keyframes.md`,
  ...(path === '' ? {} : { part: path.slice(0, -1) }),
  items: readItems(scan(text).lines).items,
  ancestors: parent === undefined ? [] : [parent, ...parent.ancestors],
  target,
});

/** Map edges are lazy. Only consultation of the broken sibling should fail. */
const project = () => {
  const root = plan('', [
    '## Constraints',
    '- **C1 (global)**: Everywhere.',
    '- **C2 (unique)**: Shared.',
    '## Decisions',
    '- **D1 (root)**: One.',
    '- **D2 (same)**: Two.',
    '## Map',
    '- **M1 (sync)**: Worker.',
    '- **M2 (editor)**: Editor.',
    '- **M3 (shortcut)**: Queue.',
    '- **M4 (several)**: Multiple paths.',
    '- **M5 (café-part)**: One.',
    '- **M6 (Café_part)**: Two.',
    '- **M7 (broken)**: Duplicate IDs.',
    '- **M8 (alias)**: Same as sync.',
    '- **M9 (unreadable)**: Cannot read.',
  ].join('\n'), ({ id }) => {
    if (id === 'M9') {
      throw new Error("unreadable/keyframes.md can't be read");
    }
    if (id === 'M4') {
      return 'ambiguous';
    }
    return new Map([
      ['M1', sync], ['M2', editor], ['M3', queue], ['M5', sync],
      ['M6', editor], ['M7', broken], ['M8', sync],
    ]).get(id);
  });
  const sync = plan('sync/', [
    '## Decisions',
    '- **D1 (worker)**: Local.',
    '- **D2 (same)**: Local.',
    '## Constraints',
    '- **C1 (ordered)**: Local.',
    '## Map',
    '- **M1 (café-queue)**: Queue.',
    '- **M2 (editor)**: No plan.',
  ].join('\n'), ({ id }) => id === 'M1' ? queue : undefined, root);
  const queue = plan('sync/café-queue/', [
    '## Decisions',
    '- **D3 (nested)**: Nested.',
    '## Constraints',
    '- **C1 (fifo)**: Queue.',
  ].join('\n'), () => undefined, sync);
  const editor = plan('editor/', '## Decisions\n- **D1 (ui)**: UI.', () => undefined, root);
  const broken = plan('broken/', '## Decisions\n- **D1 (a)**: One.\n- **D01 (b)**: Two.', () => undefined, root);
  return { root, sync, queue, editor };
};

/** Read only the supplied prose within a prepared scope. */
const prose = (scope: CitationScope, text: string) => resolveCitations(scan(text).lines, scope.items, scope);

/** Resolve a reference and reveal which plan the check will report for its target. */
const reference = (scope: CitationScope, value: string, supersede = false) => {
  const head = supersede ? '## Decisions\n- **D9 (then)**: Then.' : '## Questions\n- **Q1 (why)**: Why?';
  const { lines } = scan(`${head}\n  - ${supersede ? 'superseded' : 'resolved'}-by: ${value}`);
  const { items } = readItems(lines);
  const targets: string[] = [];
  const findings = resolveCitations(lines, items, scope, (item, path) => targets.push(`${item.id}:${path}`));
  return { targets, findings };
};

describe('scoped plan citations', () => {
  const { root, sync, queue, editor } = project();

  test('unqualified lookup searches upward by both ID and slug, never downward', () => {
    expect(prose(queue, '[C1 (fifo)] [C1 (ordered)] [C1 (global)] [C2 (unique)]')).toEqual([]);
    expect(prose(root, '[D3 (nested)]')).toMatchObject([{ code: 'broken-citation' }]);
    expect(prose(queue, '[C1] [C7]')).toMatchObject([{ code: 'alternate-form', message: expect.stringContaining('[C1 (fifo)]') }]);
    expect(prose(queue, '[C1 (old)]')).toMatchObject([{
      code: 'slug-mismatch',
      message: expect.stringMatching(/fifo.*sync\/café-queue\/keyframes.md.*ordered.*sync\/keyframes.md.*global.*keyframes.md/),
    }]);
  });

  test('a bracketed path ending in an unknown slugless ID can be a link', () => {
    expect(prose(root, '[Amazon/S3](url) [https://example.org/C1](url) [sync/C99]')).toEqual([]);
    expect(prose(root, '[sync/C1]')).toMatchObject([{ code: 'alternate-form' }]);
  });

  test('named lookup allows siblings, cousins, aliases and an explicit root', () => {
    expect(prose(editor, '[sync/C1 (ordered)] [alias/C1 (ordered)] [sync/café-queue/C1 (fifo)]')).toEqual([]);
    expect(prose(queue, '[/editor/D1 (ui)] [/C1 (global)] [sync/C1 (ordered)]')).toEqual([]);
    expect(prose(sync, '[alias/C1 (ordered)]')).toMatchObject([{
      code: 'alternate-form', message: expect.stringContaining('bare: [C1 (ordered)]'),
    }]);
    expect(prose(root, '`[broken/D1 (a)]` <!-- [unreadable/C9 (b)] -->')).toEqual([]);
  });

  test.each([
    ['[editor/D1 (ui)]', /M2 .*sync\/keyframes.md.*reaches no plan/],
    ['[absent/D1 (a)]', /missing.*Map/],
    ['[sync/shortcut/D3 (nested)]', /shortcut.*missing.*sync\/keyframes.md/],
    ['[sync/C2 (unique)]', /no item.*sync\/keyframes.md/],
    ['[café-part/C1 (global)]', /ambiguous.*M5, M6/],
    ['[several/D1 (ui)]', /multiple plans/],
    ['[broken/D1 (a)]', /duplicate ID/],
    ['[sync//D1 (worker)]', /invalid part/],
  ])('does not guess when resolving %s', (written, reason) => {
    expect(prose(queue, written)).toMatchObject([{ code: 'broken-citation', message: expect.stringMatching(reason) }]);
  });

  test('qualified variants use NFC and preserve qualification in repairs', () => {
    expect(prose(root, '[sYnC/CAFE\u0301-QUEUE/c1 (FIFO)]')).toEqual([]);
    for (const value of ['café_queue/C1 (fifo)', 'café queue/C1 (fifo)', 'café-queue/C01 (fifo)']) {
      expect(prose(root, `[sync/${value}]`)).toMatchObject([{ code: 'alternate-form' }]);
    }
    expect(prose(sync, '[/editor/D1(ui)]')).toMatchObject([{
      code: 'alternate-form', message: expect.stringContaining('[/editor/D1 (ui)]'),
    }]);
    expect(prose(root, '[sync/C1 (global)]')).toMatchObject([{
      code: 'slug-mismatch', message: expect.stringContaining('(ordered) in sync/keyframes.md'),
    }]);
  });

  test('references target Decisions in the nearest scope, ancestors or other branches', () => {
    expect(reference(sync, 'D2')).toEqual({ targets: ['Q1:sync/keyframes.md'], findings: [] });
    expect(reference(sync, '/D2')).toEqual({ targets: ['Q1:keyframes.md'], findings: [] });
    expect(reference(editor, 'sync/D1', true)).toEqual({ targets: ['D9:sync/keyframes.md'], findings: [] });
    expect(reference(editor, 'sync/café-queue/D3').targets).toEqual(['Q1:sync/café-queue/keyframes.md']);
    expect(referenceId('[/sYnC/D01 (worker)]')).toBe('D1');
    const exact = reference(sync, '[D1 (root)]');
    expect(exact.targets).toEqual(['Q1:keyframes.md']);
    expect(exact.findings).toMatchObject([{ code: 'alternate-form', message: expect.not.stringMatching(/- resolved-by: D1$/) }]);
    expect(reference(sync, '[/editor/D1 (ui)]').findings).toMatchObject([{
      code: 'alternate-form', message: expect.stringMatching(/- resolved-by: \/editor\/D1$/),
    }]);
  });

  test('neither a root alias nor a relative name lets a descendant settle or supersede an item', () => {
    for (const value of ['café-queue/D3', '/shortcut/D3', '/sync/café-queue/D3']) {
      for (const supersede of [false, true]) {
        expect(reference(sync, value, supersede)).toMatchObject({
          targets: [], findings: [{ code: 'bad-reference', message: expect.stringMatching(/below.*move.*sync\/café-queue/) }],
        });
      }
    }
    for (const value of ['sync/C1', 'several/D1', 'missing/D2', 'editor/D1', 'sync//D1']) {
      expect(reference(sync, value)).toMatchObject({ targets: [], findings: [{ code: 'bad-reference' }] });
    }
  });
});

/** Check raw text from the supplied invocation scope. */
const stdin = (scope: CitationScope, raw: string) => checkCitations('', memoryRepo({}), () => Buffer.from(raw), scope);

describe('scoped external citations', () => {
  const { root, sync } = project();

  test('file location never changes the invocation scope, including in raw comments', () => {
    const text = '// [C1 (ordered)] [sync/C01(ORDERED)] [sync/C<n> (slug)]\r\n[/C1 (global)] [sync/C1]';
    const repo = memoryRepo({ 'sync/code': text });
    expect(checkCitations('', repo, ['sync/code'], root)).toEqual({
      output: 'sync/code:1:4  stale-citation  [C1 (ordered)] cites C1, now [C1 (global)]\n',
    });
    expect(stdin(sync, text)).toEqual({ output: '' });
    expect(stdin(root, '[sync/cafe\u0301_queue/C1(fifo)]')).toEqual({ output: '' });
  });

  test('repairs list only eligible scopes in order and identify missing qualifiers', () => {
    expect(stdin(sync, '[C1 (old)]')).toEqual({ output: expect.stringContaining('now [C1 (ordered)], now [/C1 (global)]') });
    expect(stdin(sync, '[D9 (same)]')).toEqual({ output: expect.stringContaining('shared by [D2 (same)], [/D2 (same)]') });
    expect(stdin(sync, '[D9 (root)]')).toEqual({ output: expect.stringContaining('did you mean [/D1 (root)]?') });
    expect(stdin(root, '😀[sync/D9 (worker)]')).toEqual({
      output: '<stdin>:1:2  moved-citation  [sync/D9 (worker)] has no D9, did you mean [sync/D1 (worker)]?\n',
    });
    expect(stdin(root, '[sync/D9 (root)]')).toEqual({ output: expect.stringContaining('no matching ID or slug, check sync/keyframes.md') });
    expect(stdin(sync, '[editor/D1 (ui)]')).toEqual({ output: expect.stringMatching(/unknown-citation.*reaches no plan/) });
  });

  test('only a consulted plan can block a verdict, and failures discard earlier output', () => {
    const repo = memoryRepo({ first: '[D9 (unknown)]', second: '[broken/D1 (a)]' });
    expect(checkCitations('', repo, ['first'], root)).toEqual({ output: expect.stringContaining('unknown-citation') });
    expect(checkCitations('', repo, ['first', 'second'], root)).toEqual({ problem: expect.stringMatching(/duplicate IDs.*broken/) });
    expect(() => stdin(root, '[unreadable/D1 (a)]')).toThrow('unreadable/keyframes.md');
  });
});

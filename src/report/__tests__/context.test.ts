import { describe, expect, test } from 'vitest';

import { check } from '../../check/index.js';
import { selectContext, selectScopes, type Context } from '../../context/index.js';
import { memoryRepo } from '../../repo/index.js';
import { renderContextJson, renderContextText } from '../index.js';

/** The context for `paths` on a plan, from its lines, against `files`. */
const context = (lines: readonly string[], paths: readonly string[] = [], files: Readonly<Record<string, string>> = {}): Context => {
  const selected = selectContext(
    check({ name: 'keyframes.md', text: lines.map((line) => `${line}\n`).join('') }, memoryRepo(files)),
    paths,
  );
  if ('problem' in selected) {
    throw new Error(selected.problem);
  }
  return selected;
};

describe('the context text', () => {
  test('prints each section with items under its heading, and nothing past the items when the plan is clean', () => {
    const text = renderContextText(
      context(['## Intent', 'Why.', '## Taste', '- **T1 (quiet)**: Quiet.', '## Principles', '- **P1 (dull)**: Dull.']),
    );
    expect(text).toBe(['## Principles', '', '- **P1 (dull)**: Dull.', '', '## Taste', '', '- **T1 (quiet)**: Quiet.', ''].join('\n'));
  });

  test('leaves out a section with no items', () => {
    expect(renderContextText(context(['## Constraints', '## Taste', '- **T1 (quiet)**: Quiet.']))).toBe(
      '## Taste\n\n- **T1 (quiet)**: Quiet.\n',
    );
  });

  test('prints nothing at all for a plan with no such items and no paths', () => {
    expect(renderContextText(context(['## Intent', 'Why.', '## Decisions', '- **D1 (x)**: X.', '  - because: so.']))).toBe('');
  });

  test('indents an item’s later lines and a sub-line’s, and keeps a planned pointer’s "(new)"', () => {
    const text = renderContextText(
      context(
        [
          '## Constraints',
          '- **C1 (one-writer)**: Only the worker',
          '  writes.',
          '  - because: two writers',
          '    disagreed.',
          '  - held-by: file:test/a.test.ts (new), review',
          '- **C2**: No slug.',
        ],
        [],
        {},
      ),
    );
    expect(text).toBe(
      [
        '## Constraints',
        '',
        '- **C1 (one-writer)**: Only the worker',
        '  writes.',
        '  - because: two writers',
        '    disagreed.',
        '  - held-by: file:test/a.test.ts (new), review',
        '- **C2**: No slug.',
        '',
      ].join('\n'),
    );
  });

  test('closes with the paths, each naming the parts it meets, or none', () => {
    const plan = ['## Map', '- **M1 (api)**: API.', '  - paths: src/api/', '- **M2**: Jobs.', '  - paths: src/jobs/ (new)'];
    expect(renderContextText(context(plan, ['src/', 'docs/'], { 'src/api/a.ts': '' }))).toBe(
      ['## Paths', '', '- src/: M1 (api), M2', '- docs/: none', ''].join('\n'),
    );
  });

  test('brief preserves all prose and path matches while dropping sub-lines', () => {
    const text = [
      '## Constraints',
      '- **C2**: Keep',
      '  both lines.',
      '  - held-by: file:public/index (new)',
      '- **C1 (site)**: Site.',
      '  - held-by: file:public/links (new)',
      '## Decisions',
      '- **D1 (held)**: A choice',
      '  across lines.',
      '  - because: a reason.',
      '  - held-by: review',
      '## Map',
      '- **M1 (site)**: Site.',
      '  - paths: public/ (new)',
    ].join('\n');
    const report = check({ name: 'keyframes.md', text }, memoryRepo({}));
    const selected = selectContext(report, ['public/', 'docs/'], { matches: true, decisions: true });
    if ('problem' in selected) {
      throw new Error(selected.problem);
    }
    expect(renderContextText(selected)).toContain('  across lines.\n  - because: a reason.\n  - held-by: review\n');
    expect(renderContextText(selected, true)).toBe([
      '## Constraints',
      '',
      '- **C2**: Keep',
      '  both lines.',
      '- **C1 (site)**: Site.',
      '',
      '## Decisions',
      '',
      '- **D1 (held)**: A choice',
      '  across lines.',
      '',
      '## Paths',
      '',
      '- public/: M1 (site) · constraints: C2, C1',
      '- docs/: none · constraints: none',
      '',
    ].join('\n'));
  });
});

describe('the context JSON', () => {
  test('carries its own version, the items, paths, parts and counts, in that order', () => {
    const plan = ['## Intent', 'Why.', '## Map', '- **M1 (api)**: API.', '  - paths: src/api/', '## Taste', '- **T1 (quiet)**: Quiet.'];
    const json = JSON.parse(renderContextJson(context(plan, ['src/api/x.ts'], { 'src/api/a.ts': '' }))) as Record<string, unknown>;
    expect(Object.keys(json)).toEqual(['schema_version', 'plan', 'items', 'paths', 'parts', 'errors', 'warnings']);
    expect(json).toMatchObject({
      schema_version: 1,
      plan: 'keyframes.md',
      items: [{ id: 'T1', slug: 'quiet', section: 'taste', line: 7, text: 'Quiet.' }],
      paths: [{ path: 'src/api/x.ts', parts: ['M1'] }],
      parts: [{ id: 'M1', section: 'map', paths: [{ path: 'src/api/', result: 'resolved' }] }],
      errors: 0,
      warnings: 0,
    });
  });

  test('leaves out a field an item does not have', () => {
    const json = JSON.parse(renderContextJson(context(['## Taste', '- **T1**: Quiet.']))) as { items: object[] };
    expect(Object.keys(json.items[0] ?? {})).toEqual(['id', 'section', 'line', 'text']);
  });
});

describe('context from multiple plans', () => {
  const root = check({ name: 'keyframes.md', text: '## Constraints\n- **C1 (local)**: Save locally.\n' }, memoryRepo({}));
  const queue = {
    ...check({
      name: 'keyframes.md',
      text: [
        '## Constraints',
        '- **C1 (local)**: Use a local',
        '  queue.',
        '  - held-by: file:test/order (new)',
        '## Decisions',
        '- **D1 (queue)**: Preserve order.',
        '  - because: avoid conflicts.',
      ].join('\n'),
    }, memoryRepo({})),
    plan: 'sync/queue/keyframes.md',
  };

  test('brief shows each scope, qualified names, full prose and per-scope matches', () => {
    const selected = selectScopes([root, { ...queue, part: 'sync/queue' }], root.plan, ['sync/'], {
      decisions: true, matches: true,
    });
    if ('problem' in selected) {
      throw new Error(selected.problem);
    }
    expect(renderContextText(selected, true)).toBe([
      '## keyframes.md · applies under ./',
      '',
      '### Constraints',
      '',
      '- **[/C1 (local)]**: Save locally.',
      '',
      '### Paths',
      '',
      '- sync/: none · constraints: none',
      '',
      '## sync/queue/keyframes.md · /sync/queue · applies under sync/queue/',
      '',
      '### Constraints',
      '',
      '- **[/sync/queue/C1 (local)]**: Use a local',
      '  queue.',
      '',
      '### Decisions',
      '',
      '- **[/sync/queue/D1 (queue)]**: Preserve order.',
      '',
      '### Paths',
      '',
      '- sync/: none · constraints: C1',
      '',
    ].join('\n'));
    expect(renderContextText(selected)).toContain('  - because: avoid conflicts.');
    expect(renderContextText(selected)).toContain('  - held-by: file:test/order (new)');
  });

  test('an unnamed part shows its path without inventing a root citation', () => {
    const selected = selectScopes([root, queue], root.plan, ['sync/queue/']);
    if ('problem' in selected) {
      throw new Error(selected.problem);
    }
    expect(renderContextText(selected)).toContain(
      '## sync/queue/keyframes.md · applies under sync/queue/\n\n### Constraints\n\n- **C1 (local)**: Use a local',
    );
  });
});

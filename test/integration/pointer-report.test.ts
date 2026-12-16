import { readFileSync } from 'node:fs';

import { expect, test } from 'vitest';

import { check } from '../../src/check/index.js';
import { selectContext } from '../../src/context/index.js';
import { memoryRepo } from '../../src/repo/index.js';
import { renderContextJson, renderJson, renderText } from '../../src/report/index.js';
import { validate, type Schema } from '../helpers/json-schema.js';

test('a runner can group resolved pointers by job and item without changing the report', () => {
  const repo = memoryRepo({ 'tests/paid.ts': 'first second third fourth fifth', 'tests/pr.ts': '' });
  const plan = {
    name: 'keyframes.md',
    text: [
      '## Intent',
      'A static site.',
      '## Constraints',
      '- **C1 (links)**: Links.',
      '  - held-by: `file:./tests//paid.ts#"first"`, file:tests/paid.ts#"second", review',
      '- **C2 (redirects)**: Redirects.',
      '  - held-by: file:tests/paid.ts#"third"',
      '- **C3 (spelling)**: Spelling.',
      '  - held-by: file:tests/paid.ts#"fourth"',
      '- **C4 (layout)**: Layout.',
      '  - held-by: file:tests/paid.ts#"fifth"',
      '- **C5 (build)**: Build.',
      '  - held-by: file:tests/pr.ts',
      '- **C6 (style)**: Style.',
      '  - held-by: review',
      '- **C7 (future)**: Future.',
      '  - held-by: file:tests/paid.ts#"future" (new)',
      '- **C8 (broken)**: Broken.',
      '  - held-by: file:tests/paid.ts#"missing", file:../outside.ts',
    ].join('\n'),
  };
  const report = check(plan, repo);
  expect(renderText(report).split('\n')[3]).toBe(
    'constraints   8 · 5 with resolved file pointers (1 also needs review) · 1 planned · 1 review only · 1 broken',
  );
  const context = selectContext(report, []);
  if ('problem' in context) {
    throw new Error(context.problem);
  }
  for (const [name, body] of [['report', renderJson(report)], ['context', renderContextJson(context)]] as const) {
    const schema = JSON.parse(readFileSync(new URL(`../../schema/${name}.schema.json`, import.meta.url), 'utf8')) as Schema;
    const data = JSON.parse(body) as { items: { id: string; held_by: { path?: string; result: string }[] }[] };
    expect(validate(data, schema)).toEqual([]);
    const matching = (path: string): string[] =>
      data.items.filter((item) => item.held_by.some((p) => p.result === 'resolved' && p.path === path)).map((item) => item.id);
    expect(matching('tests/paid.ts')).toEqual(['C1', 'C2', 'C3', 'C4']);
    expect(matching('tests/pr.ts')).toEqual(['C5']);
    expect(data.items.at(-1)?.held_by).toEqual([
      { pointer: 'file:tests/paid.ts#"missing"', result: 'broken', path: 'tests/paid.ts' },
      { pointer: 'file:../outside.ts', result: 'broken' },
    ]);
  }
  expect(renderJson(check(plan, repo))).toBe(renderJson(report));
});

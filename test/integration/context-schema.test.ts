import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, test } from 'vitest';

import { check } from '../../src/check/index.js';
import { selectContext, selectScopes } from '../../src/context/index.js';
import { memoryRepo } from '../../src/repo/index.js';
import { renderContextJson } from '../../src/report/index.js';
import { validate, type Schema } from '../helpers/json-schema.js';

const REPO = new URL('../../', import.meta.url);
const SCHEMA = JSON.parse(readFileSync(new URL('schema/context.schema.json', REPO), 'utf8')) as Schema;
const REPORT = JSON.parse(readFileSync(new URL('schema/report.schema.json', REPO), 'utf8')) as Schema;
const GOLDEN = fileURLToPath(new URL('test/fixtures/golden/', REPO));

/** A plan's context JSON for `paths`, parsed, from its lines and a repo held in memory. */
const contextOf = (lines: readonly string[], paths: readonly string[], files: Readonly<Record<string, string>> = {}): unknown => {
  const context = selectContext(check({ name: 'keyframes.md', text: `${lines.join('\n')}\n` }, memoryRepo(files)), paths);
  if ('problem' in context) {
    throw new Error(context.problem);
  }
  return JSON.parse(renderContextJson(context));
};

// A plan with every section that prints, every sub-line they carry, each pointer result, and
// a Map part with each path result.
const EVERY_FIELD = [
  '## Intent',
  'Why it exists.',
  '## Principles',
  '- **P1 (local-first)**: The device holds the truth.',
  '## Map',
  '- **M1 (api)**: The API.',
  '  - paths: src/api/, src/jobs/ (new), src/gone/',
  '## Constraints',
  '- **C1 (one-writer)**: One writer.',
  '  - because: two disagreed.',
  '  - held-by: file:test/writes.test.ts#"one writer", file:test/later.test.ts (new), review',
  '- **C2 (gone)**: Points at nothing.',
  '  - held-by: file:test/gone.test.ts',
  '- **C3**: No slug.',
  '## Scenarios',
  '- **S1 (offline-edit)**: Edits on a plane.',
  '## Taste',
  '- **T1 (quiet)**: Quiet.',
];

const FILES = { 'src/api/handler.ts': '', 'test/writes.test.ts': "test('one writer')\n" };

describe('the context JSON validates against schema/context.schema.json', () => {
  test.each(['clean', 'findings'])('the %s golden context', (name) => {
    expect(validate(JSON.parse(readFileSync(`${GOLDEN}${name}.context.json`, 'utf8')), SCHEMA)).toEqual([]);
  });

  test('a context with every field, paths that meet a part and one that meets none', () => {
    expect(validate(contextOf(EVERY_FIELD, ['src/api/handler.ts', 'docs/'], FILES), SCHEMA)).toEqual([]);
  });

  test('a context on an empty plan, with no paths', () => {
    expect(validate(contextOf([], []), SCHEMA)).toEqual([]);
  });

  test('active Decisions have the report shape and matched IDs follow Map parts', () => {
    const text = [
      ...EVERY_FIELD,
      '## Decisions',
      '- **D1 (held)**: Keep tests.',
      '  - because: they catch regressions.',
      '  - held-by: file:test/writes.test.ts',
    ].join('\n');
    const report = check({ name: 'keyframes.md', text }, memoryRepo(FILES));
    const selected = selectContext(report, ['test/', 'docs/'], { decisions: true, matches: true });
    if ('problem' in selected) {
      throw new Error(selected.problem);
    }
    const data = JSON.parse(renderContextJson(selected)) as { items: object[]; paths: object[] };
    expect(validate(data, SCHEMA)).toEqual([]);
    expect(data.items.at(-2)).toEqual({
      id: 'D1', slug: 'held', section: 'decisions', line: EVERY_FIELD.length + 2, text: 'Keep tests.',
      because: 'they catch regressions.',
      held_by: [{ pointer: 'file:test/writes.test.ts', result: 'resolved', path: 'test/writes.test.ts' }],
      status: 'linked',
    });
    expect(Object.keys(data.paths[0] ?? {})).toEqual(['path', 'parts', 'constraints']);
    expect(data.paths).toEqual([
      { path: 'test/', parts: [], constraints: ['C1', 'C2'] },
      { path: 'docs/', parts: [], constraints: [] },
    ]);
  });
});

describe('the validator fails what breaks the context schema', () => {
  // Each change to a valid context, and the error it must cause.
  test.each<[string, (context: Record<string, unknown>) => void, string]>([
    ['a missing field', (context) => delete context['parts'], '$ is missing parts'],
    ['a field the schema lacks', (context) => (context['findings'] = []), "$.findings isn't in the schema"],
    ['another version', (context) => (context['schema_version'] = 2), "$.schema_version isn't 1"],
    ['a negative count', (context) => (context['warnings'] = -1), '$.warnings is below 0'],
    [
      'a part that is not a Map ID',
      (context) => {
        context['paths'] = [{ path: 'src/', parts: ['C1'] }];
      },
      "$.paths[0].parts[0] doesn't match",
    ],
    [
      'a matched item that is not a Constraint',
      (context) => {
        context['paths'] = [{ path: 'src/', parts: [], constraints: ['D1'] }];
      },
      "$.paths[0].constraints[0] doesn't match",
    ],
    [
      'an item in another form',
      (context) => {
        context['items'] = [{ id: 'C1', section: 'constraints', line: 0, text: 'x' }];
      },
      '$.items[0].line is below 1',
    ],
  ])('%s', (_, change, error) => {
    const context = contextOf(EVERY_FIELD, ['src/'], FILES) as Record<string, unknown>;
    change(context);
    expect(validate(context, SCHEMA).join('\n')).toContain(error);
  });
});

describe('the context schema', () => {
  test("distinguishes the single and multiple scope versions, apart from the report's", () => {
    expect(SCHEMA.oneOf?.map((branch) => branch.properties?.['schema_version'])).toEqual([{ const: 1 }, { const: 2 }]);
  });

  test.each(['item', 'result', 'line', 'count'])("describes %s exactly as the report's schema does", (name) => {
    expect(SCHEMA.$defs?.[name]).toEqual(REPORT.$defs?.[name]);
  });
});

describe('the v2 context contract', () => {
  const root = check({ name: 'keyframes.md', text: EVERY_FIELD.join('\n') }, memoryRepo(FILES));
  const part = {
    ...check({ name: 'keyframes.md', text: [
      '## Intent', 'Serve requests.',
      '## Constraints', '- **C1 (local)**: Store locally.', '  - held-by: file:test/writes.test.ts (new)',
      '## Decisions', '- **D1 (plain)**: Use plain text.', '  - because: easy to read.',
    ].join('\n') }, memoryRepo({})),
    plan: 'src/api/keyframes.md', part: 'api',
  };
  const selected = selectScopes([root, part], root.plan,
    ['./src//api/test/', 'src/api/test/', 'docs/'], { matches: true, decisions: true });
  if ('problem' in selected) {
    throw new Error(selected.problem);
  }
  const data = JSON.parse(renderContextJson(selected)) as {
    scopes: { paths: object[]; items: object[]; parts: object[]; errors: number; warnings: number }[];
  };

  test('has local Map and Constraint IDs alongside aggregate counts', () => {
    expect(validate(data, SCHEMA)).toEqual([]);
    expect(data).toMatchObject({
      schema_version: 2,
      plan: root.plan,
      paths: ['src/api/test/', 'docs/'],
      errors: root.errors + part.errors,
      warnings: root.warnings + part.warnings,
      scopes: [
        {
          plan: root.plan,
          paths: [{ path: 'src/api/test/', parts: ['M1'], constraints: [] }, { path: 'docs/', parts: [], constraints: [] }],
          parts: [{ id: 'M1' }],
          errors: root.errors,
          warnings: root.warnings,
        },
        {
          plan: part.plan,
          part: 'api',
          paths: [{ path: 'src/api/test/', parts: [], constraints: ['C1'] }],
          items: [
            { id: 'C1', held_by: [{ path: 'test/writes.test.ts', result: 'planned' }] },
            { id: 'D1', because: 'easy to read.' },
          ],
          parts: [],
          errors: part.errors,
          warnings: part.warnings,
        },
      ],
    });
    expect(Object.keys(data)).toEqual(['schema_version', 'plan', 'paths', 'scopes', 'errors', 'warnings']);
  });

  test('rejects version swaps, missing provenance, ambiguous IDs and incomplete scopes', () => {
    const [first, second] = data.scopes;
    for (const broken of [
      { ...data, schema_version: 1 },
      { ...data, schema_version: 3 },
      { ...data, scopes: [first] },
      { ...data, scopes: [first, { ...second, plan: null }] },
      { ...data, scopes: [first, { ...second, paths: [{ path: 'src/', parts: [], constraints: ['api/C1'] }] }] },
      { ...data, scopes: [first, { ...second, errors: -1 }] },
      { ...data, scopes: [first, { ...second, unlisted: 1 }] },
      { ...data, paths: [{ path: 'src/', parts: [] }] },
    ]) {
      expect(validate(broken, SCHEMA)).not.toEqual([]);
    }
    expect(validate({}, { oneOf: [{ type: 'object' }, { type: 'object' }] })).toContain(
      '$ matches 2 alternatives, expected exactly one',
    );
  });
});

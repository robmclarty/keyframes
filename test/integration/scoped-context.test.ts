import { expect, test } from 'vitest';

import { contextReports } from '../../src/check/index.js';
import { selectScopes } from '../../src/context/index.js';
import { memoryRepo } from '../../src/repo/index.js';
import { renderContextText } from '../../src/report/index.js';

const source = {
  name: 'keyframes.md',
  text: [
    '## Intent', 'Keep notes.',
    '## Map',
    '- **M1 (sync)**: Sync devices.', '  - paths: pkg/sync/, docs/',
    '- **M2 (editor)**: Edit notes.', '  - paths: pkg/editor/',
    '- **M3 (api)**: Serve notes.', '  - paths: api/',
    '## Constraints', '- **C1 (local)**: Save locally.',
  ].join('\n'),
};

const repo = memoryRepo({
  'keyframes.md': source.text,
  'pkg/sync/keyframes.md': [
    '## Intent', 'Sync devices.',
    '## Map', '- **M1 (queue)**: Ordered changes.', '  - paths: queue/',
    '## Constraints', '- **C1 (local)**: Queue locally.',
  ].join('\r\n'),
  'pkg/sync/queue/keyframes.md': '## Constraints\n- **C1 (local)**: Preserve local ordering.',
  'pkg/editor/keyframes.md': '## Constraints\n- **C1 (local)**: Edit locally.',
  'docs/': '',
  'api/keyframes.md': new Uint8Array([255]),
});

test('context reads only relevant plans, even from a part with an unreadable sibling', () => {
  const selected = (paths: string[], base = '') => contextReports(source, repo, base, paths);
  expect(selected([]).map(({ plan }) => plan)).toEqual(['keyframes.md']);
  expect(selected(['docs/guide']).map(({ plan }) => plan)).toEqual(['keyframes.md']);
  expect(selected([], 'pkg/sync').map(({ plan }) => plan)).toEqual(['../../keyframes.md', 'keyframes.md']);
  expect(() => selected(['api/next'])).toThrow('api/keyframes.md');

  const targets = selected(['pkg', 'pkg/editor', 'pkg/sync/queue/new']);
  const context = selectScopes(targets, source.name, ['pkg/', 'pkg/editor', 'pkg/sync/queue/new']);
  if ('problem' in context) {
    throw new Error(context.problem);
  }
  expect(context.scopes?.map(({ plan }) => plan)).toEqual([
    'keyframes.md', 'pkg/sync/keyframes.md', 'pkg/sync/queue/keyframes.md', 'pkg/editor/keyframes.md',
  ]);
  expect(renderContextText(context, true).match(/\[\/[^\]]+\]/g)).toEqual([
    '[/C1 (local)]', '[/sync/C1 (local)]', '[/sync/queue/C1 (local)]', '[/editor/C1 (local)]',
  ]);
});

test('physical path comparison does not parse normalized pointer names as syntax', () => {
  const text = '## Intent\nKeep notes.\n## Constraints\n- **C1 (local)**: Local.\n  - held-by: file:./a:b (new)';
  const tree = memoryRepo({ 'keyframes.md': text });
  const reports = contextReports({ name: source.name, text }, tree, '', ['src']);
  expect(selectScopes(reports, source.name, ['src/'], { matches: true, repo: tree })).toMatchObject({
    paths: [{ path: 'src/', constraints: [] }],
  });
});

import { expect, test } from 'vitest';

import { check, contextReports, discover } from '../../src/check/index.js';
import { checkCitations } from '../../src/cite/index.js';
import { memoryRepo } from '../../src/repo/index.js';

const ROOT = { name: 'keyframes.md', text: [
  '## Intent',
  'Local edits.',
  '## Decisions',
  '- **D1 (root)**: Everywhere.',
  '  - because: Consistency.',
  '## Map',
  '- **M1 (sync)**: The worker.',
  '  - paths: sync/',
  '- **M2 (editor)**: The editor.',
  '  - paths: editor/',
  '## Questions',
  '- **Q1 (why)**: Why?',
  '  - resolved-by: sync/queue/D2',
].join('\n') };
const repo = memoryRepo({
  'keyframes.md': ROOT.text,
  'sync/keyframes.md': [
    '## Intent',
    'Write with [editor/D1 (ui)] and [D1 (root)].',
    '## Map',
    '- **M1 (queue)**: The queue.',
    '  - paths: queue/',
    '## Decisions',
    '- **D1 (local)**: Worker only.',
    '  - because: Needs ordering.',
    '  - superseded-by: /D1',
    '## Questions',
    '- **Q1 (how)**: How?',
    '  - resolved-by: editor/D1',
  ].join('\n'),
  'sync/queue/KEYFRAMES.md': '## Decisions\n- **D2 (queue)**: Queue.',
  'editor/keyframes.md': '## Decisions\n- **D1 (ui)**: Editor.',
  'sync/test': '[D1 (root)] [sync/queue/D2 (queue)] [editor/D1 (ui)]',
});

test('a part reports the target of each reference without checking its siblings or ancestors', () => {
  const report = check(ROOT, repo, {}, 'sync');
  expect(report.errors).toBe(0);
  expect(report.items).toContainEqual(expect.objectContaining({ supersededBy: 'D1', supersededByPlan: '../keyframes.md' }));
  expect(report.items).toContainEqual(expect.objectContaining({ resolvedBy: 'D1', resolvedByPlan: '../editor/keyframes.md' }));
});

test('external citations use the same Map including siblings and nested parts', () => {
  const [root] = discover(ROOT, repo, '', []);
  expect(checkCitations(ROOT.text, repo, ['sync/test'], root?.scope)).toEqual({ output: '' });
});

test('a lazy context still refuses a reference into a grandchild', () => {
  const reports = contextReports(ROOT, repo, '', []);
  expect(reports).toHaveLength(1);
  expect(reports[0]?.findings).toContainEqual(expect.objectContaining({
    code: 'bad-reference', message: expect.stringContaining('sync/queue/KEYFRAMES.md'),
  }));
});

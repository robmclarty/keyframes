import { describe, expect, test } from 'vitest';

import { memoryRepo } from '../../repo/index.js';
import { renderJson, renderText } from '../../report/index.js';
import { check, exitCode } from '../index.js';

/** A plan with one Question, followed by its sub-lines and any further items. */
const questions = (...lines: string[]) => {
  const text = ['## Intent', 'Share notes.', '## Questions', '- **Q1 (merge)**: How do edits merge?', ...lines].join('\n');
  return check({ name: 'keyframes.md', text }, memoryRepo({}));
};

const DECISION = ['## Decisions', '- **D1 (manual)**: Merge by hand.', '  - because: the writer knows best.'];

describe('Question metadata', () => {
  test('open dates count once per item, in calendar order, with or without an owner', () => {
    const report = questions(
      '  - Asked: 9999-12-31',
      '  - Owner: Sync team',
      '    and Jo',
      '- **Q2 (offline)**: How long can we edit offline?',
      '  - asked: 2000-02-29',
      '- **Q3 (share)**: Who can share?',
      '  - asked: 2000-02-29',
      '- **Q4 (delete)**: Who can delete?',
      '  - owner: Jo',
      '- **Q5 (read)**: Who can read?',
      '- **Q6 (review)**: Who reviews?',
      '  - asked: 0001-01-01',
      '  - resolved-by: D1',
      ...DECISION,
    );
    expect(report.findings).toEqual([]);
    expect(exitCode(report, true)).toBe(0);
    expect(JSON.parse(renderJson(report))).toMatchObject({
      sections: { questions: { items: 6, open: 5, resolved: 1, dated: 3, earliest: '2000-02-29' } },
      items: [
        { id: 'Q1', asked: '9999-12-31', owner: 'Sync team\nand Jo' },
        { id: 'Q2', asked: '2000-02-29' },
        { id: 'Q3', asked: '2000-02-29' },
        { id: 'Q4', owner: 'Jo' },
        { id: 'Q5' },
        { id: 'Q6', asked: '0001-01-01', resolved_by: 'D1' },
        { id: 'D1' },
      ],
    });
    expect(renderText(report)).toContain('questions     6 · 5 open · 1 resolved · 3 dated · earliest 2000-02-29\n');
  });

  test.each([[], ['  - owner: Jo'], ['  - asked: 2024-02-29', '  - resolved-by: D1', ...DECISION]])(
    'without a dated open Question both fields are absent, case %#',
    (...lines) => {
      const report = questions(...lines);
      expect(report.findings).toEqual([]);
      expect(renderJson(report)).not.toMatch(/"(?:dated|earliest)"/);
      expect(renderText(report)).not.toMatch(/dated|earliest/);
    },
  );

  test.each([
    '', '0000-01-01', '10000-01-01', '2026-1-01', '２０２６-01-01', '2026-00-01', '2026-13-01',
    '2026-01-00', '2026-04-31', '1900-02-29', '2023-02-29', '2024-02-30', '2026-01-01\n    more',
  ])('rejects "%s" without losing the owner', (date) => {
    const report = questions(`  - asked: ${date}`, '  - owner: Jo');
    expect(report.findings).toMatchObject([
      { line: 5, code: 'bad-asked', severity: 'error', message: expect.stringMatching(/YYYY-MM-DD.*2026-12-09/) },
    ]);
    expect(report.items[0]?.owner).toBe('Jo');
    expect(renderJson(report)).not.toMatch(/"(?:asked|dated|earliest)"/);
  });

  test('resolved Questions still validate both fields and omit invalid metadata', () => {
    const report = questions('  - resolved-by: D1', '  - asked: yesterday', '  - owner:   ', ...DECISION);
    expect(report.findings).toMatchObject([
      { code: 'bad-asked', severity: 'error', line: 6 },
      { code: 'bad-owner', severity: 'error', line: 7, message: expect.stringMatching(/name.*remove/) },
    ]);
    expect(renderJson(report)).not.toMatch(/"(?:asked|owner)"/);
  });

  test('duplicates keep the first value, even when it was invalid', () => {
    const report = questions('  - asked:', '  - asked: 2026-01-01', '  - owner: Jo', '  - owner: Pat');
    expect(report.findings.map(({ code }) => code)).toEqual(['bad-asked', 'duplicate-key', 'duplicate-key']);
    expect(report.items[0]?.asked).toBeUndefined();
    expect(report.items[0]?.owner).toBe('Jo');
  });

  test('a broken resolution still excludes its date from open Questions', () => {
    const report = questions('  - asked: 2026-01-01', '  - resolved-by: D9');
    expect(report.findings.map(({ code }) => code)).toEqual(['bad-reference']);
    expect(renderJson(report)).not.toMatch(/"(?:dated|earliest)"/);
  });
});

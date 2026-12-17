import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, expect, test } from 'vitest';

import { buildScratch, runBin } from '../helpers/scratch.js';

let bin = '';

beforeAll(() => {
  bin = buildScratch();
}, 60_000);

afterAll(() => {
  if (bin) {
    rmSync(bin, { recursive: true, force: true });
  }
});

/** Run the built CLI and require a verdict with no usage or read diagnostic. */
const output = (dir: string, status: number, ...args: string[]): string => {
  const result = runBin(bin, dir, ...args);
  expect(result, result.stdout + result.stderr).toMatchObject({ status, stderr: '' });
  return result.stdout;
};

const SHARED = `# Tally

## Intent

Keep score at game night on one phone passed around the table.

## Decisions

- **D1 (short-list)**: Keep two shared constraints at most.
  - because: everyone at the table should know the rules.
  - budget: constraints 2

## Map

- **M1 (display)**: Show the scores.
  - paths: packages/display/

## Constraints

- **C1 (local)**: Scores stay on this phone.
  - held-by: review
`;

const SCORING = `- **C2 (one-round)**: A round counts once even after a second tap.
  - held-by: file:packages/scoring/test/round.ts#"second tap"
- **C3 (ties)**: Every player tied for first gets a win.
  - held-by: review

## Scenarios

- **S1 (correction)**: A player corrects a round and sees the new totals immediately.
  - held-by: review
`;

// S5 (split-plan) in keyframes.md. The scoring package now has enough rules to need a plan.
test('split plan', () => {
  const app = join(bin, 'tally');
  const scoring = join(app, 'packages/scoring');
  const rootPlan = join(app, 'keyframes.md');
  const partPlan = join(scoring, 'keyframes.md');
  mkdirSync(join(app, 'packages/display'), { recursive: true });
  mkdirSync(join(scoring, 'test'), { recursive: true });
  writeFileSync(join(scoring, 'test/round.ts'), '// A second tap must not record another round.\n');

  writeFileSync(rootPlan, SHARED + SCORING);
  const before = output(app, 1, 'check', '--strict');
  expect(before).toContain('over-budget');
  expect(before).toContain('3 constraints; the budget is 2, set by D1');
  const original = JSON.parse(output(app, 0, 'context', '--decisions', '--json')) as { items: { text: string }[] };
  expect(original.items).toHaveLength(5);

  // Until the Map names scoring, the root can see the stray but scoring stands alone.
  const advice = output(app, 0, 'init', 'packages/scoring');
  expect(advice).toContain('../../keyframes.md');
  expect(advice).toContain('- **M2 (scoring)**: …\n  - paths: packages/scoring/');
  expect(readFileSync(rootPlan, 'utf8')).toBe(SHARED + SCORING);
  writeFileSync(rootPlan, SHARED);
  const moved = '## Intent\nCount rounds on the phone [C1 (local)].\n\n## Constraints\n\n' + SCORING;
  writeFileSync(partPlan, moved);
  expect(output(app, 1, 'check', '--strict')).toContain('orphan-plan');
  expect(output(scoring, 1, 'check')).toContain('broken-citation');

  // The parent citation resolves. The file pointer still needs its new local path.
  const entry = '- **M2 (scoring)**: Count rounds.\n  - paths: packages/scoring/\n';
  writeFileSync(rootPlan, SHARED.replace('\n## Constraints', entry + '\n## Constraints'));
  const broken = output(app, 1, 'check');
  expect(broken).toMatch(/packages\/scoring\/keyframes\.md:\d+ +error +broken-pointer/);
  expect(broken).not.toContain('broken-citation');
  writeFileSync(partPlan, moved.replace('file:packages/scoring/', 'file:'));

  const clean = output(app, 0, 'check', '--strict', '--json');
  expect(JSON.parse(clean)).toMatchObject({
    adjusted_budgets: [{ name: 'constraints', budget: 2, decision: 'D1' }],
    sections: { constraints: { items: 1 } },
    parts: [{
      plan: 'packages/scoring/keyframes.md',
      part: 'scoring',
      adjusted_budgets: [],
      sections: { constraints: { items: 2, linked: 1 } },
    }],
    total: { errors: 0, warnings: 0, notes: 0 },
  });
  const local = output(scoring, 0, 'check', '--strict');
  expect(local).toContain('../../keyframes.md');
  expect(local).toContain('no findings');
  expect(output(app, 0, 'check', 'packages/scoring', '--strict')).toBe(local);

  // Compare all the standing instructions through the actual context a harness receives.
  const prompt = output(app, 0, 'context', 'packages/scoring/test/round.ts', '--decisions', '--brief');
  const here = output(scoring, 0, 'context', '--decisions', '--brief');
  for (const { text } of original.items) {
    expect(prompt.split(text)).toHaveLength(2);
    expect(here.split(text)).toHaveLength(2);
  }
  expect(prompt).toContain('[/C1 (local)]');
  expect(prompt).toContain('[/scoring/C2 (one-round)]');
  expect(output(app, 0, 'context', 'packages/display/')).not.toContain('one-round');
  writeFileSync(join(app, 'summary.md'), prompt);
  expect(output(app, 0, 'cite', 'summary.md')).toBe('');
});

test('a mapped starter defers depth and stray warnings only until edited', () => {
  const project = join(bin, 'league');
  const leaf = join(project, 'season/games/ties');
  mkdirSync(join(leaf, 'extra'), { recursive: true });
  const standalone = output(project, 0, 'init');
  expect(standalone).toContain('getting-started.md');
  expect(standalone).toContain('## Keyframes');
  expect(standalone).toContain('[C<n> (slug)]');
  expect(standalone).toContain('[sync/C<n> (slug)]');
  writeFileSync(join(project, 'AGENTS.md'), standalone.slice(standalone.indexOf('## Keyframes')));
  expect(output(project, 0, 'cite', 'AGENTS.md')).toBe('');

  let dir = project;
  for (const part of ['season', 'games', 'ties']) {
    const plan = `## Intent\nTrack ${part}.\n## Map\n- **M1 (${part})**: Records.\n  - paths: ${part}/\n`;
    writeFileSync(join(dir, 'keyframes.md'), plan);
    dir = join(dir, part);
  }
  writeFileSync(join(leaf, 'extra/keyframes.md'), '## Intent\nMore scoring rules.\n');
  const advice = output(leaf, 0, 'init');
  expect(advice).toContain('M1 (ties) in ../keyframes.md');
  expect(advice).not.toContain('## Keyframes');
  const fresh = output(leaf, 0, 'check', '--json');
  expect(JSON.parse(fresh)).toMatchObject({ findings: [{ code: 'no-intent' }], warnings: 1, errors: 0, notes: 0 });
  const path = join(leaf, 'keyframes.md');
  const starter = readFileSync(path, 'utf8');
  writeFileSync(path, starter.replace('## Intent', '## Intent\n\nRecord ties.'));
  const edited = output(leaf, 1, 'check', '--strict');
  expect(edited).toContain('over-budget');
  expect(edited).toContain('orphan-plan');
  expect(edited).not.toContain('no-intent');
});

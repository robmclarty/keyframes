import { readBudgetPairs, type BudgetPair, type Item } from '../items/index.js';
import { finding, type Finding, type Line, type SectionName } from '../scan/index.js';

/** A budgeted section: what a message calls its items, and the key that settles one. */
type Section = { readonly noun: string; readonly settledBy?: string };

// Each itemized section a budget counts. Decisions count only the active ones, and Questions and
// Ideas only the open ones, so a superseded decision or a settled question costs nothing.
const SECTIONS = {
  principles: { noun: 'principles' },
  map: { noun: 'parts' },
  constraints: { noun: 'constraints' },
  scenarios: { noun: 'scenarios' },
  decisions: { noun: 'active decisions', settledBy: 'superseded-by' },
  taste: { noun: 'taste items' },
  questions: { noun: 'open questions', settledBy: 'resolved-by' },
  ideas: { noun: 'open ideas', settledBy: 'resolved-by' },
} as const satisfies Readonly<Partial<Record<SectionName, Section>>>;

/** The sections a budget counts, in the order a message lists them. */
const SECTION_NAMES = [
  'principles',
  'map',
  'constraints',
  'scenarios',
  'decisions',
  'taste',
  'questions',
  'ideas',
] as const satisfies ReadonlyArray<keyof typeof SECTIONS>;

/** Every budget's name on the command line: the whole file's words, one item's, then each section. */
const NAMES = ['words', 'item', ...SECTION_NAMES, 'depth'] as const;

/** What a budget is named on the command line. */
type BudgetName = (typeof NAMES)[number];

/** Every budget, by name: words for the file and an item, a count of items for a section. */
export type Budgets = Readonly<Record<BudgetName, number>>;

/**
 * The budgets a plan gets unless it's told otherwise. They're defaults: a plan adjusts one with a
 * `budget:` line on a Decision, and `--budget` adjusts any of them for one run.
 */
export const BUDGETS: Budgets = {
  depth: 2,
  words: 2000,
  item: 60,
  principles: 7,
  map: 7,
  constraints: 12,
  scenarios: 10,
  decisions: 20,
  taste: 12,
  questions: 10,
  ideas: 10,
};

/** Budgets set over the defaults, by name: what `--budget` asks for on one run. */
export type BudgetOverrides = Readonly<Partial<Record<BudgetName, number>>>;

/**
 * A budget the run adjusted, so a report can say what it checked against and who set it: the plan,
 * through a Decision's `budget:` line, or `--budget`. When the flag overrode a value the plan
 * declares, `overrides` carries the plan's.
 */
export type AdjustedBudget = {
  readonly name: BudgetName;
  readonly budget: number;
  readonly default: number;
  readonly source: 'plan' | 'flag';
  /** The Decision that declares it, when the plan set it. */
  readonly decision?: string;
  /** What the plan declares, and where, when the flag set something else. */
  readonly overrides?: { readonly budget: number; readonly decision: string };
};

/** The budgets a run checks against, the ones it adjusted, and what reading the plan's own found. */
export type ResolvedBudgets = {
  readonly budgets: Budgets;
  /** In the order the format lists the budgets. */
  readonly adjusted: readonly AdjustedBudget[];
  /** bad-budget for each pair that can't be read or repeats a name, and a note for each variant. */
  readonly findings: readonly Finding[];
};

/** A budget a Decision declares: its count, the Decision's ID, and the line it's written on. */
type Declared = { readonly budget: number; readonly decision: string; readonly line: number };

/** Whether `name` names a budget. */
const isBudgetName = (name: string): name is BudgetName => NAMES.some((each) => each === name);

// A count: a whole number above zero.
const COUNT = /^[1-9]\d*$/;

/** Keep exact counts in both human-readable and JSON reports. */
const countProblem = (count: string): string | undefined => {
  if (!COUNT.test(count)) {
    return 'a whole number above zero';
  }
  return Number.isSafeInteger(Number(count)) ? undefined : 'a count no greater than ' + String(Number.MAX_SAFE_INTEGER);
};

// What a finding shows as the usual form of a declaration.
const USUAL = '- budget: map 8';

/**
 * Reads a `--budget` value, `name:count` pairs joined by commas, over the overrides in `base`, or
 * says what's wrong with it. A count is a whole number above zero.
 */
export const readBudgets = (
  text: string,
  base: BudgetOverrides = {},
): { readonly budgets: BudgetOverrides } | { readonly problem: string } => {
  const budgets: Partial<Record<BudgetName, number>> = { ...base };
  for (const pair of text.split(',')) {
    const [name = '', count = '', ...rest] = pair.trim().split(':');
    if (!isBudgetName(name)) {
      return { problem: `"${name}" isn't a budget; the budgets are ${NAMES.join(', ')}` };
    }
    const problem = countProblem(rest.length > 0 ? '' : count);
    if (problem) {
      return { problem: `"${pair.trim()}" needs ${problem}, as in ${name}:${String(BUDGETS[name])}` };
    }
    budgets[name] = Number(count);
  }
  return { budgets };
};

/** Whether a Decision is in force: nothing has superseded it. */
const active = (item: Item): boolean =>
  item.section === 'decisions' && !item.subLines.some((sub) => sub.key === 'superseded-by');

/** A pair's budget and count, or what's wrong with it when it doesn't name a budget and a whole number. */
const readPair = ({
  written,
  name,
  count,
}: BudgetPair): { readonly name: BudgetName; readonly budget: number } | { readonly problem: string } => {
  if (!isBudgetName(name)) {
    const shown = name === '' ? written : name;
    return { problem: `"${shown}" isn't a budget; the budgets are ${NAMES.join(', ')}; the usual form is ${USUAL}` };
  }
  const problem = countProblem(count);
  return problem
    ? { problem: `"${written}" needs ${problem}, as in - budget: ${name} ${String(BUDGETS[name])}` }
    : { name, budget: Number(count) };
};

/** The error for a pair whose budget an earlier pair already set, on this Decision or another. */
const repeated = (pair: BudgetPair, id: string, first: Declared): Finding =>
  finding(
    'bad-budget',
    pair.line,
    first.decision === id
      ? `${id} sets ${pair.name} twice; keep one "${pair.name} <count>"`
      : `${id} sets ${pair.name}, which ${first.decision} already sets on line ${String(first.line)}; keep one, or mark ${first.decision} superseded-by: ${id}`,
  );

/**
 * Reads the budgets a plan declares: each `budget:` line on a Decision in force, as in
 * `- budget: map 8`. A superseded Decision declares nothing. A pair that can't be read, an empty
 * line, and a budget set a second time are each bad-budget, and the first to set a budget stands.
 */
const declaredBudgets = (
  items: readonly Item[],
): { readonly declared: ReadonlyMap<BudgetName, Declared>; readonly findings: Finding[] } => {
  const declared = new Map<BudgetName, Declared>();
  const findings: Finding[] = [];
  for (const item of items.filter(active)) {
    const sub = item.subLines.find((each) => each.key === 'budget');
    const pairs = sub === undefined ? [] : readBudgetPairs(sub);
    if (sub !== undefined && pairs.length === 0) {
      findings.push(
        finding('bad-budget', sub.line, `${item.id}'s "budget:" is empty; the usual form is ${USUAL}`),
      );
    }
    for (const pair of pairs) {
      const read = readPair(pair);
      if ('problem' in read) {
        findings.push(finding('bad-budget', pair.line, read.problem));
        continue;
      }
      const first = declared.get(read.name);
      if (first !== undefined) {
        findings.push(repeated(pair, item.id, first));
        continue;
      }
      declared.set(read.name, { budget: read.budget, decision: item.id, line: pair.line });
      if (!pair.usual) {
        findings.push(
          finding(
            'alternate-form',
            pair.line,
            `"${pair.written}" reads fine; the usual form is "${read.name} ${pair.count}"`,
          ),
        );
      }
    }
  }
  return { declared, findings };
};

/** How a budget was adjusted, or nothing when the run checks against its default as nobody's choice. */
const adjustment = (name: BudgetName, plan: Declared | undefined, flag: number | undefined): AdjustedBudget[] => {
  const base = BUDGETS[name];
  const planned = plan?.budget ?? base;
  if (flag !== undefined && flag !== planned) {
    const overrides =
      plan === undefined || plan.budget === base ? {} : { overrides: { budget: plan.budget, decision: plan.decision } };
    return [{ name, budget: flag, default: base, source: 'flag', ...overrides }];
  }
  return plan === undefined || plan.budget === base
    ? []
    : [{ name, budget: plan.budget, default: base, source: 'plan', decision: plan.decision }];
};

/**
 * Settles the budgets a run checks against: the defaults, then what the plan's Decisions declare,
 * then `flag`, what `--budget` asks for on this run. It lists each budget that isn't its default,
 * with who set it, and each the flag moved off what the plan declares, even back to the default.
 */
export const resolveBudgets = (items: readonly Item[], flag: BudgetOverrides = {}): ResolvedBudgets => {
  const { declared, findings } = declaredBudgets(items);
  const value = (name: BudgetName): number => flag[name] ?? declared.get(name)?.budget ?? BUDGETS[name];
  return {
    budgets: {
      depth: value('depth'),
      words: value('words'),
      item: value('item'),
      principles: value('principles'),
      map: value('map'),
      constraints: value('constraints'),
      scenarios: value('scenarios'),
      decisions: value('decisions'),
      taste: value('taste'),
      questions: value('questions'),
      ideas: value('ideas'),
    },
    adjusted: NAMES.flatMap((name) => adjustment(name, declared.get(name), flag[name])),
    findings,
  };
};

/** What a breach's message adds about who set its budget: nothing for a default. */
const setBy = (name: BudgetName, adjusted: readonly AdjustedBudget[]): string => {
  const entry = adjusted.find((each) => each.name === name);
  if (entry === undefined) {
    return '';
  }
  return `, set by ${entry.source === 'plan' ? (entry.decision ?? 'the plan') : '--budget'}`;
};

/** How many words are in `text`: runs of characters that aren't whitespace. */
const wordsIn = (text: string): number => text.match(/\S+/g)?.length ?? 0;

/** How many words the plan has outside code and comments. */
export const countWords = (lines: readonly Line[]): number =>
  lines.reduce((sum, line) => sum + wordsIn(line.prose), 0);

/** over-budget for each item whose text runs past its budget, on the item's line. */
const itemBudgets = (items: readonly Item[], limit: number, by: string): Finding[] =>
  items.flatMap((item) => {
    const count = wordsIn(item.text);
    return count > limit
      ? [finding('over-budget', item.line, `${item.id}'s text has ${String(count)} words; the budget is ${String(limit)}${by}`)]
      : [];
  });

/**
 * over-budget for each kind of item the plan has more of than its budget, counted by letter wherever
 * the items sit, on its section's heading, or on the first such item when the plan has no heading.
 */
const sectionBudgets = (
  lines: readonly Line[],
  items: readonly Item[],
  { budgets, adjusted }: ResolvedBudgets,
): Finding[] =>
  SECTION_NAMES.flatMap((name) => {
    const { noun, settledBy }: Section = SECTIONS[name];
    const limit = budgets[name];
    const counted = items.filter(
      (item) => item.section === name && !item.subLines.some((sub) => sub.key === settledBy),
    );
    const [first] = counted;
    if (counted.length <= limit || first === undefined) {
      return [];
    }
    const heading = lines.find((line) => line.section?.name === name)?.section;
    return [
      finding(
        'over-budget',
        heading?.line ?? first.line,
        `the plan has ${String(counted.length)} ${noun}; the budget is ${String(limit)}${setBy(name, adjusted)}`,
      ),
    ];
  });

/**
 * Checks the plan against the budgets a run settled on: the whole file's words, each item's text,
 * and each itemized section's count. Every breach is an over-budget warning, which fails a run only
 * under --strict, and one against an adjusted budget says who set it.
 */
export const overBudget = (
  lines: readonly Line[],
  items: readonly Item[],
  words: number,
  resolved: ResolvedBudgets,
  depth = 0,
): Finding[] => {
  const { budgets, adjusted } = resolved;
  return [
    ...(words > budgets.words
      ? [
          finding(
            'over-budget',
            1,
            `the plan has ${String(words)} words outside code and comments; the budget is ${String(budgets.words)}${setBy('words', adjusted)}`,
          ),
        ]
      : []),
    ...(depth > budgets.depth
      ? [finding('over-budget', 1, `this plan is ${String(depth)} below the root; fold it into the plan above or adjust the depth budget of ${String(budgets.depth)}${setBy('depth', adjusted)}`)]
      : []),
    ...itemBudgets(items, budgets.item, setBy('item', adjusted)),
    ...sectionBudgets(lines, items, resolved),
  ];
};

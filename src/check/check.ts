import { referenceId, resolveCitations } from '../cite/index.js';
import { type Item } from '../items/index.js';
import { resolvePointers, type Repo } from '../repo/index.js';
import { finding, type Finding } from '../scan/index.js';
import { countWords, overBudget, resolveBudgets, type BudgetOverrides } from './budgets.js';
import { countSections } from './counts.js';
import { PLAN, type Plan } from './plan.js';
import { discover, findStrays, type Node } from './tree.js';
import type { Entry, Report, ReportItem } from './report.js';

/** Orders two strings by their code units, the same way in every locale. */
const compare = (a: string, b: string): number => {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
};

/** Findings in report order: by line, then code, then message, with notes after errors and warnings. */
const order = (findings: readonly Finding[]): Finding[] =>
  findings.toSorted(
    (a, b) =>
      Number(a.severity === 'note') - Number(b.severity === 'note') ||
      a.line - b.line ||
      compare(a.code, b.code) ||
      compare(a.message, b.message),
  );

/** The note for a plan whose name is `keyframes.md` in another case, on the plan's first line. */
const nameNote = (name: string): Finding[] =>
  name === PLAN
    ? []
    : [finding('alternate-form', 1, `"${name}" reads fine; the usual form is "${PLAN}"`)];

/** The value of an item's sub-line with `key`, if it has one. */
const valueOf = (item: Item, key: string): string | undefined =>
  item.subLines.find((sub) => sub.key === key)?.value;

/** A reference's ID in its usual form, or its value as written when it names no ID. */
const referenceOf = (item: Item, key: string): string | undefined => {
  const value = valueOf(item, key);
  return value === undefined ? undefined : (referenceId(value) ?? value);
};

/** An item as the report carries it, with what its pointers and paths resolved to. */
const reportItem = ({ item, links }: Entry): ReportItem => ({
  id: item.id,
  slug: item.slug,
  section: item.section,
  line: item.line,
  text: item.text,
  because: valueOf(item, 'because'),
  paths: links.paths?.map(({ path, result }) => ({ path, result })),
  heldBy: links.heldBy?.map(({ pointer, result, path }) => ({ pointer, result, ...(path === undefined ? {} : { path }) })),
  status: links.status,
  supersededBy: referenceOf(item, 'superseded-by'),
  resolvedBy: referenceOf(item, 'resolved-by'),
  asked: valueOf(item, 'asked'),
  owner: valueOf(item, 'owner'),
});

/** Check a single indexed plan. Scope affects lookup and depth, never its own pointer base. */
const checkOne = (node: Node, flagBudgets: BudgetOverrides): Report => {
  const { scanned, read, scope, repo, source, reaches, parent } = node;
  const linked = resolvePointers(read.items, repo, node.map);
  const references = new Map<Item, string>();
  const citations = resolveCitations(scanned.lines, read.items, scope, (item, plan) => {
    if (plan !== scope.plan) {
      references.set(item, plan);
    }
  });
  const entries = read.items.flatMap((item, index) => {
    const links = linked.links[index];
    return links === undefined ? [] : [{ item, links }];
  });
  const words = countWords(scanned.lines);
  const resolved = resolveBudgets(read.items, flagBudgets);
  const findings = order([
    ...nameNote(source.name),
    ...node.findings,
    ...scanned.findings,
    ...read.findings,
    ...citations,
    ...linked.findings,
    ...resolved.findings,
    ...overBudget(scanned.lines, read.items, words, resolved, node.starter ? 0 : scope.ancestors.length),
  ]);
  const count = (severity: Finding['severity']): number =>
    findings.filter((each) => each.severity === severity).length;
  return {
    plan: scope.plan,
    ...(parent ? { parent } : {}),
    ...(scope.part === undefined ? {} : { part: scope.part }),
    intent: !scanned.findings.some((each) => each.code === 'no-intent'),
    sections: countSections(
      scanned.sections.map((section) => section.name),
      entries,
      reaches.size,
    ),
    words: { count: words, budget: resolved.budgets.words },
    adjustedBudgets: resolved.adjusted,
    items: entries.map((entry) => {
      const targets = reaches.get(entry.item);
      const reached = targets?.length === 1 ? targets[0]?.plan : undefined;
      const target = references.get(entry.item);
      return {
        ...reportItem(entry),
        ...(reached ? { plan: reached } : {}),
        ...(target ? { [entry.item.section === 'decisions' ? 'supersededByPlan' : 'resolvedByPlan']: target } : {}),
      };
    }),
    findings,
    errors: count('error'),
    warnings: count('warning'),
    notes: count('note'),
  };
};

/** Check only the plans selected for context, including the ancestors that contribute standing rules. */
export const contextReports = (source: Plan, repo: Repo, base: string, paths: readonly string[]): Report[] => {
  const nodes = discover(source, repo, base, paths);
  findStrays(nodes, base);
  return nodes.map((node) => checkOne(node, {}));
};

/** Check each physical plan once, keeping the invocation plan's counts separate from the verdict. */
export const check = (plan: Plan, repo: Repo, flags: BudgetOverrides = {}, base = ''): Report => {
  const nodes = discover(plan, repo, base);
  findStrays(nodes, base);
  const reports = nodes.map((node) => checkOne(node, flags));
  const [here, ...parts] = reports;
  if (!here) {
    throw new Error('no plan to check');
  }
  if (!here.parent && parts.length === 0) {
    return here;
  }
  const total = reports.reduce((sum, report) => ({
    errors: sum.errors + report.errors,
    warnings: sum.warnings + report.warnings,
    notes: sum.notes + report.notes,
  }), { errors: 0, warnings: 0, notes: 0 });
  return { ...here, parts, total };
};

/** Errors, or warnings under --strict, fail the whole checked subtree. */
export const exitCode = (report: Report, strict: boolean): number => {
  const { errors, warnings } = report.total ?? report;
  return errors > 0 || (strict && warnings > 0) ? 1 : 0;
};

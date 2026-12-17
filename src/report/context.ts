import { posix } from 'node:path';

import type { Context } from '../context/index.js';
import { itemJson } from './json.js';

/** An item as the context carries it. */
type Item = Context['items'][number];

/** The headings the text prints, by section, in the order the items come. */
const HEADINGS: Readonly<Record<string, string>> = {
  principles: 'Principles',
  constraints: 'Constraints',
  scenarios: 'Scenarios',
  decisions: 'Decisions',
  taste: 'Taste',
};

/** `text`'s lines after the first, each indented by `indent`. */
const indented = (text: string, indent: string): string => text.split('\n').join(`\n${indent}`);

/** An item's ID and slug in their usual form, as in `C1 (one-writer)`. */
const named = (item: Item): string => (item.slug === undefined ? item.id : `${item.id} (${item.slug})`);

/** An item and the sub-lines it has, in their usual form; a planned pointer keeps its `(new)`. */
const itemLines = (item: Item, brief: boolean, prefix?: string): string[] => {
  const label = prefix === undefined ? named(item) : `[${prefix}${named(item)}]`;
  const lead = `- **${label}**: ${indented(item.text, '  ')}`;
  if (brief) {
    return [lead];
  }
  const pointers = item.heldBy?.map(({ pointer, result }) => (result === 'planned' ? `${pointer} (new)` : pointer));
  return [
    lead,
    ...(item.because === undefined ? [] : [`  - because: ${indented(item.because, '    ')}`]),
    ...(pointers === undefined ? [] : [`  - held-by: ${pointers.join(', ')}`]),
  ];
};

/**
 * Each scope keeps its own item and Map IDs. With several scopes, label the directory
 * and prefix citations from the root whenever the plan has an unambiguous name.
 */
const scopeText = (context: Context, brief: boolean, index?: number): string => {
  const level = index === undefined ? '##' : '###';
  const prefix = index === 0 ? '/' : index === undefined || context.part === undefined ? undefined : `/${context.part}/`;
  const sections = Object.entries(HEADINGS).flatMap(([section, heading]) => {
    const items = context.items.filter((item) => item.section === section);
    return items.length === 0 ? [] : [
      [`${level} ${heading}`, '', ...items.flatMap((item) => itemLines(item, brief, prefix))].join('\n'),
    ];
  });
  const parts = new Map(context.parts.map((part) => [part.id, named(part)]));
  const paths = context.paths.map(({ path, parts: met, constraints }) => {
    const names = met.map((id) => parts.get(id) ?? id).join(', ') || 'none';
    const extra = constraints === undefined ? '' : ` · constraints: ${constraints.join(', ') || 'none'}`;
    return `- ${path}: ${names}${extra}`;
  });
  const part = context.part === undefined ? '' : ` · /${context.part}`;
  const title = index === undefined ? [] : [`## ${context.plan}${part} · applies under ${posix.dirname(context.plan)}/`];
  return [...title, ...sections, ...(paths.length === 0 ? [] : [[`${level} Paths`, '', ...paths].join('\n')])].join('\n\n');
};

/** Render the selected plans in order, keeping a single plan's markdown unchanged. */
export const renderContextText = (context: Context, brief = false): string => {
  const body = context.scopes === undefined
    ? scopeText(context, brief)
    : context.scopes.map((scope, index) => scopeText(scope, brief, index)).join('\n\n');
  return body === '' ? '' : `${body}\n`;
};

/** The JSON fields shared by a single plan and the plans in a scoped context. */
const scopeJson = (scope: Context) => ({
  plan: scope.plan,
  part: scope.part,
  items: scope.items.map(itemJson),
  paths: scope.paths,
  parts: scope.parts.map(itemJson),
  errors: scope.errors,
  warnings: scope.warnings,
});

/**
 * A v1 reader cannot disambiguate IDs from different plans. Use v2 only when the
 * consumer needs several scopes to see every applicable instruction.
 */
export const renderContextJson = (context: Context): string => {
  const json = context.scopes === undefined ? { schema_version: 1, ...scopeJson(context) } : {
    schema_version: 2,
    plan: context.plan,
    paths: context.paths.map(({ path }) => path),
    scopes: context.scopes.map(scopeJson),
    errors: context.errors,
    warnings: context.warnings,
  };
  return `${JSON.stringify(json, null, 2)}\n`;
};

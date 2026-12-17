import type { Item } from '../items/index.js';
import type { Finding, Line } from '../scan/index.js';
import { citations } from './citations.js';
import { lookup, standalone } from './lookup.js';
import { referenceLines, references } from './references.js';
import type { CitationScope } from './scope.js';

/** Resolve prose and Decision references, reporting each successful reference's target plan. */
export const resolveCitations = (
  lines: readonly Line[],
  items: readonly Item[],
  scope: CitationScope = standalone(items),
  onTarget?: (item: Item, plan: string) => void,
): Finding[] => {
  const index = lookup(scope);
  return [
    ...citations(lines, index, referenceLines(items)),
    ...references(items, index, onTarget),
  ].toSorted((a, b) => a.line - b.line);
};

import type { Item } from '../items/index.js';

/** A plan's lookup environment. Ancestors start at the nearest enclosing scope. */
export type CitationScope = {
  readonly plan: string;
  readonly part?: string;
  readonly items: readonly Item[];
  readonly ancestors: readonly CitationScope[];
  /** Refuse ambiguity before opening any of the candidates. */
  readonly target: (item: Item) => CitationScope | 'ambiguous' | undefined;
};

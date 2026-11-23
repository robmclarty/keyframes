import type { SubLine } from './items.js';

/** One `name count` pair of a `budget:` sub-line, as written, before anyone asks whether the name is a budget. */
export type BudgetPair = {
  /** The line of the plan the pair is on. */
  readonly line: number;
  /** The pair as written, trimmed. */
  readonly written: string;
  /** The name in lowercase: the letters the pair opens with, or an empty string when it opens with none. */
  readonly name: string;
  /** What follows the name and its separator, trimmed: a count, if the pair is well formed. */
  readonly count: string;
  /** Whether the pair is in its usual form, `map 8`, not a variant such as `map:8` or `map=8`. */
  readonly usual: boolean;
};

// A name, then a space in the usual form or the `:` or `=` a command line writes, then the rest.
const PAIR = /^([A-Za-z]*)([ \t]*[:=]?[ \t]*)(.*)$/;

/** Reads one pair, already trimmed and not empty. */
const readPair = (written: string, line: number): BudgetPair => {
  const [, name = '', separator = '', count = ''] = PAIR.exec(written) ?? [];
  return { line, written, name: name.toLowerCase(), count: count.trim(), usual: separator.trim() === '' };
};

/**
 * Reads a `budget:` sub-line's value into its pairs, split at commas, each on the line it's written
 * on: the usual `map 8`, or `map:8` or `map=8`. It reads only the shape. Whether a name is a
 * budget, and a count a whole number, is for whoever checks the budgets. An empty piece, as a
 * trailing comma leaves, is no pair.
 */
export const readBudgetPairs = (sub: SubLine): BudgetPair[] =>
  sub.parts.flatMap((part) =>
    part.text
      .split(',')
      .map((piece) => piece.trim())
      .filter((piece) => piece !== '')
      .map((piece) => readPair(piece, part.line)),
  );

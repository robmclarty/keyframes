import type { Item } from '../items/index.js';
import { finding, type Finding } from '../scan/index.js';
import { missingId, slugMismatch, type Lookup } from './lookup.js';
import { nameNotes, readReference, rootedPrefix } from './name.js';

type SubLine = Item['subLines'][number];

/** The ID of a reference, without its qualifier. The target plan is reported separately. */
export const referenceId = (value: string): string | undefined => readReference(value)?.id.id;

/** Whether a sub-line's value is a reference rather than prose. */
const isReference = (sub: SubLine): boolean => sub.key === 'superseded-by' || sub.key === 'resolved-by';

/** The line numbers a reference's value covers, which aren't read again for citations. */
export const referenceLines = (items: readonly Item[]): ReadonlySet<number> =>
  new Set(
    items.flatMap((item) =>
      item.subLines
        .filter(isReference)
        .flatMap((sub) => [sub.line, ...sub.parts.map((part) => part.line)]),
    ),
  );

/** The error for a reference that doesn't name a decision, saying what it names instead. */
const bad = (sub: SubLine, what: string): Finding =>
  finding(
    'bad-reference',
    sub.line,
    `"${sub.key}: ${sub.value.replaceAll('\n', ' ')}" ${what}; the usual form is - ${sub.key}: D<n>`,
  );

/** A Decision may settle items here or below it, or in a different branch. */
const reference = (sub: SubLine, lookup: Lookup, onTarget: (plan: string) => void): Finding[] => {
  const read = readReference(sub.value);
  if (read === undefined) {
    return [bad(sub, `isn't a decision's ID`)];
  }
  const found = lookup.find(read);
  if ('problem' in found) {
    return [bad(sub, found.problem)];
  }
  const { id, prefix, bracketed, bareId } = read;
  const [first] = found.matches;
  if (first === undefined) {
    return [bad(sub, `names ${id.id}, but ${missingId(read, found)}`)];
  }
  if (first.item.section !== 'decisions') {
    return [bad(sub, `names ${id.id}, which isn't a decision`)];
  }
  if (first.scope.ancestors.some((scope) => scope.plan === lookup.origin.plan)) {
    return [bad(sub, `names a decision below this plan. Settle it here or move the item to ${first.scope.plan}`)];
  }
  if (found.target === undefined) {
    return [slugMismatch(sub.value, read, found, sub.line)];
  }
  const { scope, item } = found.target;
  onTarget(scope.plan);
  const notes = nameNotes(read);
  const self = prefix !== '' && scope.plan === lookup.origin.plan;
  if (bracketed || !bareId || self || read.pathSpace) {
    // Dropping the slug can redirect a reference to a nearer Decision with the same ID.
    let name = `${self ? '' : prefix}${id.id}`;
    if (first.scope.plan !== scope.plan) {
      const path = rootedPrefix(scope);
      name = path === undefined ? `${id.id} (${item.slug ?? ''})` : `${path}${id.id}`;
    }
    const form = name === id.id ? 'the bare ID: ' : '';
    notes.push(`"${sub.key}: ${sub.value}" reads fine; the usual form is ${form}- ${sub.key}: ${name}`);
  }
  return notes.map((note) => finding('alternate-form', sub.line, note));
};

/** Check references once and associate successful lookups with the item that declares them. */
export const references = (
  items: readonly Item[],
  lookup: Lookup,
  onTarget?: (item: Item, plan: string) => void,
): Finding[] =>
  items.flatMap((item) =>
    item.subLines.filter(isReference).flatMap((sub) => reference(sub, lookup, (plan) => onTarget?.(item, plan))),
  );

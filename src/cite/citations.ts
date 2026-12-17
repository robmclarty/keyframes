import { finding, type Finding, type Line } from '../scan/index.js';
import { missingId, slugMismatch, type Lookup } from './lookup.js';
import { CITATION, nameNotes, readCitation, usual } from './name.js';

/** What one citation on line `line` finds: an error, a note for each variant it uses, or nothing. */
const citation = (match: RegExpExecArray, line: number, lookup: Lookup): Finding[] => {
  const read = readCitation(match);
  if (read === undefined) {
    return [];
  }
  const { written, id, slug, spaced, bareId, prefix } = read;
  const found = lookup.find(read);
  const note = (message: string): Finding => finding('alternate-form', line, message);
  if ('problem' in found) {
    return bareId ? [] : [finding('broken-citation', line, `${written} ${found.problem}`)];
  }
  if (found.target === undefined) {
    // A bare [S3] with no matching item can be an ordinary link.
    if (bareId) {
      return [];
    }
    return found.matches.length === 0
      ? [finding('broken-citation', line, `${written} cites ${id.id}, but ${missingId(read, found)}`)]
      : [slugMismatch(written, read, found, line)];
  }
  const { item, scope } = found.target;
  if (item.slug === undefined) {
    return [];
  }
  const self = prefix !== '' && scope.plan === lookup.origin.plan;
  const form = usual(item, self ? '' : prefix);
  const notes = nameNotes(read);
  if (bareId) {
    notes.unshift(`"${written}" reads fine, though it can't notice a rename; the usual form is ${form}`);
  } else {
    notes.push(...(slug?.notes ?? []));
    if (spaced || read.pathSpace) {
      notes.push(`"${written}" reads fine; the usual form is ${form}`);
    }
  }
  if (self) {
    notes.push(`${written} cites this plan's own item; the usual form inside a plan is bare: ${form}`);
  }
  return notes.map(note);
};

/** Resolve citations outside code and comments. Reference lines are read separately. */
export const citations = (
  lines: readonly Line[],
  lookup: Lookup,
  skip: ReadonlySet<number>,
): Finding[] =>
  lines
    .filter((line) => !skip.has(line.number))
    .flatMap((line) =>
      [...line.prose.matchAll(CITATION)].flatMap((match) => citation(match, line.number, lookup)),
    );

import { readId, readSlug, type Item } from '../items/index.js';
import type { CitationScope } from './scope.js';

// Keep the prefix separate from the ID so every part name goes through the same reader as a slug.
export const CITATION = /\[((?:[^()[\]\r\n]*\/)?)([ \t]*)([A-Za-z])(\d+)([ \t]*)(?:\(([^()[\]\r\n]*)\)([ \t]*))?\]/g;
const REFERENCE = new RegExp(`^${CITATION.source}$`);

/** Read a bracketed match, keeping missing and unreadable slugs distinct. */
export const readCitation = (match: RegExpExecArray) => {
  const [written, path = '', open = '', letter = '', digits = '', gap, slugText, close = ''] = match;
  const id = readId(letter, digits);
  if (id === undefined) {
    return undefined;
  }
  const slug = slugText === undefined ? undefined : readSlug(slugText);
  const rooted = path.trimStart().startsWith('/');
  const segments = path.split('/').slice(rooted ? 1 : 0, -1);
  const names = segments.map(readSlug);
  const prefix = (rooted ? '/' : '') + names.map((name) => `${name?.slug ?? ''}/`).join('');
  const spaced = gap !== ' ' || slugText !== slugText?.trim() || close !== '';
  const pathSpace = open !== '' || path !== path.trim() || segments.some((segment) => segment !== segment.trim());
  return { written, id, slug, bareId: slugText === undefined, rooted, names, prefix, spaced, pathSpace };
};

/** A reference uses the same grammar with optional brackets, on its own sub-line. */
export const readReference = (value: string) => {
  const bracketed = value.startsWith('[');
  const match = REFERENCE.exec(bracketed ? value : `[${value}]`);
  const read = match === null ? undefined : readCitation(match);
  return read === undefined || read.names.includes(undefined) ? undefined : { ...read, bracketed };
};

export type Name = NonNullable<ReturnType<typeof readCitation>>;

/** A citation's usual form, retaining a qualifying prefix when it identifies the target. */
export const usual = (item: Item, prefix = ''): string => `[${prefix}${item.id} (${item.slug ?? ''})]`;

/** Variants shared by citations and references, including slug variants in the Map names. */
export const nameNotes = (read: Name): string[] =>
  [...read.id.notes, ...read.names.flatMap((name) => name?.notes ?? [])];

/** A root-qualified prefix, when the scope can be named unambiguously. */
export const rootedPrefix = (scope: CitationScope): string | undefined => {
  if (scope.ancestors.length === 0) {
    return '/';
  }
  return scope.part === undefined ? undefined : `/${scope.part}/`;
};

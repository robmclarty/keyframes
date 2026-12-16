import { readItems, type Item } from '../items/index.js';
import { readLiteralPath, type Repo } from '../repo/index.js';
import { scan } from '../scan/index.js';
import { CITATION, readCitation, usual } from './citations.js';
import { lookup, type Lookup } from './lookup.js';

// Stop at the first byte beyond this limit, before decoding the text.
export const MAX_CITATION_BYTES = 1024 * 1024;

type Problem = { readonly problem: string };
type Index = { readonly byId: Lookup; readonly bySlug: ReadonlyMap<string | undefined, readonly Item[]> };

/** A repair for one full citation, or nothing if it matches. A shared slug never chooses an item. */
const repair = (match: RegExpExecArray, index: Index): string | undefined => {
  const read = readCitation(match);
  if (read === undefined || read.bareId) {
    return undefined;
  }
  const { written, id: { id }, slug } = read;
  const item = index.byId.get(id);
  if (slug !== undefined && item?.slug === slug.slug) {
    return undefined;
  }
  const candidates = slug === undefined ? [] : (index.bySlug.get(slug.slug) ?? []);
  const others = candidates.map(usual).join(', ');
  if (item !== undefined) {
    const current = item.slug === undefined ? `add a slug to ${id} in keyframes.md` : `now ${usual(item)}`;
    const also = others === '' ? '' : `. Check whether you meant ${others}`;
    return `stale-citation  ${written} cites ${id}, ${current}${also}`;
  }
  if (candidates.length === 1) {
    return `moved-citation  ${written} has no ${id}, did you mean ${others}?`;
  }
  const why = others === '' ? 'no matching ID or slug' : `no ${id} and a slug shared by ${others}`;
  return `unknown-citation  ${written} has ${why}, check keyframes.md`;
};

/** Scan raw lines, counting code points only from the preceding finding on the same line. */
const findings = (name: string, text: string, index: Index): string => {
  let output = '';
  for (const [line, raw] of text.split(/\r\n?|\n/).entries()) {
    let previous = 0;
    let column = 1;
    for (const match of raw.matchAll(CITATION)) {
      const message = repair(match, index);
      if (message !== undefined) {
        while (previous < match.index) {
          previous += (raw.codePointAt(previous) ?? 0) > 0xffff ? 2 : 1;
          column += 1;
        }
        output += `${name}:${String(line + 1)}:${String(column)}  ${message}\n`;
      }
    }
  }
  return output;
};

/** Deduplicate normalized literal file names and put them in code unit order before reading. */
const fileNames = (written: readonly string[]): string[] | Problem => {
  const names = new Set<string>();
  for (const name of written) {
    const read = readLiteralPath(name);
    if ('problem' in read) {
      return { problem: `${JSON.stringify(name)} ${read.problem}` };
    }
    if (read.directory) {
      return { problem: `${JSON.stringify(name)} ends in "/". Name a file inside the repo` };
    }
    names.add(read.path);
  }
  return [...names].toSorted();
};

/** Require a regular file in the repo and check its size before allocating space for its bytes. */
const fileBytes = (repo: Repo, name: string): Uint8Array | Problem => {
  const stat = repo.stat(name);
  if (stat?.kind === 'outside') {
    return { problem: `${JSON.stringify(name)} resolves outside the repo. Choose a file inside it` };
  }
  if (stat?.kind !== 'file') {
    return { problem: `${JSON.stringify(name)} isn't a file in the repo. Check the path and its case` };
  }
  return stat.size > MAX_CITATION_BYTES ? tooLarge(JSON.stringify(name)) : repo.read(name);
};

/** The same limit applies to each file and to stdin. */
const tooLarge = (name: string): Problem => ({ problem: `${name} exceeds 1 MiB. Supply at most 1,048,576 bytes` });

/** Read and decode one input, stripping a leading BOM. Never expose an absolute path in a read error. */
const readText = (name: string, read: () => Uint8Array | Problem): { text: string } | Problem => {
  let bytes: Uint8Array | Problem;
  try {
    bytes = read();
  } catch {
    return { problem: `${name} can't be read. Check that the input is readable` };
  }
  if ('problem' in bytes) {
    return bytes;
  }
  if (bytes.byteLength > MAX_CITATION_BYTES) {
    return tooLarge(name);
  }
  if (bytes.includes(0)) {
    return { problem: `${name} contains NUL. Supply UTF-8 text without NUL bytes` };
  }
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
  } catch {
    return { problem: `${name} isn't UTF-8. Supply UTF-8 text` };
  }
};

/**
 * Check citations against only the root plan's items. Keep the output until every input has
 * succeeded, so a read problem never gives a partial verdict.
 */
export const checkCitations = (
  planText: string,
  repo: Repo,
  input: readonly string[] | (() => Uint8Array),
): { readonly output: string } | Problem => {
  const { items } = readItems(scan(planText).lines);
  const byId = lookup(items);
  if (byId.size !== items.length) {
    return { problem: 'duplicate IDs make citations ambiguous. Run keyframes check to fix the plan' };
  }
  const index = { byId, bySlug: Map.groupBy(items, (item) => item.slug) };
  const names = typeof input === 'function' ? ['<stdin>'] : fileNames(input);
  if ('problem' in names) {
    return names;
  }
  let output = '';
  for (const name of names) {
    const shown = /[\r\n]/.test(name) ? JSON.stringify(name) : name;
    const read = readText(shown, typeof input === 'function' ? input : () => fileBytes(repo, name));
    if ('problem' in read) {
      return read;
    }
    output += findings(shown, read.text, index);
  }
  return { output };
};

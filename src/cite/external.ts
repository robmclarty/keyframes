import { readItems, type Item } from '../items/index.js';
import { readLiteralPath, scopedProblem, type Repo } from '../repo/index.js';
import { scan } from '../scan/index.js';
import { lookup, standalone, type Lookup } from './lookup.js';
import { CITATION, readCitation, rootedPrefix, usual } from './name.js';
import type { CitationScope } from './scope.js';

// Stop at the first byte beyond this limit, before decoding the text.
export const MAX_CITATION_BYTES = 1024 * 1024;

type Problem = { readonly problem: string };

/** A repair for one full citation, or nothing if it matches. A shared slug never chooses an item. */
const repair = (match: RegExpExecArray, index: Lookup): string | undefined => {
  const read = readCitation(match);
  if (read === undefined || read.bareId) {
    return undefined;
  }
  const { written, id: { id }, slug, prefix } = read;
  const result = index.find(read);
  if ('problem' in result) {
    return `unknown-citation  ${written} ${result.problem}`;
  }
  const { plans, target, matches } = result;
  if (slug !== undefined && target?.item.slug === slug.slug) {
    return undefined;
  }
  const candidate = (item: Item, scope: CitationScope): string => {
    if (prefix !== '' || scope.plan === index.origin.plan) {
      return usual(item, prefix);
    }
    const path = rootedPrefix(scope);
    return path === undefined ? `${item.id} (${item.slug ?? ''}) in ${scope.plan}` : usual(item, path);
  };
  const candidates = slug === undefined ? [] : plans.flatMap(({ scope, bySlug }) =>
    (bySlug.get(slug.slug) ?? []).map((item) => candidate(item, scope)),
  );
  const others = candidates.join(', ');
  if (matches.length > 0) {
    const current = matches.map(({ item, scope }) => item.slug === undefined
      ? `add a slug to ${id} in ${scope.plan}`
      : `now ${candidate(item, scope)}`,
    ).join(', ');
    const also = others === '' ? '' : `. Check whether you meant ${others}`;
    return `stale-citation  ${written} cites ${id}, ${current}${also}`;
  }
  if (candidates.length === 1) {
    return `moved-citation  ${written} has no ${id}, did you mean ${others}?`;
  }
  const why = others === '' ? 'no matching ID or slug' : `no ${id} and a slug shared by ${others}`;
  return `unknown-citation  ${written} has ${why}, check ${plans.map(({ scope }) => scope.plan).join(', ')}`;
};

/** Scan raw lines, counting code points only from the preceding finding on the same line. */
const findings = (name: string, text: string, index: Lookup): string => {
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
const fileNames = (written: readonly string[], scoped: boolean): string[] | Problem => {
  const names = new Set<string>();
  for (const name of written) {
    const read = readLiteralPath(name);
    if ('problem' in read) {
      return { problem: `${JSON.stringify(name)} ${scopedProblem(read.problem, scoped)}` };
    }
    if (read.directory) {
      return { problem: `${JSON.stringify(name)} ends in "/". Name a file inside the ${scoped ? 'plan directory' : 'repo'}` };
    }
    names.add(read.path);
  }
  return [...names].toSorted();
};

/** Require a regular file in the repo and check its size before allocating space for its bytes. */
const fileBytes = (repo: Repo, name: string, scoped: boolean): Uint8Array | Problem => {
  const base = scoped ? 'plan directory' : 'repo';
  const stat = repo.stat(name);
  if (stat?.kind === 'outside') {
    return { problem: `${JSON.stringify(name)} resolves outside the ${base}. Choose a file inside it` };
  }
  if (stat?.kind !== 'file') {
    return { problem: `${JSON.stringify(name)} isn't a file in the ${base}. Check the path and its case` };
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
 * All inputs resolve from the invocation plan. Keep the output until every input has
 * succeeded, so a read problem never gives a partial verdict.
 */
export const checkCitations = (
  planText: string,
  repo: Repo,
  input: readonly string[] | (() => Uint8Array),
  scope?: CitationScope,
): { readonly output: string } | Problem => {
  const index = lookup(scope ?? standalone(readItems(scan(planText).lines).items));
  const duplicate = index.duplicate();
  if (duplicate !== undefined) {
    return duplicate;
  }
  const scoped = index.origin.ancestors.length > 0;
  const names = typeof input === 'function' ? ['<stdin>'] : fileNames(input, scoped);
  if ('problem' in names) {
    return names;
  }
  let output = '';
  for (const name of names) {
    const shown = /[\r\n]/.test(name) ? JSON.stringify(name) : name;
    const read = readText(shown, typeof input === 'function' ? input : () => fileBytes(repo, name, scoped));
    if ('problem' in read) {
      return read;
    }
    output += findings(shown, read.text, index);
    const problem = index.duplicate();
    if (problem !== undefined) {
      return problem;
    }
  }
  return { output };
};

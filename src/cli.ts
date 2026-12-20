import { readFileSync, readSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, join, posix, relative, resolve, sep } from 'node:path';

import { check, contextReports, discover, exitCode, findPlan, readBudgets, type BudgetOverrides, type Plan } from './check/index.js';
import { checkCitations, MAX_CITATION_BYTES } from './cite/index.js';
import { physicalPath, selectScopes } from './context/index.js';
import { init, SNIPPET } from './init/index.js';
import { readItems, readSlug, type Item } from './items/index.js';
import { scan } from './scan/index.js';
import { KEYFRAMES } from './name.js';
import { contextProblem, diskRepo, mapDirectory, mappedDirectories, readPath, type Repo } from './repo/index.js';
import { renderContextJson, renderContextText, renderJson, renderText } from './report/index.js';

/** Where the CLI writes: stdout for what was asked for, stderr for usage and read problems and errors. */
export type Io = {
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
};

type Command = 'init' | 'check' | 'context' | 'cite';

/** What a command line asks for, once it's understood. */
type Request =
  | { readonly kind: 'help' }
  | { readonly kind: 'version' }
  | { readonly kind: 'usage'; readonly problem: string }
  | {
      readonly kind: 'command';
      readonly command: Command;
      /** The directory `init` and `check` take, or the paths `context` and `cite` take, as written. */
      readonly args: readonly string[];
      readonly flags: ReadonlySet<string>;
      /** The budgets the --budget flags set, each flag applied in order, over the plan's and the defaults. */
      readonly budgets: BudgetOverrides;
    };

// The flags each command takes. Help and version are separate: they work anywhere.
const FLAGS: Readonly<Record<Command, readonly string[]>> = {
  init: [],
  check: ['--json', '--strict', '--budget', '--isolated'],
  context: ['--json', '--brief', '--decisions', '--matches', '--isolated'],
  cite: ['--stdin'],
};

const KNOWN_FLAGS: ReadonlySet<string> = new Set(Object.values(FLAGS).flat());

// The flags that take a value, written after an equals sign: --budget=map:8.
const VALUE_FLAGS: ReadonlySet<string> = new Set(['--budget']);

/** A flag's name, without any value written after an equals sign. */
const flagName = (flag: string): string => flag.split('=', 1)[0] ?? flag;
const HELP_FLAGS: ReadonlySet<string> = new Set(['--help', '-h']);

const USAGE = `Usage:
  keyframes init [dir]                        write a starter keyframes.md; refuse if one exists
  keyframes check [dir] [--json] [--strict] [--budget=<name>:<n>,…] [--isolated]
                                              check a plan and its mapped subtree
  keyframes context [path…] [--brief] [--decisions] [--matches] [--json] [--isolated]
                                              print standing items and Map parts
  keyframes cite <file…>                      check full citations in selected files
  keyframes cite --stdin                      check full citations in standard input
  keyframes --help | --version
`;

const HELP = `keyframes starts and checks keyframes.md, the file where a project's intent is written down.

${USAGE}
dir is a plan directory, defaulting to the working directory. check follows Map directories
below it and reads enclosing plans for citations. Pointers are local to each plan.
For an independent project, check and context accept --isolated to skip parent lookup.
Mapped parts under the chosen root still apply.
check and context read each plan's own Decision budgets, as in "- budget: map 8".
For a single check, --budget=map:8,words:2500 overrides those limits in every checked plan.
Budgets cover words, item, principles, map, constraints, scenarios, decisions, taste,
questions, ideas and depth. The root has depth 0. The default depth budget is 2.

context and cite take paths relative to the working directory, which must hold a plan.
context includes enclosing plans and parts meeting the paths. Without paths it prints only
the chain to this directory. Multi-plan context JSON uses schema version 2.
cite resolves from here for both files and stdin. [sync/C1 (ordered)] names a Map part,
[/C1 (global)] starts at the root.
context --brief omits sub-lines and cannot combine with --json. --decisions includes active
Decisions. --matches lists Constraints pointing at or below each path.
cite reads UTF-8 text up to 1 MiB per input. Use ./ before a filename starting with a dash.

Exit codes:
  0  no errors; context exits 0 whatever the plan's findings
  1  errors, any warning under --strict, or invalid external citations
  2  a usage or read problem, or an unexpected error
`;

/** Whether `name` is one of the commands. */
const isCommand = (name: string): name is Command => Object.hasOwn(FLAGS, name);

/**
 * The budgets the --budget flags set, applied in command-line order so a later flag wins, or
 * what's wrong with one. It takes the flags as written, since a set would drop a
 * repeated flag and lose its place.
 */
const flagBudgets = (
  flags: readonly string[],
): { readonly budgets: BudgetOverrides } | { readonly problem: string } => {
  let budgets: BudgetOverrides = {};
  for (const flag of flags.filter((each) => flagName(each) === '--budget')) {
    const read = readBudgets(flag.slice('--budget='.length), budgets);
    if ('problem' in read) {
      return read;
    }
    budgets = read.budgets;
  }
  return { budgets };
};

/**
 * Reads a command line into a request, or the first usage problem in it.
 *
 * Help and version win wherever they appear. Flags may come before or after the command, since
 * nothing is ambiguous about either order.
 */
const parse = (argv: readonly string[]): Request => {
  if (argv[0] === 'help' || argv.some((arg) => HELP_FLAGS.has(arg))) {
    return { kind: 'help' };
  }
  // Not -v, which could as well mean verbose: a variant reads one way only.
  if (argv.includes('--version')) {
    return { kind: 'version' };
  }
  const flags = argv.filter((arg) => arg.startsWith('-'));
  const [command, ...args] = argv.filter((arg) => !arg.startsWith('-'));
  // Citation callers expect exactly one diagnostic line, even for usage errors.
  const usage = (problem: string): Request => ({
    kind: 'usage',
    problem: command === 'cite'
      ? `${oneLine(problem)}. Use cite <file…> or cite --stdin.\n`
      : `${problem}\n\n${USAGE}`,
  });
  const unknown = flags.find((flag) => !KNOWN_FLAGS.has(flagName(flag)));
  if (unknown !== undefined) {
    return usage(`unknown flag "${unknown}"`);
  }
  if (command === undefined) {
    return usage('missing a command');
  }
  if (!isCommand(command)) {
    return usage(`unknown command "${command}"`);
  }
  const misplaced = flags.find((flag) => !FLAGS[command].includes(flagName(flag)));
  if (misplaced !== undefined) {
    return usage(`${command} doesn't take ${flagName(misplaced)}`);
  }
  const shaped = flags.find((flag) => VALUE_FLAGS.has(flagName(flag)) !== flag.includes('='));
  if (shaped !== undefined) {
    const name = flagName(shaped);
    return usage(VALUE_FLAGS.has(name) ? `${name} takes a value, as in ${name}=map:8` : `${name} takes no value`);
  }
  const budgets = flagBudgets(flags);
  if ('problem' in budgets) {
    return usage(`--budget: ${budgets.problem}`);
  }
  if (command === 'cite') {
    const stdin = flags.includes('--stdin');
    if (flags.length > 1 || (stdin && args.length > 0) || (!stdin && args.length === 0)) {
      return usage('choose one or more files or a single --stdin');
    }
  } else if (command === 'context') {
    if (flags.includes('--brief') && flags.includes('--json')) {
      return usage('context takes either --brief or --json');
    }
    const unread = args.map((path) => ({ path, read: readPath(path) })).find(({ read }) => 'problem' in read);
    if (unread !== undefined && 'problem' in unread.read) {
      return usage(`"${unread.path}" ${contextProblem(unread.read.problem)}`);
    }
  } else if (args.length > 1) {
    return usage(`${command} takes one directory, not ${String(args.length)}`);
  }
  return { kind: 'command', command, args, flags: new Set(flags), budgets: budgets.budgets };
};

/** The version in this package's package.json, one level above this file in src/ and dist/. */
const packageVersion = (): string => {
  const manifest: unknown = JSON.parse(
    readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
  );
  if (
    typeof manifest === 'object' &&
    manifest !== null &&
    'version' in manifest &&
    typeof manifest.version === 'string'
  ) {
    return manifest.version;
  }
  throw new Error('package.json has no version');
};

/** The repo root a command works in, from `dir` or the working directory, or why there's none. */
const rootOf = (dir: string | undefined): { readonly root: string } | { readonly problem: string } => {
  const root = resolve(dir ?? '.');
  const stats = statSync(root, { throwIfNoEntry: false });
  if (stats === undefined) {
    return { problem: `there's no directory ${dir ?? '.'}` };
  }
  return stats.isDirectory() ? { root } : { problem: `${dir ?? '.'} isn't a directory` };
};

/** A plan directory above the invocation, and the nearest Map part connecting them if any. */
type Above = {
  readonly plan: Plan;
  readonly repo: Repo;
  readonly base: string;
  readonly items: readonly Item[];
  readonly entry?: Item;
};

/** A plan outside the known project can join it only by establishing a Map connection. */
const candidate = (path: string, base: string): Above | undefined => {
  let repo: Repo;
  let found: ReturnType<typeof findPlan>;
  try {
    repo = diskRepo(path);
    found = findPlan(repo);
  } catch {
    // A directory outside the known project may be inaccessible.
    return undefined;
  }
  if ('problem' in found) {
    return undefined;
  }
  const { items } = readItems(scan(found.plan.text).lines);
  return { base, plan: found.plan, repo, items };
};

/** Walk physical parents once. Unrelated plans matter only for an optional init suggestion. */
const above = (root: string): { project?: Above; nearest?: Above; parent?: Above } => {
  const start = realpathSync.native(root);
  // A nearer independent plan may name the same child. Keep every route back to the invocation.
  const connected = new Map<string, Above>();
  const result: { project?: Above; nearest?: Above; parent?: Above } = {};
  for (let dir = start; dirname(dir) !== dir; ) {
    dir = dirname(dir);
    const base = relative(dir, start).split(sep).join('/');
    const found = candidate(dir, base);
    if (!found) {
      continue;
    }
    result.nearest ??= found;
    // Each proven route records the direct parent it reaches. A higher plan can bypass a stray.
    for (const { path, item } of mappedDirectories(found.items, found.repo)) {
      const child = join(dir, path);
      const parent = child === start ? { ...found, entry: item } : connected.get(child);
      const prior = connected.get(dir);
      if (parent && (!prior || parent.base.length < prior.base.length)) {
        connected.set(dir, parent);
        result.parent = parent;
        result.project = found;
      }
    }
  }
  return result;
};

/** Offer a collision-free Map entry without modifying the ancestor. */
const initAdvice = (root: string): string | undefined => {
  const { parent, nearest } = above(root);
  const owner = parent ?? nearest;
  if (!owner) {
    return undefined;
  }
  const { base, entry, plan, items } = owner;
  const file = '../'.repeat(base.split('/').length) + plan.name;
  const path = base + '/keyframes.md';
  const wrote = `Wrote ${/[\r\n]/.test(path) ? JSON.stringify(path) : path}`;
  if (entry) {
    const label = entry.id + (entry.slug ? ` (${entry.slug})` : '');
    return `${wrote}, the plan of ${label} in ${file}.\n`;
  }
  const claim = mapDirectory(base);
  if (!claim) {
    return `${wrote}. To include it in ${file}, rename the directory so one Map path can name it.\n`;
  }
  const parts = items.filter((item) => item.section === 'map');
  const next = parts.reduce((number, part) => {
    const id = BigInt(part.id.slice(1));
    return id >= number ? id + 1n : number;
  }, 1n);
  const slug = readSlug(basename(root))?.slug ?? 'part';
  let name = slug;
  for (let n = 2; parts.some((item) => item.slug === name); n++) {
    name = slug + '-' + String(n);
  }
  return `${wrote}. If this is part of ${file}, add it to the Map:\n\n- **M${String(next)} (${name})**: …\n  - paths: ${claim}\n`;
};

/**
 * Checks the plan in `root`, with `budgets` set over its own for this run, writes the report to stdout, and returns the exit
 * code it earns. A plan that can't be found or read is a read problem: it goes to stderr and exits 2.
 */
const runCheck = (root: string, flags: ReadonlySet<string>, budgets: BudgetOverrides, io: Io): number => {
  const repo = diskRepo(root);
  const found = findPlan(repo);
  if ('problem' in found) {
    io.stderr(`${KEYFRAMES}: ${found.problem}\n`);
    return 2;
  }
  const project = flags.has('--isolated') ? undefined : above(root).project;
  const report = check(project?.plan ?? found.plan, project?.repo ?? repo, budgets, project?.base);
  io.stdout(flags.has('--json') ? renderJson(report) : renderText(report));
  return exitCode(report, flags.has('--strict'));
};

/** The stderr line for a plan with errors, or nothing when it has none. */
const errorLine = ({ plan, errors }: { plan: string; errors: number }): string =>
  errors === 0
    ? ''
    : `${plan} has ${String(errors)} ${errors === 1 ? 'error' : 'errors'}; run keyframes check to see ${errors === 1 ? 'it' : 'them'}\n`;

/** Reads no further than the first excess byte, even if the writer keeps the pipe open. */
const readStdin = (): Uint8Array => {
  const bytes = new Uint8Array(MAX_CITATION_BYTES + 1);
  let used = 0;
  while (used < bytes.length) {
    const count = readSync(0, bytes, used, bytes.length - used, null);
    if (count === 0) {
      break;
    }
    used += count;
  }
  return bytes.subarray(0, used);
};

/** Checks only the selected text, writing findings once every input has been read successfully. */
const runCite = (root: string, files: readonly string[], io: Io): number => {
  const repo = diskRepo(root);
  const found = findPlan(repo);
  if ('problem' in found) {
    io.stderr(`${KEYFRAMES}: ${found.problem}. Check the root plan and run keyframes check.\n`);
    return 2;
  }
  const project = above(root).project;
  const scopes = discover(project?.plan ?? found.plan, project?.repo ?? repo, project?.base ?? '', []);
  const scope = scopes.at(-1)?.scope;
  const result = checkCitations(found.plan.text, repo, files.length === 0 ? readStdin : files, scope);
  if ('problem' in result) {
    io.stderr(`${KEYFRAMES}: ${oneLine(result.problem)}\n`);
    return 2;
  }
  if (result.output === '') {
    return 0;
  }
  io.stdout(result.output);
  return 1;
};

/**
 * Prints the items in the plan in `root` that apply to `paths`, and each path's Map parts. A plan
 * with findings still prints and exits 0, with one stderr line when it has errors. A plan that
 * can't be found or read is a read problem: it goes to stderr and exits 2.
 */
const runContext = (root: string, paths: readonly string[], flags: ReadonlySet<string>, io: Io): number => {
  const repo = diskRepo(root);
  const found = findPlan(repo);
  if ('problem' in found) {
    io.stderr(`${KEYFRAMES}: ${found.problem}\n`);
    return 2;
  }
  const project = flags.has('--isolated') ? undefined : above(root).project;
  const base = project?.base ?? '';
  const physical = paths.map((path) => {
    const read = readPath(path);
    return 'problem' in read ? path : physicalPath(repo, read.path);
  });
  const reports = contextReports(project?.plan ?? found.plan, project?.repo ?? repo, base,
    physical.map((path) => path ? posix.join(base, path) : base));
  const context = selectScopes(reports, found.plan.name, paths, {
    decisions: flags.has('--decisions'),
    matches: flags.has('--matches'),
    repo: project?.repo ?? repo,
  }, physical, base);
  if ('problem' in context) {
    io.stderr(`${KEYFRAMES}: ${context.problem}\n\n${USAGE}`);
    return 2;
  }
  io.stdout(flags.has('--json') ? renderContextJson(context) : renderContextText(context, flags.has('--brief')));
  const line = context.scopes && context.errors
    ? `selected plans have ${String(context.errors)} ${context.errors === 1 ? 'error' : 'errors'}; run keyframes check at the root\n`
    : errorLine(context);
  if (line !== '') {
    io.stderr(line);
  }
  return 0;
};

/**
 * Writes a starter plan in `root`, then prints the agent snippet with one line saying where to paste
 * it. A plan already there, in any case, goes to stderr and exits 2, since init never overwrites.
 */
const runInit = (root: string, dir: string | undefined, io: Io): number => {
  const advice = initAdvice(root);
  const result = init(root);
  if ('problem' in result) {
    io.stderr(`${KEYFRAMES}: ${result.problem}\n`);
    return 2;
  }
  if (advice) {
    io.stdout(advice);
    return 0;
  }
  const plan = dir === undefined ? result.written : join(dir, result.written);
  io.stdout(
    `Wrote ${plan}. For session hooks and temporary budgets, see https://github.com/robmclarty/keyframes/blob/main/docs/getting-started.md\nPaste this into the file your agents already read, such as AGENTS.md or CLAUDE.md:\n\n${SNIPPET}`,
  );
  return 0;
};

/** Runs a command in the root it names, once that root is found. */
const runCommand = (request: Extract<Request, { kind: 'command' }>, io: Io): number => {
  const dir = request.command === 'init' || request.command === 'check' ? request.args[0] : undefined;
  const found = rootOf(dir);
  if ('problem' in found) {
    io.stderr(`${KEYFRAMES}: ${found.problem}\n`);
    return 2;
  }
  switch (request.command) {
    case 'cite':
      return runCite(found.root, request.args, io);
    case 'check':
      return runCheck(found.root, request.flags, request.budgets, io);
    case 'context':
      return runContext(found.root, request.args, request.flags, io);
    default:
      return runInit(found.root, dir, io);
  }
};

/** Runs a command line once it's parsed, and returns its exit code. */
const dispatch = (argv: readonly string[], io: Io): number => {
  const request = parse(argv);
  switch (request.kind) {
    case 'help':
      io.stdout(HELP);
      return 0;
    case 'version':
      io.stdout(`${packageVersion()}\n`);
      return 0;
    case 'usage':
      io.stderr(`${KEYFRAMES}: ${request.problem}`);
      return 2;
    default:
      return runCommand(request, io);
  }
};

/** An unexpected error's message on one line, so the CLI's report of it is one line too. */
const oneLine = (error: unknown): string => {
  if (error instanceof Error && 'path' in error && 'code' in error) {
    return `cannot access the requested path (${String(error.code)}); check the path, links and permissions`;
  }
  const message = (error instanceof Error ? error.message : String(error)).replaceAll(/\s*[\r\n]\s*/g, ' ').trim();
  return message === '' ? 'an unexpected error' : message;
};

/**
 * Runs the keyframes CLI on `argv`, without the node and script paths, and returns its exit code.
 *
 * It never exits the process or touches stdout itself, so tests can call it directly. An unexpected
 * error prints one line, `keyframes: <message>`, and exits 2, since 1 means the command
 * found problems, and 2 already means no verdict was reached.
 */
export const run = (argv: readonly string[], io: Io): number => {
  try {
    return dispatch(argv, io);
  } catch (error) {
    io.stderr(`${KEYFRAMES}: ${oneLine(error)}\n`);
    return 2;
  }
};

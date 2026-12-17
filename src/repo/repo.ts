/** What's at a path, including links that escape the scope or loop. */
export type Stat =
  | { readonly kind: 'file'; readonly size: number }
  | { readonly kind: 'directory' }
  | { readonly kind: 'loop' }
  | { readonly kind: 'outside' };

/**
 * A read-only view of a repo, by root-relative paths that use `/`. `check` sees the tree only
 * through this, so tests run against an in-memory repo and every repo checks case the same way.
 */
export type Repo = {
  /** Paths in this view are relative to a part's plan instead of the project root. */
  readonly scoped: boolean;
  /** A strict descendant rooted at its physical directory, with its canonical relative path. */
  readonly scope: (path: string) => { readonly path: string; readonly repo: Repo } | undefined;
  /** Whether a directory entry is a link, for incidental discovery. */
  readonly isLink: (path: string) => boolean;
  /** What's at `path` with exactly this case, found by reading directory entries, or nothing. */
  readonly stat: (path: string) => Stat | undefined;
  /** The names in a directory as the repo spells them, sorted, or undefined with no directory. */
  readonly list: (path: string) => readonly string[] | undefined;
  /** A file's bytes. It's only read once `stat` has found it. */
  readonly read: (path: string) => Uint8Array;
};

/**
 * A `stat` that finds each segment of a path, in exact case, among its parent's entries before it
 * looks at the path itself, so a case-insensitive disk answers the way a case-sensitive one does.
 */
export const exactStat =
  (list: Repo['list'], look: (path: string) => Stat | undefined): Repo['stat'] =>
  (path) => {
    const segments = path.split('/');
    const found = segments.every(
      (segment, index) => list(segments.slice(0, index).join('/'))?.includes(segment) === true,
    );
    return found ? look(path) : undefined;
  };

/** An incidental directory or move candidate may be private. Required plans still go through the ordinary reader. */
export const probe = <T>(read: () => T): T | undefined => {
  try {
    return read();
  } catch (error) {
    if (error instanceof Error && 'code' in error && (error.code === 'EACCES' || error.code === 'EPERM')) {
      return undefined;
    }
    throw error;
  }
};

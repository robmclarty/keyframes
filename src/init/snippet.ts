/**
 * What `init` prints for a person to paste into the file their agents already read, such as
 * `AGENTS.md`. It's the same in every repo and names no agent or harness, and its check runs
 * through `npx`, so it works where keyframes isn't installed. It gives a pnpm form too, because
 * `npx` refuses to run where `package.json` names pnpm under `devEngines`.
 */
export const SNIPPET = `## Keyframes

This project's intent is in \`keyframes.md\`. Read it before you change code. Follow the Map and
read each part's \`keyframes.md\` above the files you touch. Inside its directory a part adds to
the plans above it and overrides none.

- **Constraints (C)** must always hold. If a change would break one, stop and ask.
- **Scenarios (S)** must keep working.
- **Decisions (D)** are settled. Don't reverse one without asking.
- **Questions (Q)** are open. Raise them; don't settle them on your own.
- **Ideas (I)** aren't agreed yet. Don't build one unless a person asks.
- **Principles (P)** decide judgment calls the plan doesn't cover.
- **Taste (T)** is preference. Follow it unless you have a reason, and say what the reason was.
- **Map (M)** says where things live. Put new code in the part it belongs to.
- In your summary or commit message, cite each item you relied on as \`[C<n> (slug)]\` or
  \`[sync/C<n> (slug)]\` for a part. A leading \`/\` starts the lookup at the root.
- Don't edit \`keyframes.md\` unless a person asks you to. If it looks wrong or incomplete, say so
  and propose the change.
- The one exception: when you move or rename what a \`held-by:\` or \`paths:\` line points at, update
  that line to match, and say that you did.
- After changing anything a plan points at, run \`npx @robmclarty/keyframes check\` from the root,
  or \`pnpm dlx @robmclarty/keyframes check\` in a pnpm project.
`;

/**
 * What `init` prints for a person to paste into the file their agents already read, such as
 * `AGENTS.md`. It's the same in every repo and names no agent or harness, and its check runs
 * through `npx`, so it works where keyframes isn't installed.
 */
export const SNIPPET = `## Keyframes

This project's intent is in \`keyframes.md\`. Read it before you change code.

- **Constraints (C)** must always hold. If a change would break one, stop and ask.
- **Scenarios (S)** must keep working.
- **Decisions (D)** are settled. Don't reverse one without asking.
- **Questions (Q)** are open. Raise them; don't settle them on your own.
- **Ideas (I)** aren't agreed yet. Don't build one unless a person asks.
- **Principles (P)** decide judgment calls the plan doesn't cover.
- **Taste (T)** is preference. Follow it unless you have a reason, and say what the reason was.
- **Map (M)** says where things live. Put new code in the part it belongs to.
- When your work relies on an item, cite it as \`[C<n> (slug)]\` in your summary or commit message.
- Don't edit \`keyframes.md\` unless a person asks you to. If it looks wrong or incomplete, say so
  and propose the change.
- The one exception: when you move or rename what a \`held-by:\` or \`paths:\` line points at, update
  that line to match, and say that you did.
- After changing anything the plan points at, run \`npx @robmclarty/keyframes check\`.
`;

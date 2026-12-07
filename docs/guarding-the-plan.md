# Guarding keyframes.md from agent edits: notes from volley

Volley guards its `keyframes.md` in three layers, and each one covers a gap the others leave. This
note records what the layers are, what changed on 2026-11-28, and what's open before any of it moves
into the keyframes package. Nothing here is decided for keyframes. It's input for a person to weigh
against [P1 (people-own-it)] and the rest of the plan.

## Why the snippet isn't enough

The snippet tells an agent not to edit `keyframes.md` unless a person asks. An agent can ignore it,
and `keyframes check` won't notice. The check asks whether the plan still matches the repo: held-by
tests exist, Map paths are real, budgets hold. It doesn't ask who changed the plan. An agent that
rewrites a Decision and keeps the plan consistent passes the check.

So "agents propose; a person accepts" needs enforcement outside the check, at the points where an
agent's change gets into the plan.

## The three layers in volley

| Layer | Where | What it catches | What it misses |
| --- | --- | --- | --- |
| Permission ask rules | `.claude/settings.json` `permissions.ask` | Claude Code's own file tools (`Edit`, `Write`) on `keyframes.md`, the git hooks and the Claude settings | Anything done through the shell; every other agent |
| Shell guard hook | `.claude/hooks/keyframes-guard.mjs`, a `PreToolUse` hook on `Bash` | A shell command that names `keyframes.md`, skips the pre-commit gate (`--no-verify`, `-n`), or touches `core.hooksPath`, `.githooks` or `.claude/settings*`/`.claude/hooks` | A write that never names the file (a glob, a variable, a script); every other agent |
| Pre-commit gate | `.githooks/pre-commit`, enabled per clone with `git config core.hooksPath .githooks` | Any commit that changes `keyframes.md`, whoever made it: on macOS it shows a dialog that only a person can answer; with no dialog it refuses | Uncommitted edits; `--no-verify`; a clone without `core.hooksPath` set |

The gate is the backstop, since it doesn't depend on the agent or the harness. The hook closes the
gate's own escape routes for Claude Code (skipping it, or switching it off) and catches shell writes
before they happen, not at commit.

The volley commits that built these:

- `d174b5a` (2026-11-04): the ask rules, the hook and the gate.
- `5b75c7a` (2026-11-09): plainly read-only commands (`cat`, `grep`, `git log`, `sed -n Np`, ...)
  pass the hook without asking. AGENTS.md tells every agent to read the plan, and asking on each
  read buried the asks that mattered.
- `ea76df2` (2026-11-22): the hook was commented out of `settings.json` during a rework, which left
  the file as invalid JSON.

## What changed on 2026-11-28

1. **The hook is registered again, in valid JSON.** Commenting it out was the only way to turn it
   off, and Claude Code warned about the invalid file on every launch.
2. **An environment variable switches it off.** The hook exits at once when `KEYFRAMES_GUARD=off`
   is in Claude Code's environment. It's on by default, so forgetting the variable gives you the
   guarded mode. The two ways to set it:
   - `"env": { "KEYFRAMES_GUARD": "off" }` in `.claude/settings.local.json`, which is gitignored.
     This works from the CLI and from an ACP client such as Zed, since both read the settings
     files. A test confirmed the variable reaches hook processes. Settings are read when a session
     starts, so a change takes a new session.
   - `KEYFRAMES_GUARD=off claude`, for one CLI session.
3. **The agent can't flip the switch from the shell.** The hook reads Claude Code's environment,
   not the Bash command's, so `export KEYFRAMES_GUARD=off` in a command does nothing. Editing
   `settings.local.json` is covered by an ask rule for the file tools and by the hook's
   `.claude/settings` pattern for the shell.
4. **`onFailure` is gone.** The hook entry had `"onFailure": "block"`, which isn't a Claude Code
   hook field: the settings schema rejects it, and it never did anything. When a hook crashes,
   Claude Code lets the command through.
5. **The hook asks when it can't read its input.** Since a crash would let the command through, a
   payload that fails to parse now returns an "ask" instead of failing open.

The use: attended sessions, where a person watches, switch it off for less friction, since the gate
still holds at commit. Unattended or long auto-mode runs keep it on, since those are where an agent
could get past the gate with nobody watching.

## The pieces as they stand

The settings, with the hook registered:

```json
{
  "permissions": {
    "ask": [
      "Edit(/keyframes.md)",
      "Edit(/.githooks/**)",
      "Edit(/.claude/hooks/**)",
      "Edit(/.claude/settings.json)",
      "Edit(/.claude/settings.local.json)",
      "Edit(~/.claude/settings.json)"
    ]
  },
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "node \"${CLAUDE_PROJECT_DIR:-.}/.claude/hooks/keyframes-guard.mjs\"",
            "timeout": 10
          }
        ]
      }
    ]
  }
}
```

The hook's shape. The full file is `volley/.claude/hooks/keyframes-guard.mjs`, about 160 lines of
plain Node with no dependencies:

- If `KEYFRAMES_GUARD` is `off`, it exits 0.
- It reads the `PreToolUse` payload from stdin. If it can't, it asks.
- It tests the command against four patterns: names `keyframes.md`; `git commit` with
  `--no-verify` or `-n`; `core.hooksPath` or `.githooks`; `.claude/settings` or `.claude/hooks`.
- If a pattern matches and the command isn't plainly read-only, it prints
  `permissionDecision: "ask"` with the reasons. It asks rather than denies, so a person can still
  approve.
- "Plainly read-only" is strict. It splits the command on `|`, `;`, `&` and newlines, following
  quotes. It refuses to vouch for anything with substitution, process substitution, a heredoc, a
  subshell or a redirect other than to `/dev/null`. Every segment must start with a command on an
  allow list (`cat`, `head`, `grep`, `rg` without `--pre`, `sed -n Np`, `find` without
  `-exec`/`-delete`, read-only `git` subcommands, ...).

The gate, `volley/.githooks/pre-commit`, is a POSIX shell script. It exits 0 unless
`keyframes.md` is staged. Otherwise it shows an `osascript` dialog with the diff stat, with
"Refuse" as the default and a 90-second timeout. It refuses when no dialog can be shown, and says
to commit with `--no-verify` to land the change by hand.

## Open questions for the package

Each has a lean, not a decision.

| Question | Lean |
| --- | --- |
| Does keyframes ship any of this, or document it as a recipe? | Document first, in `docs/agents.md` or this file. The snippet names no harness, and the hook is Claude Code only. |
| Should `keyframes init` offer to install the pre-commit gate? | Maybe, opt-in. It's the one layer that works for every agent. But it writes `core.hooksPath`, which is the clone's git config, and a repo may already use husky or lefthook. |
| How does the gate ask off macOS? | Open. `osascript` is macOS only. Elsewhere it refuses, which is safe but blunt. A TTY prompt works only when a person ran the commit. |
| Should the Claude Code hook ship as a file `init` copies in, or inside a skill ([I4 (skill-form)])? | Leaning toward the skill. Hooks are harness config, the same kind of thing a skill bundles. |
| Is `KEYFRAMES_GUARD` the right name for the switch? | Yes if keyframes owns the hook. It names the tool, not the repo. |
| Does a guard sit with [C3 (no-runtime-deps)]? | Yes. The hook and gate are standalone scripts, not runtime imports. |
| Should `check` report whether the guards are in place (gate enabled, hook registered)? | Doubtful. [C1 (read-only-check)] would allow it, but it's harness state, not the plan matching the repo. |

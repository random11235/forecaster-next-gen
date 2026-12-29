# `skills-lock.json` rolled back by a stale editor buffer

A record, written on 2026-12-24, of `skills-lock.json` being overwritten with a two-month-old copy, how the cause was found, and the EA's mistake in first reading it as an update. Related: [clean-worktrees](clean-worktrees.md), [retros](retros.md), [waiting-on-ralph](waiting-on-ralph.md), [index](index.md).

## What happened (2026-12-24)

- On 2026-12-24 at 11:35:48 +1100, `skills-lock.json` in the main checkout was overwritten with the lock as committed at `random11235/forecaster-next-gen@51255d1c` (2026-10-22), minus its opening `{`, so it did not parse.
- Had it been committed, it would have undone `ff0b5de0`, `3accda6a`, `1ee44649` and `f3744332`.
- It was not committed. The lock on `main` was unchanged at `random11235/forecaster-next-gen@458d74c7`.

## The cause, found by a subagent (2026-12-24)

- Ralph's VS Code window on the main checkout held a stale unsaved buffer of the file, restored across restarts by hot exit.
- A save was refused at 11:35:43 ("File Modified Since") and went through five seconds later, which is consistent with "Overwrite" being chosen at the prompt.
- Evidence: VS Code's local history held an entry at that millisecond, byte-identical to the October lock minus two bytes.
- Ruled out: no agent, git command, hook or the skills installer wrote it. The skills CLI, 1.12.2 on that date, resolved the lock from its working directory and wrote it by temp file and rename.
- Not established that day: how line 1 left the buffer, and which action triggered the save.
- A second stale unsaved buffer, of `docs/agents/issue-tracker.md` dated 2026-11-25, hit the same prompt at 11:35:59 and was not overwritten. The EA told Ralph to run "File: Revert File" on it. Whether he did was not known when the EA session ended on 2026-12-24, so a later session that finds that file modified should suspect this buffer first.

## The EA's mistake (2026-12-24)

- The EA first read the modified lock as a deliberate skills update: it listed `chief-of-staff` as "added" and recommended keeping the change. At Ralph's go-ahead it added the brace back, and it was about to open a PR.
- It caught the error only when checking the lock's git history before the PR: `chief-of-staff` had been renamed `ea` upstream (`3accda6a`, `1ee44649`), and the content matched an old commit.
- Ralph had also questioned it: "I thought this skill no longer existed".
- The git-ignored folders `.agents/skills/chief-of-staff` and `.agents/skills/setup-pre-commit` were left over from October, and the EA had taken them as support for the update.

## Lesson for the EA (2026-12-24)

Before calling an unexplained modified file an update, compare it with the file's own history (`git log -- <file>`). Do not take leftover git-ignored folders as evidence.

## Clean-up (2026-12-24)

Done on 2026-12-24 at Ralph's request:

- The lock was restored with `git checkout`.
- `.claude/skills/chief-of-staff` (a symlink) and `.claude/skills/setup-pre-commit` were deleted.
- `.agents/skills/chief-of-staff` and `.agents/skills/setup-pre-commit` were deleted.

## `.agents/skills` after the clean-up (2026-12-24)

Measured on 2026-12-24 against the lock at `random11235/forecaster-next-gen@458d74c7`. The folder is git-ignored, so no commit records it.

- It held 36 folders.
- Nine were at October hashes: `ask-matt`, `domain-modeling`, `handoff`, `implement`, `retro`, `tdd`, `teach`, `to-tickets` and `wizard`. They were unused, because `.claude/skills` held its own copies.
- `ea` was missing from it.
- Five matched neither the October lock nor the lock at `458d74c7`: `code-review`, `codebase-design`, `grilling`, `implement-spec` and `research`. Of these, Claude read `codebase-design` and `research` through symlinks.

## Left open on 2026-12-24

- Whether to rebuild `.agents/skills` in full. The EA advised against it, because a rebuild would replace the five folders that matched neither lock. Ralph had not decided that day. On 2026-12-29 the EA put the rebuild to him again, as one of nine items; he had not decided when that was written. See [waiting-on-ralph](waiting-on-ralph.md).
- Whether Ralph reverted the stale buffer of `docs/agents/issue-tracker.md`.

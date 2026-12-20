---
status: accepted
---

# A turn finds its ticket from what is on disk, and a worktree subagent's worktree branch comes first

A usage record belongs to the ticket its turn's branch names. The research found that a worktree subagent's transcript doesn't record the worktree's branch: 188 of 197 such transcripts never record it in `gitBranch`, and their turns carry the parent session's branches instead ([#495](https://github.com/random11235/forecaster-next-gen/issues/495), [its findings, finding 2](../research/claude-code-recording-hook.md#findings-that-change-the-specs-assumptions)). Detached checkouts record `"HEAD"` (finding 8), which names no ticket. We find a turn's ticket only from what stays fixed once the turn is written: the transcript, the subagent's `agent-<id>.meta.json` beside it, and, in CI, the job the step runs in. We chose this because every token is to be counted once, never twice and never lost, and the hook and the sweep of transcripts on disk, reading the same session at different times, must put each turn on the same ticket.

**Amendment proposed on 2026-12-20 by [#596](https://github.com/random11235/forecaster-next-gen/issues/596), for the owner to accept or reject.** The owner chose a ledger of every response, which a ticket is an optional label on ([#489](https://github.com/random11235/forecaster-next-gen/issues/489#the-ledger-1)). So a turn its rules give no ticket for is recorded with no ticket, where before it wasn't recorded. The order of the rules stays.

## The rule

No code reads transcripts yet. The build implements this rule and writes it into [`cost-usage-records.md`](../design/cost-usage-records.md), with [ADR 0009](0009-transcripts-are-read-strictly-and-held-not-guessed.md)'s.

A turn's ticket is the first of these that names one, by the branch rule of the spec, [#489](https://github.com/random11235/forecaster-next-gen/issues/489):

1. **The worktree's branch.** For a turn in a subagent transcript whose `agent-<id>.meta.json` names a `worktreeBranch`, that branch.
2. **The turn's branch.** The turn's `gitBranch`.
3. **The CI job's ticket.** In the CI step only: the step's `issue` input, if it is given, and otherwise `GITHUB_HEAD_REF`, the pull request's head branch.

**The ticket is a label.** A turn none of them gives a ticket for is recorded with no ticket: its ledger line names none, it counts on this computer, and it is never posted. That covers a turn on `main` or on a detached `"HEAD"`, and a worktree subagent whose branch names no ticket in a session whose branch names none. A session in a repo no team connects to is recorded with no ticket and no project, as a branch names a GitHub ticket only within the connected repo. A held turn isn't one of these: it waits for a later read, and gets its ticket then.

- **When they disagree, the first wins.** A worktree subagent whose `worktreeBranch` names ticket 214 and whose turns record the spec's branch is recorded on 214: its `gitBranch` isn't the worktree's, as the research found. A turn whose own branch names a ticket is recorded there even in CI. The branch decides a session's ticket, so the step's ticket stands in only for a turn whose branch names none, such as a detached `"HEAD"`.
- **A worktree branch that names no ticket** falls through to the turn's branch. The research's own worktree subagent ran on a branch Claude Code named `worktree-agent-…`. Such a subagent is helping its session, so its turns go to the session's ticket.
- **What this adds to what ADR 0009 reads.** Beside the transcript's fields, a subagent transcript's turns read its meta file's `worktreeBranch`, `worktreePath` and `spawnedWithWorktree`, held as ADR 0009 holds a turn:
  - A subagent transcript whose meta file is missing or isn't JSON is held, all its turns: the file may not be written yet, or a release may have moved it, and its turns' ticket can't be told.
  - A meta file that names a worktree (`spawnedWithWorktree` is `true`, or it has a `worktreePath`) and has no `worktreeBranch` that is text holds its turns too.
  - A meta file that names no worktree gives no worktree branch, and its turns go by their own branch, as the turns of a subagent sharing its session's checkout do.
- **`GITHUB_HEAD_REF` is read only by the CI step,** never by the hook, which runs on people's machines.

## Considered Options

- **The branch of the turn's `cwd`, read when the hook runs.** Not chosen. The worktree may already be gone when the session ends (the research's note on finding 2), so there is nothing to read. Where it is still there, its branch is the one at the session's end, not at the turn's: a worktree moved to another branch in the meantime moves every earlier turn with it. And the sweep reads sessions that ended days ago, so it would put the same turns on a different ticket from the hook's, or none. It would also run `git` once for each subagent, inside SessionEnd's time limit (finding 1).
- **The worktree's folder name, from `cwd`.** Not chosen: a folder name is a convention, such as `.claude/worktrees/<branch-slug>`, not the branch. A slug can drop the slashes the branch rule reads.
- **`worktreeBranch` alone, for every turn of the session.** Not chosen: the session's own turns, and subagents without a worktree, have none, and their `gitBranch` is right.
- **The CI job's ticket before the turn's branch.** Not chosen: the branch decides a session's ticket, and choosing it by hand is out of the spec's scope. A turn that records a branch naming a ticket says where its work went. The job's ticket fills only the gap a detached checkout leaves.
- **A missing meta file read as no worktree.** Not chosen: a renamed file or key would send worktree subagents' turns to the session's ticket quietly, which is the guess ADR 0009 turns down. Held, they show on the Recording usage page by Claude Code version.
- **Holding a turn on a detached `"HEAD"`**, as ADR 0009 holds an unreadable turn. Not chosen: no later read or app release finds a branch the transcript never recorded, so holding would keep it until Claude Code deletes it.
- **Leaving a turn with no ticket unrecorded**, as this rule had it before #596. Dropped: it lost the turn's tokens from the developer's own usage, and a session on `main` or in an unconnected repo is still work they paid for. On the ledger, a line with no ticket costs nothing on any ticket.

## Consequences

- User story 12 ("on the branch each subagent ran on") and Further Note 2 of #489 hold only for a subagent whose worktree is made on a branch naming its ticket. `/implement-spec` says only that each ticket's subagent works "in its own worktree on its own branch", not what the branch is called, and a worktree Claude Code names `worktree-agent-…` names no ticket. Such a subagent, and one that switches to its ticket's branch after it starts, is recorded on the session's ticket, under `/implement-spec` the spec's. The spec's rewrite has to narrow user story 12 and Further Note 2 to this, or require ticket worktrees on branches naming their tickets.
- `worktreeBranch` is the branch the worktree was made on. A subagent that switches its worktree to another branch is still recorded on the first one. Nothing on disk says it switched.
- `agent-<id>.meta.json` is undocumented, like the transcript: the research found neither its name nor its keys in Claude Code's docs (its section 4). A release that drops or renames it holds every subagent's turns until an app release reads the new shape. The research didn't count subagent transcripts without a meta file. If older releases wrote none, their turns stay held until Claude Code deletes them.
- A detached checkout outside CI names no ticket, so its turns are recorded with none: counted on the developer's computer, never on a ticket. Here that was 3,179 of 33,957 session turns (finding 8). A run outside any git repository records `"HEAD"` too.
- A turn with no ticket stays on its computer. It reaches no teammate's forecast, and its tokens count in no ticket's measured usage or spent so far. On a runner, the CI step's lines with no ticket go with the runner.
- Turning recording on records past sessions with no ticket too, so its dialog counts them apart from those on the team's tickets.
- A response copied into several files (finding 4) is counted once, under the ticket of the read that records it first. Copies that would name different tickets aren't compared.
- GitHub sets `GITHUB_HEAD_REF` only on `pull_request` and `pull_request_target` events. A job started another way, such as on an issue, needs the `issue` input or a branch that names its ticket.

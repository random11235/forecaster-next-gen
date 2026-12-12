---
status: accepted
---

# A turn finds its ticket from what is on disk, and a worktree subagent's worktree branch comes first

A usage record belongs to the ticket its turn's branch names. The research found that a worktree subagent's transcript doesn't record the worktree's branch: in 188 of 197 such transcripts, `gitBranch` is the branch of the session's main checkout ([#495](https://github.com/random11235/forecaster-next-gen/issues/495), [its findings, finding 2](https://github.com/random11235/forecaster-next-gen/blob/research/claude-code-recording-hook/docs/research/claude-code-recording-hook.md#findings-that-change-the-specs-assumptions)). Under `/implement-spec`, every ticket subagent's turns would then go to the spec. Detached checkouts record `"HEAD"` (finding 8), which names no ticket. We find a turn's ticket only from what stays fixed once the turn is written: the transcript, the subagent's `agent-<id>.meta.json` beside it, and, in CI, the job the step runs in. We chose this because every token is to be counted once, never twice and never lost: the hook and the sweep of transcripts on disk read the same session at different times, and they must put each turn on the same ticket.

## The rule

No code reads transcripts yet. The build implements this rule and writes it into [`cost-usage-records.md`](../design/cost-usage-records.md), with [ADR 0008](0008-transcripts-are-read-strictly-and-held-not-guessed.md)'s.

A turn's ticket is the first of these that names one, by the branch rule the spec already has:

1. **The worktree's branch.** For a turn in a subagent transcript whose `agent-<id>.meta.json` names a `worktreeBranch`, that branch.
2. **The turn's branch.** The turn's `gitBranch`.
3. **The CI job's ticket.** In the CI step only: the step's `issue` input, if it is given, and otherwise `GITHUB_HEAD_REF`, the pull request's head branch.

A turn none of them gives a ticket for isn't recorded, as a session on a branch that names no ticket isn't.

- **When they disagree, the first wins.** A worktree subagent whose `worktreeBranch` names ticket 214 and whose turns record the spec's branch is recorded on 214: its `gitBranch` is the main checkout's, which is why the research found it wrong. A turn whose own branch names a ticket is recorded there even in CI, where the step's ticket stands in only for a turn whose branch names none, such as a detached `"HEAD"`.
- **A worktree branch that names no ticket** falls through to the turn's branch. Claude Code names a worktree it makes for a subagent `worktree-agent-…`. Such a subagent is helping its session, so its turns go to the session's ticket.
- **A meta file is read with its transcript.** A subagent's meta file that is missing, or isn't JSON, gives no worktree branch. Its turns fall through to their own branch, as a subagent's without a worktree do. A `worktreeBranch` that is there but isn't text makes its turns unreadable, and they are held, as ADR 0008 holds a turn with a field of the wrong kind.
- **`GITHUB_HEAD_REF` is read only by the CI step,** never by the hook, which runs on people's machines.

## Considered Options

- **The branch of the turn's `cwd`, read when the hook runs.** Not chosen. The worktree may already be gone when the session ends (the research's note on finding 2), so there is nothing to read. Where it is still there, its branch is the one at the session's end, not at the turn's: a worktree moved to another branch in the meantime moves every earlier turn with it. And the sweep reads sessions that ended days ago, so it would put the same turns on a different ticket from the hook's, or none. It would also run `git` once for each subagent, inside SessionEnd's time limit (finding 1).
- **The worktree's folder name, from `cwd`.** Not chosen: a folder name is a convention, such as `.claude/worktrees/<branch-slug>`, not the branch. A slug can drop the slashes the branch rule reads.
- **`worktreeBranch` alone, for every turn of the session.** Not chosen: the session's own turns, and subagents without a worktree, have none, and their `gitBranch` is right.
- **`GITHUB_HEAD_REF` before the turn's branch, in CI.** Not chosen: the branch decides a session's ticket, and a turn that records a branch naming a ticket says where its work went. The CI job's ticket fills only the gap a detached checkout leaves.
- **Holding a turn on a detached `"HEAD"`**, as ADR 0008 holds an unreadable turn. Not chosen: no later read or app release finds a branch the transcript never recorded, so holding would keep it until Claude Code deletes it.

## Consequences

- User story 12 ("on the branch each subagent ran on") and Further Note 2 of [#489](https://github.com/random11235/forecaster-next-gen/issues/489) hold again with this rule, for a subagent made with its ticket's branch, as `/implement-spec` makes them. The spec's rewrite says how.
- `worktreeBranch` is the branch the worktree was made on. A subagent that switches its worktree to another branch is still recorded on the first one. Nothing on disk says it switched.
- `agent-<id>.meta.json` is undocumented, like the transcript (finding 2, and section 4's note that the file name and meta file are [NF]). A release that renames `worktreeBranch` or drops the file sends worktree subagents' turns back to the session's ticket, quietly, which a meta file that isn't there can't be told apart from. The page can't show this as held turns.
- A detached checkout outside CI names no ticket, so its turns aren't recorded. Here that was 3,179 of 33,957 session turns (finding 8), including runs outside any git repository, which record `"HEAD"` too.
- A response copied into several files (finding 4) is counted once, under the ticket of the read that records it first. Copies that would name different tickets aren't compared.
- The CI step reads `GITHUB_HEAD_REF` only on `pull_request` events, where GitHub sets it. A job started another way, such as on an issue, needs the `issue` input or a branch that names its ticket.

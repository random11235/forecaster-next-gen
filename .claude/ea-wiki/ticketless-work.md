# Ticketless work that stranded

A record, written on 2026-12-23, of delegated work that had no issue, stalled on something only Ralph could unblock, and went unrecorded for two days. Related: [clean-worktrees](clean-worktrees.md), [browser-check-flake](browser-check-flake.md), [index](index.md).

## What happened (2026-12-21)

- On 2026-12-21 Ralph ran `/implement` on two findings from a `/security-review`. The EA delegated the work without raising an issue.
- The subagent committed `b2b196dd` on the local branch `ci/pin-actions-by-sha`. The commit pinned `actions/checkout` and `actions/setup-node` by SHA in `.github/workflows/board.yml` and in the `close` job of `.github/workflows/factory.yml`.
- It could not push: the `gh` token had no `workflow` scope, and the SSH push hung.
- It asked Ralph to run `gh auth refresh -h github.com -s workflow`. Four reminders in that session and two questions from a second session got no recorded answer.
- The wiki had no record of the branch until 2026-12-23.

## The commit, judged (2026-12-23)

- On 2026-12-23 a subagent judged the commit worth landing as written: the lines were still tag-pinned on `main` at `random11235/forecaster-next-gen@506052c9`, the commit applied cleanly, and its SHAs matched the latest releases (checkout v7.0.1 `3d3c42e5`, setup-node v7.2.0 `8fccf151`).
- All actions in the repo were first-party on that date. The case that mattered was `board.yml`, which ran on `pull_request_target` with `PROJECT_PAT`.
- The other jobs in `factory.yml` stayed tag-pinned.
- The worktree `.claude/worktrees/ci-pin-actions-by-sha` was left in place on 2026-12-23, because it held the only copy of the commit (see [clean-worktrees](clean-worktrees.md)).

## The process gap (as of `random11235/forecaster-next-gen@506052c9`)

- The Ticket lifecycle in `docs/agents/issue-tracker.md` assumed a ticket existed, but nothing required one.
- `APP_FILES` in `scripts/changeFiles.ts` did not cover `.github/`, so the change-file check did not apply to a workflow change.
- [PR #620](https://github.com/random11235/forecaster-next-gen/pull/620) had merged with no linked issue.

## Left open on 2026-12-23

- A fact for later: as of 2026-12-23 the `gh` token still lacked the `workflow` scope, so no agent could push a branch touching `.github/workflows/`. (Superseded later on 2026-12-23: Ralph ran the refresh and the token gained the scope; see "The branch pushed" below.)
- On 2026-12-23 the EA asked Ralph to run the refresh, and offered to raise an issue before delegating ticketless work. He had not answered that day. (Superseded in part later on 2026-12-23: he ran the refresh; the offer stayed unanswered.)

## The branch pushed (2026-12-23)

- Later on 2026-12-23 Ralph ran `gh auth refresh -h github.com -s workflow`, and the token gained the `workflow` scope.
- A subagent merged `origin/main` into the branch as `3a6ce79b` and pushed it over HTTPS with a one-off credential helper. `gh`'s git protocol was SSH on that date, and the SSH remote was left unchanged.
- It opened [PR #655](https://github.com/random11235/forecaster-next-gen/pull/655), which was not merged that day. (Superseded on 2026-12-24: it merged; see "The branch merged" below.) No ticket was raised, and the PR body says so. Ralph had not answered the offer to raise issues for ticketless work.
- CI's `browser` job failed once on [#655](https://github.com/random11235/forecaster-next-gen/pull/655): `agent-browser find label Low fill 5 --exact` gave "Element not found" (`scripts/browserCheck.ts`). It passed on a rerun. The branch changed only workflow files. Recorded in case it recurs. (Moved on 2026-12-24: it recurred, and [browser-check-flake](browser-check-flake.md) keeps the record.)
- As of `random11235/forecaster-next-gen@3a6ce79b`, 56 other `uses:` lines stayed tag-pinned, 35 of them in `factory.yml`'s other jobs, all first-party.

## The branch merged (2026-12-24)

- [PR #655](https://github.com/random11235/forecaster-next-gen/pull/655) merged on 2026-12-24 (00:18 UTC), as `random11235/forecaster-next-gen@1d74a198`.
- The EA removed the worktree `.claude/worktrees/ci-pin-actions-by-sha` and the local branch that day.
- Ralph had still not answered the offer to raise issues for ticketless work.

## Lesson for the EA (2026-12-23)

When delegated work strands on something only Ralph can unblock, record it in the wiki the same day.

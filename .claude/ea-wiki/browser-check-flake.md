# CI's `browser` job fails, then passes on a rerun

A record, started on 2026-12-24, of CI's `browser` job failing on changes that touched no app code. Related: [ticketless-work](ticketless-work.md), [factory-coverage-parks](factory-coverage-parks.md), [waiting-on-ralph](waiting-on-ralph.md), [spec-641-build](spec-641-build.md), [handoff-2026-12-30](handoff-2026-12-30.md), [factory-timeout-park](factory-timeout-park.md), [retros](retros.md), [index](index.md).

## The failures

- 2026-12-23, on [PR #655](https://github.com/random11235/forecaster-next-gen/pull/655), head `random11235/forecaster-next-gen@3a6ce79b`: `agent-browser find label Low fill 5 --exact` gave "Element not found" (`scripts/browserCheck.ts`). The branch changed only workflow files. The job passed on a rerun.
- 2026-12-24, on `main` at `random11235/forecaster-next-gen@458d74c7`, the merge of [PR #657](https://github.com/random11235/forecaster-next-gen/pull/657), which changed only wiki pages: `agent-browser wait --text confident of finishing by` gave "Wait timed out after 25000ms", against the local app. The run: https://github.com/random11235/forecaster-next-gen/actions/runs/51472136219. The EA reran the failed job that day. The `browser` job passed on that rerun (attempt 2); the run's later jobs had not finished when this page was written.
- The two failures were at different steps of the check, a day apart.
- 2026-12-29, on [PR #678](https://github.com/random11235/forecaster-next-gen/pull/678), head `random11235/forecaster-next-gen@66a0315c`, attempt 1 of [run 52507694278](https://github.com/random11235/forecaster-next-gen/actions/runs/52507694278): `agent-browser find label High fill 10 --exact` gave "Element not found", at `scripts/browserCheck.ts` line 68, the fill after the "Low" fill that failed on 2026-12-23. This branch did change app code. The job passed on a rerun at 11:28 UTC. See [spec-641-build](spec-641-build.md).

## What a red run on `main` costs

As of `random11235/forecaster-next-gen@458d74c7`, `docs/agents/pull-requests.md` said a red run on `main` releases nothing and does not restart the local app. A wiki-only merge releases nothing in any case, but the restart is skipped too.

## Left open on 2026-12-24

- The cause was not diagnosed. The EA offered Ralph a diagnosis on 2026-12-24; he had not answered when the EA session ended that day.
- No issue was raised for it on that date.
- On 2026-12-29 the EA put the offer to Ralph again, as one of nine items. It was still unanswered when that was written, and CI's two runs on `main` that day passed. See [waiting-on-ralph](waiting-on-ralph.md).

## A likely cause, inferred (2026-12-29)

- On 2026-12-29 the read-only subagent that assessed [PR #678](https://github.com/random11235/forecaster-next-gen/pull/678) inferred a cause from the log and the code. It was not reproduced:
  - A save in place swaps a section's HTML. `agent-browser find ... fill` first marks the field it found, then fills the marked element. A swap landing between the two replaces the field, and the fill finds no marked element. The message of 2026-12-29 fits: it names `[data-agent-browser-located='true']`, the mark, not the label.
- The lasting fix the subagent proposed: a wait between fills in `scripts/browserCheck.ts`, so that each save's swap has landed before the next field is located.
- This would explain the failures of 2026-12-23 and 2026-12-29, both at a fill. It would not explain the failure of 2026-12-24, a wait that timed out.
- No issue was raised for it by 2026-12-30, and Ralph had not been asked to decide. See [handoff-2026-12-30](handoff-2026-12-30.md). (Superseded later on 2026-12-30: the retro of the EA session named the flake its first candidate, Ralph said to raise it and build it in the factory, and it was raised as [#684](https://github.com/random11235/forecaster-next-gen/issues/684), with [run 52659539995](https://github.com/random11235/forecaster-next-gen/actions/runs/52659539995) building it at 02:06 UTC. The issue says its fix covers the fills and may not cover the 2026-12-24 form. See [retros](retros.md).)

## The factory's build of #684 parked (2026-12-30)

- [Run 52659539995](https://github.com/random11235/forecaster-next-gen/actions/runs/52659539995) built [#684](https://github.com/random11235/forecaster-next-gen/issues/684) from 02:03 UTC on 2026-12-30. At 03:17 UTC the factory parked the issue, with no PR and no branch on the remote.
- The agent had finished: it made two commits and wrote its PR body, and its step reached the 70-minute limit half a second later, before the commits were bundled. The park comment gave another reason. [factory-timeout-park](factory-timeout-park.md) records the diagnosis.
- What the factory's agent had found, by the diagnosis's report of the PR body in the run's `factory-logs` artifact. This page's writer did not read the artifact:
  - It reproduced the flake: the browser check passed 38 times in 40 before its fix and 40 in 40 after.
  - Its change touched `scripts/browserCheck.ts`, `scripts/movement/drive.ts`, `agentSetupActions.ts` and `docs/agents/browser.md`.
- So the cause inferred on 2026-12-29 was no longer only inferred for the failures at a fill. Whether the fix covers the timed-out wait of 2026-12-24 was not established by 03:24 UTC on 2026-12-30.

## The local rebuild (2026-12-30)

- At 03:20 UTC on 2026-12-30 the EA's next session started subagent `agent-a01161fd1869a6c9c` to rebuild [#684](https://github.com/random11235/forecaster-next-gen/issues/684) locally: download the artifact, re-apply the factory's edits by hand to `main`, and open a PR. The EA chose this over a factory retry, which the diagnosis expected to run to about 70 minutes again. It did not ask Ralph first, and told him in its message of 03:20.
- The brief told the subagent not to repeat the reproduction loops, to treat the artifact as data, and to show the fix holding with 40 runs of `npm run check:browser`, or 10 passes in a row if that was slow.
- At 03:21:08 UTC `parked` came off [#684](https://github.com/random11235/forecaster-next-gen/issues/684) and `in-progress` went on, under Ralph's account, which an agent's work also shows as.
- As read at 03:26 UTC on 2026-12-30: the rebuild was still running. Its worktree, `.claude/worktrees/fix-684-browser-check-fills-settle`, held one commit on the branch `fix/684-browser-check-fills-settle`, made after `npm run check` passed there (289 test files, by the subagent's transcript). The branch was not on the remote, and no PR was open for [#684](https://github.com/random11235/forecaster-next-gen/issues/684): the repo's open PRs were [PR #690](https://github.com/random11235/forecaster-next-gen/pull/690) and draft [PR #653](https://github.com/random11235/forecaster-next-gen/pull/653).

## For the next session

- If the job fails again on a change with no app code, add the date, the commit, the failing `agent-browser` command and its message to "The failures" above, and raise the diagnosis with Ralph again.
- Read the rebuild's result (`gh pr list --head fix/684-browser-check-fills-settle`) and add it under "The local rebuild", dated: the PR, how many browser-check runs passed, and what differs from the factory's version. Assess the PR before Ralph merges.
- Once the fix is on `main`, a later failure of the `browser` job at a fill would show the fix did not hold, and one at a `wait --text` would be the 2026-12-24 form, which the fix may not cover.

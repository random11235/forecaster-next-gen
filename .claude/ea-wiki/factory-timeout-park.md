# A finished build lost to the agent step's timeout

A record, started on 2026-12-30, of a factory build that finished its ticket and then lost its commits, because the agent step reached its time limit half a second later, and of the park comment that named a different cause. Related: [browser-check-flake](browser-check-flake.md), [factory-review](factory-review.md), [factory-mutation-tickets](factory-mutation-tickets.md), [retros](retros.md), [handoff-2026-12-30](handoff-2026-12-30.md), [handoff-2026-12-31](handoff-2026-12-31.md), [index](index.md).

## Sources

- The final report of the EA's read-only subagent `agent-a64df66428cebcf88`, delivered at 03:20 UTC on 2026-12-30. "Verified" and "inferred" below are that report's own words for its claims.
- [Run 52659539995](https://github.com/random11235/forecaster-next-gen/actions/runs/52659539995), [#684](https://github.com/random11235/forecaster-next-gen/issues/684) and its label history, as read with `gh` at 03:22 UTC on 2026-12-30.
- `.github/workflows/factory.yml` at `random11235/forecaster-next-gen@a9ccadb8`, read on 2026-12-30 for the three lines cited below.
- For the ticket and its fix: the final reports of the EA's subagents `agent-ac869a24288007aef` (03:42 UTC on 2026-12-30) and `agent-a6174737f18ef420a` (06:57 UTC), and [#693](https://github.com/random11235/forecaster-next-gen/issues/693), [PR #696](https://github.com/random11235/forecaster-next-gen/pull/696) and [run 52692918748](https://github.com/random11235/forecaster-next-gen/actions/runs/52692918748), as read with `gh` between 07:49 and 08:27 UTC that day.

## What happened (2026-12-30)

- The factory built [#684](https://github.com/random11235/forecaster-next-gen/issues/684), the `browser` check's fills, in [run 52659539995](https://github.com/random11235/forecaster-next-gen/actions/runs/52659539995). Its `build` job ran from 02:03:50 to 03:14:51 UTC and ended in failure. `check` and `publish` were skipped, and the `park` job ran.
- At 03:17:24 UTC the factory took `in-progress` off the issue and labelled it `parked`. Its comment of 03:17:25 gave the reason as "bundling or uploading the agent's commits failed".
- The subagent's diagnosis, verified from the build job's log:
  - At 03:14:45.527 UTC the log read "The agent made 2 commit(s), merged into agent/684-52659539995".
  - At 03:14:46.034 UTC it read "The action 'Build the ticket in the sandbox' has timed out after 70 minutes".
  - The agent's result event gave a duration of 4,199,164 ms, which is 69 minutes 59 seconds. API time was about 8 minutes. Most of the rest went to loops reproducing the flake and to three `check:browser` runs of about 6 minutes each.
- The subagent ruled out the merges of [PR #683](https://github.com/random11235/forecaster-next-gen/pull/683) and [PR #689](https://github.com/random11235/forecaster-next-gen/pull/689) during the build (neither changed `.github/`), coverage and the push.

## Why the park comment named the wrong cause (2026-12-30)

Inferred by the subagent from the workflow, not shown by a run. The EA read the three lines at `random11235/forecaster-next-gen@a9ccadb8` on 2026-12-30 and found them as the report said:

- The step "Tell a timeout from a kill" (line 622) was skipped in the run, from which the subagent inferred that the build script had already written the result `built`. (Superseded later on 2026-12-30: the builder of [PR #696](https://github.com/random11235/forecaster-next-gen/pull/696) reported it verified from the run's log that `result=built` was written before the timeout.)
- The step "Bundle the ticket's commits" (line 651) ran only if the result was `built`, and its `if` held no `always()`. So a failed agent step skipped it, though the result was `built`.
- The `park` job's chain of reasons (line 993) had no case for a result of `built` with a failed `build` job. It fell through to "bundling or uploading the agent's commits failed". Its timeout case, "the agent ran past its 70-minute timeout", applied only when the result was `started`.
- `AGENT_MINUTES` (line 127) defaulted to 70 and capped the repo variable `FACTORY_AGENT_MINUTES` at 75.

## What survived (2026-12-30)

- No commits: the run held no `ticket` artifact, no branch `agent/684-52659539995` was on the remote, and no retry run started.
- The run's `factory-logs` artifact, 687 KB and due to expire on 2027-01-13, held the agent's transcript with every edit and the finished PR body. By the subagent's report, that body gave the browser check 38 passes in 40 before the fix and 40 in 40 after, with `check:ci` and `coverage:folders` passing.
- The usage record the run posted on [#684](https://github.com/random11235/forecaster-next-gen/issues/684) at 03:17:18 UTC gave 48,417 output tokens.

## The three options, and the EA's choice (2026-12-30)

- The subagent named three ways on: rebuild locally from the artifact's transcript, which it recommended; take `parked` off and let the factory retry; or narrow the ticket (say the reproduction is done, cap the loops) and retry. It expected a plain retry to run to about 70 minutes again.
- At 03:20 UTC the EA started the local rebuild without asking Ralph first, and told him so in its next message. [browser-check-flake](browser-check-flake.md) records the rebuild.
- In the same message the EA asked Ralph whether to raise a factory ticket for two changes: the commits are bundled when the result is `built` even if the step timed out, and the park comment names the real cause. Ralph had not answered at 03:23 UTC on 2026-12-30, and no issue had been raised. (Superseded later on 2026-12-30: after 03:39 UTC Ralph said to raise it, and it was raised as [#693](https://github.com/random11235/forecaster-next-gen/issues/693). See the next two sections.)

## The ticket: #693 (2026-12-30)

- After he merged [PR #690](https://github.com/random11235/forecaster-next-gen/pull/690) and [PR #691](https://github.com/random11235/forecaster-next-gen/pull/691) at 03:39 UTC on 2026-12-30, Ralph said to raise the factory ticket. Subagent `agent-ac869a24288007aef` raised [#693](https://github.com/random11235/forecaster-next-gen/issues/693) at 03:42:13 UTC, labelled `bug` and `ready-for-human`, because it changes `.github/`, which the factory does not push.
- The issue added a finding to the diagnosis: `check` and `publish` are skipped when `build` fails, so `always()` on the bundle step alone would open no PR.
- When it was raised, the issue marked as inferred that `result=built` had been written before the timeout.
- Ralph then said to build [#693](https://github.com/random11235/forecaster-next-gen/issues/693) locally, after [#684](https://github.com/random11235/forecaster-next-gen/issues/684). The issue took `in-progress` at 05:00:14 UTC.

## The fix: PR #696 (2026-12-30)

- Subagent `agent-a6174737f18ef420a` opened [PR #696](https://github.com/random11235/forecaster-next-gen/pull/696) at 06:08 UTC on 2026-12-30 from the branch `fix/693-built-then-timed-out`, and gave its final report at 06:57. The report is the source for how the fix works; the PR's body holds the detail.
- How it works at the PR's head, `random11235/forecaster-next-gen@29d009aa`, by the report:
  - The agent step gets `continue-on-error`.
  - A new tested step (`factory/factoryHandover.ts`, with `handover()` in `factory/factoryOutcome.ts`) routes on the recorded result. A result of `built` is bundled, checked and published as usual. A result of `started` with commits already merged is kept in the `ticket` artifact, and the park names the timeout and where the commits are.
  - A last step fails the job unless it is publishing, so `check` and `publish` keep their conditions. The park says "bundling or uploading failed" only when those steps failed.
- What the report gave as proven:
  - That `result=built` came before the timeout in [run 52659539995](https://github.com/random11235/forecaster-next-gen/actions/runs/52659539995), verified from its log.
  - Its tests, 352 passing, and `npm run check`.
  - [Run 52692918748](https://github.com/random11235/forecaster-next-gen/actions/runs/52692918748), "Factory timeout proof", a temporary workflow on the branch, since removed: on GitHub's runners a timed-out step keeps its outputs and later steps run. It succeeded, having started at 06:13 UTC; its first run had failed for a missing `npm ci`.
- What waited for `main`, by the report: no run of `factory.yml` itself had exercised the change, so the rule of `docs/agents/review.md` for a workflow that pull requests don't trigger was not met to the letter. The PR says so. The next factory build would prove the ordinary path, and the next park the failing one.
- Friction the subagent reported:
  - Auto mode blocked its dispatch of `factory.yml` from the branch.
  - Its first `npm run worktree` failed, and the retry took 15 minutes. The report did not say how the first failed.
- Timing, by the report: the merge changes `.github/workflows/`, so it parks any factory build in flight.
- As read with `gh` at 07:49 UTC on 2026-12-30: [PR #696](https://github.com/random11235/forecaster-next-gen/pull/696) was open, not a draft, mergeable, with every CI job green on `random11235/forecaster-next-gen@29d009aa`. At 08:11 UTC [#693](https://github.com/random11235/forecaster-next-gen/issues/693) was open with `bug`, `ready-for-human` and `in-progress`.
- The EA advised Ralph to have [PR #696](https://github.com/random11235/forecaster-next-gen/pull/696) reviewed before merging it. He had not decided on the review or the merge when this was written, at 09:30 UTC on 2026-12-30.

## How it differs from the timeout of 2026-12-24

- [factory-review](factory-review.md) counted one park for the 70-minute timeout in the factory's first month: the retry of [#474](https://github.com/random11235/forecaster-next-gen/issues/474), which [factory-mutation-tickets](factory-mutation-tickets.md) records. That agent had not finished, and its park comment named the timeout.
- The park of 2026-12-30 was the first the wiki records in which the agent had finished and committed, and in which the comment named another cause. The review of 2026-12-24 had found that all 38 parks of the month could be classified from their comments alone; this one could not.

## For the next session

- When Ralph answers on the factory ticket, add the date and the issue under "The three options, and the EA's choice". (Superseded on 2026-12-30: [#693](https://github.com/random11235/forecaster-next-gen/issues/693), recorded above.)
- If another park gives the reason "bundling or uploading the agent's commits failed", read the build job's log for the agent's last line and the timeout error before believing the comment, and add the run here, dated.
- The `factory-logs` artifact of [run 52659539995](https://github.com/random11235/forecaster-next-gen/actions/runs/52659539995) expires on 2027-01-13. It was the only copy of the factory's work on [#684](https://github.com/random11235/forecaster-next-gen/issues/684) until the rebuild's branch was pushed. (Superseded on 2026-12-30: the rebuild's branch went up with [PR #695](https://github.com/random11235/forecaster-next-gen/pull/695) at 04:58 UTC.)
- When Ralph decides on [PR #696](https://github.com/random11235/forecaster-next-gen/pull/696), add the date, the review if one ran, and the merge commit. Merge it with no factory build in flight.
- After it merges, read the next factory build for the ordinary path and the next park for its reason, and add each run here, dated.

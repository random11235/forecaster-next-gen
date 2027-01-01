# CI's `browser` job fails, then passes on a rerun

A record, started on 2026-12-24, of CI's `browser` job failing on changes that touched no app code. Related: [ticketless-work](ticketless-work.md), [factory-coverage-parks](factory-coverage-parks.md), [waiting-on-ralph](waiting-on-ralph.md), [spec-641-build](spec-641-build.md), [handoff-2026-12-30](handoff-2026-12-30.md), [factory-timeout-park](factory-timeout-park.md), [retros](retros.md), [handoff-2026-12-31](handoff-2026-12-31.md), [goal-639-forecast-layout](goal-639-forecast-layout.md), [index](index.md).

## The failures

- 2026-12-23, on [PR #655](https://github.com/random11235/forecaster-next-gen/pull/655), head `random11235/forecaster-next-gen@3a6ce79b`: `agent-browser find label Low fill 5 --exact` gave "Element not found" (`scripts/browserCheck.ts`). The branch changed only workflow files. The job passed on a rerun.
- 2026-12-24, on `main` at `random11235/forecaster-next-gen@458d74c7`, the merge of [PR #657](https://github.com/random11235/forecaster-next-gen/pull/657), which changed only wiki pages: `agent-browser wait --text confident of finishing by` gave "Wait timed out after 25000ms", against the local app. The run: https://github.com/random11235/forecaster-next-gen/actions/runs/51472136219. The EA reran the failed job that day. The `browser` job passed on that rerun (attempt 2); the run's later jobs had not finished when this page was written.
- The two failures were at different steps of the check, a day apart.
- 2026-12-29, on [PR #678](https://github.com/random11235/forecaster-next-gen/pull/678), head `random11235/forecaster-next-gen@66a0315c`, attempt 1 of [run 52507694278](https://github.com/random11235/forecaster-next-gen/actions/runs/52507694278): `agent-browser find label High fill 10 --exact` gave "Element not found", at `scripts/browserCheck.ts` line 68, the fill after the "Low" fill that failed on 2026-12-23. This branch did change app code. The job passed on a rerun at 11:28 UTC. See [spec-641-build](spec-641-build.md).
- 2026-12-30, on `main` at `random11235/forecaster-next-gen@3b708cac`, the merge of [PR #694](https://github.com/random11235/forecaster-next-gen/pull/694), which changed only `docs/agents/ea.md`: attempt 1 of [run 52677746896](https://github.com/random11235/forecaster-next-gen/actions/runs/52677746896) failed in `browser` between 04:17:48 and 04:19:00 UTC. By the EA's account, the check was waiting on the local app for the text "confident of finishing by" and timed out after 25000 ms: the form of 2026-12-24, not a fill. The EA reran the failed job, and `browser` passed on attempt 2 between 05:00:33 and 05:06:59 UTC. See "Three symptoms in one day" below.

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
- As read at 03:26 UTC on 2026-12-30: the rebuild was still running. Its worktree, `.claude/worktrees/fix-684-browser-check-fills-settle`, held one commit on the branch `fix/684-browser-check-fills-settle`, made after `npm run check` passed there (289 test files, by the subagent's transcript). The branch was not on the remote, and no PR was open for [#684](https://github.com/random11235/forecaster-next-gen/issues/684): the repo's open PRs were [PR #690](https://github.com/random11235/forecaster-next-gen/pull/690) and draft [PR #653](https://github.com/random11235/forecaster-next-gen/pull/653). (Superseded later on 2026-12-30: the rebuild opened [PR #695](https://github.com/random11235/forecaster-next-gen/pull/695) at 04:58 UTC. See the next section.)

## The rebuild's result: PR #695 (2026-12-30)

- The subagent opened [PR #695](https://github.com/random11235/forecaster-next-gen/pull/695) at 04:58 UTC on 2026-12-30 from the branch `fix/684-browser-check-fills-settle`, and reported at 04:59. Its final report is the source for this section, save the states read with `gh`.
- At its head, `random11235/forecaster-next-gen@0212bf0e`, the PR changed `scripts/browserCheck.ts`, `scripts/movement/drive.ts`, `scripts/movement/agentSetupActions.ts` and `docs/agents/browser.md`, with no change file, as [#684](https://github.com/random11235/forecaster-next-gen/issues/684) says.
- Against the factory's version, by the report: no difference in the diff. The factory's two commits were one commit, and `agentSetupActions.ts` needed adapting, because [#681](https://github.com/random11235/forecaster-next-gen/issues/681)'s fix had changed its header comment since.
- **What the runs showed:**
  - The fills that [#684](https://github.com/random11235/forecaster-next-gen/issues/684) changes passed in 10 of 10 runs, on the local app and on the web build.
  - The whole of `npm run check:browser` passed in 8 of 10, so the 10 passes in a row the brief asked for were not shown.
  - Runs 6 and 10 failed later, in the movement check on the web build, with "The page was still moving after 20000 ms". The failing actions were "uses the values chosen at Check, closing setup" and "connects to the tracker". By the report, both run before the Agent setups actions in a fresh walk, so the PR's `fillAt` had not yet run.
  - The subagent did not diagnose the movement failures and ran no baseline on `main`. It took them for a separate flake, and the PR's body says so.
- `npm run check` passed on the branch, 3,818 tests, and again in the pre-push hook.
- Friction the subagent reported: a run took about 7 minutes, and run 7 took 16.
- The report said `check` and `browser` were still pending in CI. As read with `gh` at 07:49 UTC on 2026-12-30: [PR #695](https://github.com/random11235/forecaster-next-gen/pull/695) was open, not a draft, mergeable, with every CI job green on `random11235/forecaster-next-gen@0212bf0e`. At 08:11 UTC [#684](https://github.com/random11235/forecaster-next-gen/issues/684) was open with `bug` and `in-progress`.
- No assessment of [PR #695](https://github.com/random11235/forecaster-next-gen/pull/695) for the EA was on record when this was written, and Ralph had not decided on merging it. (Superseded on 2026-12-31: it merged at 00:35:30 UTC that day and was released in v6.5.1, as read with `gh`. This page's later writer found no assessment on record.)

## Three symptoms in one day (2026-12-30)

By the EA's account, 2026-12-30 gave three distinct failures of the browser check:

| Symptom | Where seen on 2026-12-30 | Cause | Covered by [PR #695](https://github.com/random11235/forecaster-next-gen/pull/695) |
| --- | --- | --- | --- |
| A fill finds no element | The factory's build of [#684](https://github.com/random11235/forecaster-next-gen/issues/684): 38 passes in 40 before its fix | A save's swap between locate and fill, reproduced by the factory | Yes: 10 of 10 after |
| "The page was still moving after 20000 ms", in the movement check on the web build | Runs 6 and 10 of the rebuild's ten local runs | Not diagnosed | No, by the rebuild's report |
| `wait --text "confident of finishing by"` timed out after 25000 ms, on the local app | CI on `main`, attempt 1 of [run 52677746896](https://github.com/random11235/forecaster-next-gen/actions/runs/52677746896) | Not diagnosed | Not established |

- The third was the form of 2026-12-24, six days on, and again on a merge that changed no app code.
- Ralph had not decided whether to have the second and third diagnosed when this was written, at 09:30 UTC on 2026-12-30. No issue had been raised for either.

## What the red run on `main` cost (2026-12-30)

- [Run 52677746896](https://github.com/random11235/forecaster-next-gen/actions/runs/52677746896) stayed red from 04:19 UTC until the rerun passed at 05:06. Its `release` job then ran and succeeded at 05:07; the merge was docs only, and the latest release stayed v6.5.0 at 08:27 UTC.
- The workflow "Restart local app" then ran as [run 52684201270](https://github.com/random11235/forecaster-next-gen/actions/runs/52684201270) and started at 05:07:33 UTC and failed, in its `restart` job, as read with `gh` at 08:27 UTC. An earlier run of it, [run 52678243640](https://github.com/random11235/forecaster-next-gen/actions/runs/52678243640) at 04:21, was skipped, as the red attempt would have it. Nobody had read the failed run's log when this was written, so whether the local app restarted on `random11235/forecaster-next-gen@3b708cac` was not known.

## A third undiagnosed symptom, seen locally (2026-12-31)

- On 2026-12-31 a subagent fixing review findings on `spec/701`, for [PR #707](https://github.com/random11235/forecaster-next-gen/pull/707), ran `npm run check:browser` locally before its push of `random11235/forecaster-next-gen@fb925658`. It failed twice and passed on the third run. The subagent's final report is the source; this page's writer read the report and no log.
  - The first failure, in the Agent setups movement walk: "Element not found: #usage input[name=output-low]". The report called it "not a known flake".
  - The second, in the same walk: "still moving after 20000 ms", the second row of the table above.
- CI's `browser` job passed on that head, in [run 52951069251](https://github.com/random11235/forecaster-next-gen/actions/runs/52951069251), and on the next, `7e741faa`, in [run 52952721233](https://github.com/random11235/forecaster-next-gen/actions/runs/52952721233), where the check was not rerun locally.
- `spec/701` was cut from `main` after [PR #695](https://github.com/random11235/forecaster-next-gen/pull/695) merged, so the fills' fix was on the branch. The new message names a selector, not the mark of the fills that fix covers. Whether it shares their cause was not established.
- With it, three symptoms stood undiagnosed on 2026-12-31: "still moving", the timed-out wait, and this one. No issue was raised for any, and Ralph had not been asked about this one when this was written.

## For the next session

- If "Element not found: #usage input[name=output-low]" comes again, locally or in CI, add the date, the commit and the walk to the section above, and put its diagnosis to Ralph with the other two.
- If the job fails again on a change with no app code, add the date, the commit, the failing `agent-browser` command and its message to "The failures" above, and raise the diagnosis with Ralph again.
- Read the rebuild's result (`gh pr list --head fix/684-browser-check-fills-settle`) and add it under "The local rebuild", dated: the PR, how many browser-check runs passed, and what differs from the factory's version. Assess the PR before Ralph merges. (Superseded on 2026-12-30: recorded under "The rebuild's result: PR #695". The assessment was still owed.)
- Once the fix is on `main`, a later failure of the `browser` job at a fill would show the fix did not hold, and one at a `wait --text` would be the 2026-12-24 form, which the fix may not cover.
- Assess [PR #695](https://github.com/random11235/forecaster-next-gen/pull/695) before Ralph merges it, or tell him it merged unassessed.
- When Ralph decides on diagnosing the movement check's "still moving" and the timed-out wait, add the date and the issue to the table's rows.
- Read the log of [run 52684201270](https://github.com/random11235/forecaster-next-gen/actions/runs/52684201270) for why the restart failed, and check which commit the local app runs.

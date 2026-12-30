# The scheduled static-mutants run never passed

A record, started on 2026-12-29, of the scheduled workflow "Mutation testing, static mutants" failing on its first run, the diagnosis, the fix and what the fix's proof run showed. Related: [factory-mutation-tickets](factory-mutation-tickets.md), [retros](retros.md), [waiting-on-ralph](waiting-on-ralph.md), [watching-long-runs](watching-long-runs.md), [handoff-2026-12-30](handoff-2026-12-30.md), [index](index.md).

## Sources

- [Run 52100554363](https://github.com/random11235/forecaster-next-gen/actions/runs/52100554363), the failed scheduled run, and [run 52447732397](https://github.com/random11235/forecaster-next-gen/actions/runs/52447732397), the fix's proof run, as read with `gh` on 2026-12-29.
- [#673](https://github.com/random11235/forecaster-next-gen/issues/673) and the body of [PR #674](https://github.com/random11235/forecaster-next-gen/pull/674), which hold the logs and the local measurements. This page gives their findings in brief and does not copy them.
- The EA's session `5d0b3d65-220a-4de3-a913-3f788c0bf530` of 2026-12-29.
- From 2026-12-30: [#679](https://github.com/random11235/forecaster-next-gen/issues/679) and the body of [PR #680](https://github.com/random11235/forecaster-next-gen/pull/680), the job logs of [run 52447732397](https://github.com/random11235/forecaster-next-gen/actions/runs/52447732397), and [run 52650371830](https://github.com/random11235/forecaster-next-gen/actions/runs/52650371830), as read with `gh` on 2026-12-30 between 01:39 and 01:46 UTC.

## The red run (2026-12-27)

- The workflow `.github/workflows/mutation-static.yml` came from [PR #640](https://github.com/random11235/forecaster-next-gen/pull/640) for [#625](https://github.com/random11235/forecaster-next-gen/issues/625), merged on 2026-12-23 (its commit: `random11235/forecaster-next-gen@a17fa685`).
- Its first scheduled run, [run 52100554363](https://github.com/random11235/forecaster-next-gen/actions/runs/52100554363), ran on `main` at `random11235/forecaster-next-gen@dcac4d5a` on 2026-12-27 at 11:18 UTC and failed. On 2026-12-29 it was the workflow's only run on `main`, so the workflow had never passed.
- The EA found it red on 2026-12-29, when the session opened after four days away.

## The diagnosis (2026-12-29)

- On 2026-12-29 a read-only subagent diagnosed the run from its logs, without reproducing it:
  - All four parts died in Stryker's initial test run, before any mutant ran. A forecast test timed out at Vitest's 5-second default in each.
  - The four `part` jobs showed green by design. The red job was `mutation-static`, which found no reports to merge.
- Ralph said yes that day to raising a bug and building the fix locally.
- A subagent raised [#673](https://github.com/random11235/forecaster-next-gen/issues/673) at 03:27 UTC, labelled `bug` and `ready-for-human`.

## The fix: PR #674 (2026-12-29)

- The same subagent opened [PR #674](https://github.com/random11235/forecaster-next-gen/pull/674) at 04:19 UTC, with one commit, `random11235/forecaster-next-gen@d07d90f1`.
- The diagnosis was only the first of four limits. The PR's body records that the other three showed one behind another, in local runs of the initial test run alone, once the first was lifted:

| # | Limit that failed with all of `src/` instrumented | What `d07d90f1` did |
| --- | --- | --- |
| 1 | Vitest's 5 seconds a test | 10 minutes a test, under Stryker only |
| 2 | `benchmark.test.ts`'s 100 ms budget | Left the test out of Stryker's runs |
| 3 | `calibration.test.ts`'s own 30 seconds | Kept in `npm test`; Stryker's limit under Stryker |
| 4 | Stryker's 5 minutes for the initial test run | 120 minutes |

- At `d07d90f1` the fix sat in a new `vitest.stryker.config.ts`, which only Stryker read, in `stryker.config.mjs` and in `test/engine/calibration.test.ts`. `npm test` and `npm run check` read `vitest.config.ts`, unchanged, and kept Vitest's 5 seconds.
- **The side effect.** A pull request's mutation run (`npm run test:mutation`) read the new config too. As the PR's body put it, that run lost the benchmark test, which kills by timing alone, and gained the longer limits. A test that hangs under Stryker takes 10 minutes to fail there, not 5 seconds.
- Not shown locally, by the PR's own account: the whole initial test run passing. The proof was left to the dispatched run below.

## Merged before its proof (2026-12-29)

- On 2026-12-29 Ralph merged the wiki's [PR #667](https://github.com/random11235/forecaster-next-gen/pull/667) at 04:56 UTC, as `random11235/forecaster-next-gen@46a74540`, and [PR #674](https://github.com/random11235/forecaster-next-gen/pull/674) at 04:57 UTC, as `random11235/forecaster-next-gen@f5a9503e`. [#673](https://github.com/random11235/forecaster-next-gen/issues/673) closed with it.
- CI on `main` was green on both merges that day: [run 52452583033](https://github.com/random11235/forecaster-next-gen/actions/runs/52452583033) and [run 52452619663](https://github.com/random11235/forecaster-next-gen/actions/runs/52452619663). Neither released anything, as neither PR added a change file. The latest release stayed v6.3.0 of 2026-12-24.
- The proof run, [run 52447732397](https://github.com/random11235/forecaster-next-gen/actions/runs/52447732397), was dispatched on the fix's branch at 04:19 UTC. At 05:04 UTC on 2026-12-29, when this was written, it was in progress, with all four parts running after 45 minutes. In the red run every part had died within 80 seconds, by [#673](https://github.com/random11235/forecaster-next-gen/issues/673)'s account. Whether any part got past the initial test run was not read from the logs that day. (Superseded later on 2026-12-29: the run ended red at 09:20 UTC. See "The proof run ran out of time (2026-12-29)" below.)
- So when this was written the fix was on `main` with [#673](https://github.com/random11235/forecaster-next-gen/issues/673)'s first acceptance criterion unproven. (Superseded later on 2026-12-29: the proof showed every part passing the initial test run, which was what [PR #674](https://github.com/random11235/forecaster-next-gen/pull/674) fixed.)

## Lesson for the EA (2026-12-29)

- The subagent opened [PR #674](https://github.com/random11235/forecaster-next-gen/pull/674) at 04:19 UTC and reported to the EA about 40 minutes later, having watched the proof run in between. By the EA's account, Ralph merged the PR before the EA had told him it existed.
- What the EA adopted that day: a brief asks for a report when the PR opens, and for the proof as a second report.

## The proof run ran out of time (2026-12-29)

- [Run 52447732397](https://github.com/random11235/forecaster-next-gen/actions/runs/52447732397) ended red on 2026-12-29 at 09:20 UTC.
- Every part passed Stryker's initial test run, in 10 minutes 49 seconds to 18 minutes 18 seconds. So the four limits of [PR #674](https://github.com/random11235/forecaster-next-gen/pull/674) were lifted.
- Every part then hit its step's 300-minute limit. Their last progress lines, read from the job logs on 2026-12-30:

| Part | Static mutants tested | Of | Survived | Timed out |
| --- | ---: | ---: | ---: | ---: |
| 1 | 371 | 652 | 123 | 3 |
| 2 | 309 | 686 | 102 | 0 |
| 3 | 442 | 714 | 132 | 4 |
| 4 | 411 | 691 | 124 | 2 |
| All | 1,533 | 2,743 | 481 | 9 |

- The four `part` jobs showed green, as before. `mutation-static` failed, and no report was written: Stryker wrote `mutation.json` only when it finished.
- 481 of the 1,533 tested survived, 31%. Nobody had looked at which by 2026-12-30, and with no report the logs held only the counts.
- A read-only subagent estimated 8 to 10.7 hours a part at four parts, over GitHub's 6-hour limit on a job, and recommended twelve parts.

## Twelve parts: #679 and PR #680 (2026-12-30)

- On 2026-12-30 at 00:55 UTC Ralph said "yes to both, fix finding 1 and raise the mutants bug".
- A subagent raised [#679](https://github.com/random11235/forecaster-next-gen/issues/679) at 00:56 UTC, labelled `bug` and `ready-for-human`, and opened [PR #680](https://github.com/random11235/forecaster-next-gen/pull/680) at 01:00 UTC, with one commit, `random11235/forecaster-next-gen@887bdcdc`.
- At `887bdcdc`, `.github/workflows/mutation-static.yml` shared the mutants across twelve parts, with the step's limit 330 minutes and the job's 345. A pull request's mutation run kept its four parts.
- The subagent dispatched the proof, [run 52650371830](https://github.com/random11235/forecaster-next-gen/actions/runs/52650371830), on the fix's branch at 00:57 UTC. [PR #680](https://github.com/random11235/forecaster-next-gen/pull/680)'s body gives the arithmetic (about 229 static mutants a part, 3.5 to 4 hours) and what only the run could show.
- The body also names a follow-up, not built: a part that runs out of time leaves a partial result, through Stryker's incremental file or a table of each part's last progress line.

## Merged before its proof, a second time (2026-12-30)

- At 01:00 UTC on 2026-12-30 the EA advised Ralph to hold the merge until the proof ended, since the first fix's proof had failed after its merge.
- Ralph merged [PR #680](https://github.com/random11235/forecaster-next-gen/pull/680) at 01:30 UTC, as `random11235/forecaster-next-gen@77070faa`, with the proof running. [#679](https://github.com/random11235/forecaster-next-gen/issues/679) closed with it. CI on `main` passed on it in [run 52654997254](https://github.com/random11235/forecaster-next-gen/actions/runs/52654997254).
- At 01:46 UTC on 2026-12-30, when this was written, [run 52650371830](https://github.com/random11235/forecaster-next-gen/actions/runs/52650371830) was in progress with all twelve parts running, 48 minutes in. A part's 330 minutes would end at about 06:28 UTC that day.
- So when this was written the fix was on `main` with [#679](https://github.com/random11235/forecaster-next-gen/issues/679)'s third acceptance criterion unproven.
- The options the EA had named if a part timed out: sixteen parts, or Stryker's incremental file.
- On 2026-12-30 the workflow's schedule at `77070faa` was Sundays at 04:23 UTC, so the next scheduled run on `main` was due on 2027-01-03. The run of 2026-12-27 had started at 11:18 UTC.

## The proof still running, and what it cost the queue (2026-12-30)

- At 03:24 UTC on 2026-12-30 [run 52650371830](https://github.com/random11235/forecaster-next-gen/actions/runs/52650371830) was in progress, with all twelve parts running and none ended, 2 hours 26 minutes after they started. The EA's next session had set a watch on it at 03:18 UTC.
- By the EA's account to Ralph at 02:41 UTC that day, the twelve parts held runners while the factory's PRs and `main` wanted them: CI on [PR #682](https://github.com/random11235/forecaster-next-gen/pull/682) sat queued from 02:24 UTC, with `check` and `browser` still waiting at 02:52. The EA had named this cost as a risk of twelve parts. It bears on the choice of sixteen parts, should a part time out. Nobody measured the queue.
- The retro of the first fix ran that day and gave two candidates for this workflow, a dry-run-only input and a wider review rule. Ralph had decided on neither at 03:24 UTC. See "Retro 1" in [retros](retros.md).

## The brief's lesson held (2026-12-30)

- Both subagents briefed on 2026-12-30 to report as soon as the PR was open did so. See [watching-long-runs](watching-long-runs.md).

## For the next session

- Read [run 52447732397](https://github.com/random11235/forecaster-next-gen/actions/runs/52447732397)'s result and add it under "Merged before its proof", dated. If a part failed in the initial test run, raise it with Ralph: [#673](https://github.com/random11235/forecaster-next-gen/issues/673) is closed. (Superseded on 2026-12-30: done, under "The proof run ran out of time (2026-12-29)".)
- The next scheduled run on `main` is the first to hold the fix. Add its run, date and result here. (Superseded on 2026-12-30: the first to hold the twelve parts, due on 2027-01-03.)
- Read [run 52650371830](https://github.com/random11235/forecaster-next-gen/actions/runs/52650371830)'s result and add it under "Merged before its proof, a second time", dated, with each part's time. If a part timed out, put the two options to Ralph: [#679](https://github.com/random11235/forecaster-next-gen/issues/679) is closed.
- If the merged report exists, the survivors can be read from it. Put to Ralph whether anyone looks at them.

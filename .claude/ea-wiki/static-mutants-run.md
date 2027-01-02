# The scheduled static-mutants run never passed

A record, started on 2026-12-29, of the scheduled workflow "Mutation testing, static mutants" failing on its first run, the diagnosis, the fix and what the fix's proof run showed. Related: [factory-mutation-tickets](factory-mutation-tickets.md), [retros](retros.md), [waiting-on-ralph](waiting-on-ralph.md), [watching-long-runs](watching-long-runs.md), [handoff-2026-12-30](handoff-2026-12-30.md), [handoff-2026-12-31](handoff-2026-12-31.md), [index](index.md).

## Sources

- [Run 52100554363](https://github.com/random11235/forecaster-next-gen/actions/runs/52100554363), the failed scheduled run, and [run 52447732397](https://github.com/random11235/forecaster-next-gen/actions/runs/52447732397), the fix's proof run, as read with `gh` on 2026-12-29.
- [#673](https://github.com/random11235/forecaster-next-gen/issues/673) and the body of [PR #674](https://github.com/random11235/forecaster-next-gen/pull/674), which hold the logs and the local measurements. This page gives their findings in brief and does not copy them.
- The EA's session `5d0b3d65-220a-4de3-a913-3f788c0bf530` of 2026-12-29.
- From 2026-12-30: [#679](https://github.com/random11235/forecaster-next-gen/issues/679) and the body of [PR #680](https://github.com/random11235/forecaster-next-gen/pull/680), the job logs of [run 52447732397](https://github.com/random11235/forecaster-next-gen/actions/runs/52447732397), and [run 52650371830](https://github.com/random11235/forecaster-next-gen/actions/runs/52650371830), as read with `gh` on 2026-12-30 between 01:39 and 01:46 UTC.
- For the proof's result: the final report of the EA's read-only subagent `agent-a9ebaf829f86c1acc`, delivered at 07:47 UTC on 2026-12-30. "Verified", "inferred" and "estimate" below are that report's own words. The run's state was read with `gh` at 08:27 UTC that day.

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
- At 01:46 UTC on 2026-12-30, when this was written, [run 52650371830](https://github.com/random11235/forecaster-next-gen/actions/runs/52650371830) was in progress with all twelve parts running, 48 minutes in. A part's 330 minutes would end at about 06:28 UTC that day. (Superseded later on 2026-12-30: the run ended in failure at 06:29 UTC, with part 8 cut off at 330 minutes. See "The second proof failed: twelve parts were not enough (2026-12-30)" below.)
- So when this was written the fix was on `main` with [#679](https://github.com/random11235/forecaster-next-gen/issues/679)'s third acceptance criterion unproven.
- The options the EA had named if a part timed out: sixteen parts, or Stryker's incremental file. (A part did time out. The subagent that read the result recommended sixteen parts; Ralph had not decided when that was written. See below.)
- On 2026-12-30 the workflow's schedule at `77070faa` was Sundays at 04:23 UTC, so the next scheduled run on `main` was due on 2027-01-03. The run of 2026-12-27 had started at 11:18 UTC.

## The proof still running, and what it cost the queue (2026-12-30)

- At 03:24 UTC on 2026-12-30 [run 52650371830](https://github.com/random11235/forecaster-next-gen/actions/runs/52650371830) was in progress, with all twelve parts running and none ended, 2 hours 26 minutes after they started. The EA's next session had set a watch on it at 03:18 UTC.
- By the EA's account to Ralph at 02:41 UTC that day, the twelve parts held runners while the factory's PRs and `main` wanted them: CI on [PR #682](https://github.com/random11235/forecaster-next-gen/pull/682) sat queued from 02:24 UTC, with `check` and `browser` still waiting at 02:52. The EA had named this cost as a risk of twelve parts. It bears on the choice of sixteen parts, should a part time out. Nobody measured the queue.
- The retro of the first fix ran that day and gave two candidates for this workflow, a dry-run-only input and a wider review rule. Ralph had decided on neither at 03:24 UTC. See "Retro 1" in [retros](retros.md).

## The second proof failed: twelve parts were not enough (2026-12-30)

- [Run 52650371830](https://github.com/random11235/forecaster-next-gen/actions/runs/52650371830) ended in failure on 2026-12-30 at 06:29 UTC, as read with `gh` at 08:27 UTC that day. It had run on the branch of [PR #680](https://github.com/random11235/forecaster-next-gen/pull/680) at `random11235/forecaster-next-gen@887bdcdc`, 5 hours 31 minutes from its start.
- Why, by the subagent's report:
  - Verified: part 8 reached its step's 330 minutes. Its `part.json` gave the outcome `timed-out`, and its last progress line read 221 of 227 tested, 47 survived, 2 timed out, with about 8 minutes remaining. It left no `mutation.json`.
  - Verified: the `mutation-static` job failed at 06:29:14 UTC in its step "Mutation summary", and uploaded no report. Its log held only the exit code; the reason went to the step summary.
  - Inferred from `scripts/mergeMutationReports.ts`, lines 37 and 93, at a commit the report did not name: the merge refuses to give a score when a part ran out of time, and exits 1.
- Each part, by the report. The eleven finished parts' figures came from their `mutation.json`; part 8's from its last progress line:

| Part | Tested | Killed | Survived | Timed out | Minutes |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 208 | 152 | 48 | 5 | 309 |
| 2 | 218 | 171 | 45 | 0 | 185 |
| 3 | 223 | 164 | 55 | 1 | 265 |
| 4 | 226 | 169 | 54 | 2 | 294 |
| 5 | 224 | 174 | 46 | 3 | 243 |
| 6 | 226 | 174 | 44 | 5 | 246 |
| 7 | 243 | 186 | 56 | 0 | 204 |
| 8 | 221 of 227 | not logged | 47 | 2 | 330, cut off |
| 9 | 225 | 164 | 58 | 0 | 317 |
| 10 | 225 | 173 | 48 | 2 | 225 |
| 11 | 228 | 175 | 49 | 1 | 165 |
| 12 | 229 | 178 | 45 | 3 | 241 |
| Eleven finished | 2,475 | 1,880 | 548 | 22 | |
| All twelve | 2,696 of 2,702 | | 595 | | |

- So 2,696 of the 2,702 static mutants were tested and 595 survived, 22%. Six were not tested. The run took about 50 runner-hours, by the report.
- The run of 2026-12-29 had counted 2,743 static mutants across its four parts, 41 more than this run's 2,702. The report did not explain the difference, and nobody had looked into it when this was written.
- **Twelve parts were not enough**, by the report: part 9 finished 13 minutes inside the limit, part 1 21 minutes and part 4 36 minutes, and part 8 wanted about 8 minutes more. The parts' times ran from 165 to 330 minutes for nearly equal shares of mutants.
- **The recommendation**, the subagent's and not a decision: sixteen parts before the scheduled run due on 2027-01-03, with [#688](https://github.com/random11235/forecaster-next-gen/issues/688) kept as the lasting fix. Its estimate for sixteen: about 169 mutants a part, roughly 255 minutes at part 8's pace of 0.71 a minute, and four more runners held. It called Stryker's incremental file unproven, since the first open question of [#688](https://github.com/random11235/forecaster-next-gen/issues/688), whether the file is written when Stryker is stopped, had no answer.
- Ralph had not decided on sixteen parts when this was written, at 09:30 UTC on 2026-12-30. No issue had been raised for it: [#679](https://github.com/random11235/forecaster-next-gen/issues/679) was closed. [#688](https://github.com/random11235/forecaster-next-gen/issues/688) was open and `ready-for-human` at 08:11 UTC.
- So [#679](https://github.com/random11235/forecaster-next-gen/issues/679)'s third acceptance criterion stayed unproven, and at `random11235/forecaster-next-gen@3b708cac`, the tip of `main` that day, the workflow still shared the mutants across twelve parts. Unless that changed, the scheduled run of 2027-01-03 would run with twelve.

## The survivors, by file (2026-12-30)

- No merged report existed: the run uploaded no `mutation-report` artifact. The 548 survivors of the eleven finished parts were named in those parts' `mutation.json` files, which GitHub kept for one day, so until about 2026-12-31. Part 8's 47 were a count only.
- The subagent downloaded the part reports to Ralph's Mac: `~/.claude/jobs/5d0b3d65/tmp/mutants-52650371830-b/` (eleven parts) and `~/.claude/jobs/5d0b3d65/tmp/mutants-52650371830/mutation-part-8/`. Nothing in the repo held them.
- Two files held 326 of the 548, by the report: `src/app/howItWorksScreen.ts` with 256 and `src/connectors/canned/demo.ts` with 70. The next were `src/forecast/lib/queryLanguage.ts` (15), `src/cost/lib/harnesses.ts` (12), `src/storage/lib/costValues.ts` (11), and `src/connectors/jira/jiraConnector.ts`, `src/cost/lib/commentExport.ts` and `src/engine/lib/simulate.ts` (10 each). The report lists fifteen files; this page does not copy the rest.
- By module, as the report gave it: app 294, connectors 95, cost 48, forecast 36, engine 24, storage 23, recording 20. Those sum to 540, eight short of 548; the report did not say where the eight were.
- Nobody had triaged a survivor when this was written, and Ralph had not been asked to decide whether anyone should.

## The brief's lesson held (2026-12-30)

- Both subagents briefed on 2026-12-30 to report as soon as the PR was open did so. See [watching-long-runs](watching-long-runs.md).

## A part keeps what it tested: #688 and PR #726 (2027-01-02)

- On 2027-01-02 a subagent built [#688](https://github.com/random11235/forecaster-next-gen/issues/688) locally as [PR #726](https://github.com/random11235/forecaster-next-gen/pull/726), taking triage's recommended option for each of its three decisions, since Ralph had not answered them one by one. The PR's body lists them for him to overrule.
- What it found, each shown by a local run of one file's static mutants, by the PR's account:
  - StrykerJS 10.1.1 writes the results it has to its incremental file when one SIGTERM stops it, and exits at once, writing nothing, on a second.
  - `timeout` signalled the process it started twice, and `npx` passed the signal on to Stryker once more. So the part's limit as it stood would have left no file. The PR puts a shell that traps the signal in front and starts Stryker without `npx`.
  - Stryker never reuses an `Ignored` result, so the mutants a part leaves to others are dealt out afresh each run.
- The four evidence runs, dispatched on the PR's branch with the workflow cut down for them to four parts of the 347 static mutants of `src/app/howItWorksScreen.ts` (a temporary commit, reverted in the PR):

| Run | Limit | What it showed |
| --- | --- | --- |
| [run 53229398261](https://github.com/random11235/forecaster-next-gen/actions/runs/53229398261) | 4 minutes | Every part was cut off, wrote its incremental file and saved it to the cache, with 6, 11, 10 and 14 mutants tested. No score. |
| [run 53229987568](https://github.com/random11235/forecaster-next-gen/actions/runs/53229987568) | 4 minutes | Every part restored its file and went on: 81, 76, 78 and 71 mutants left to test, where the first run had 87, 87, 88 and 85. Cut off again. No score. |
| [run 53230558941](https://github.com/random11235/forecaster-next-gen/actions/runs/53230558941) | 90 minutes | Every part finished, in 19 to 24 minutes, testing only what was left. Score 30.84%: 60 killed, 47 timed out, 240 survived. |
| [run 53233406803](https://github.com/random11235/forecaster-next-gen/actions/runs/53233406803) | 90 minutes | Nothing had changed. Every part reused all its results (87, 87, 88 and 85), tested none, and ended in 50 to 75 seconds. The merged report gave each mutant the status the run before had: 30.84% again. |

- Not shown by any run when this was written: the full twelve parts of all of `src/` with the file carried; a run after a change to `src/` or to a test; and a cache surviving the week between scheduled runs, as GitHub drops one nothing has read for 7 days.
- If [PR #726](https://github.com/random11235/forecaster-next-gen/pull/726) is merged before it, the scheduled run of 2027-01-03 at 04:23 UTC starts from nothing and is the first to save each part's file on `main`. The run of 2027-01-10 is the first that can carry one over.

## For the next session

- Read [run 52447732397](https://github.com/random11235/forecaster-next-gen/actions/runs/52447732397)'s result and add it under "Merged before its proof", dated. If a part failed in the initial test run, raise it with Ralph: [#673](https://github.com/random11235/forecaster-next-gen/issues/673) is closed. (Superseded on 2026-12-30: done, under "The proof run ran out of time (2026-12-29)".)
- The next scheduled run on `main` is the first to hold the fix. Add its run, date and result here. (Superseded on 2026-12-30: the first to hold the twelve parts, due on 2027-01-03.)
- Read [run 52650371830](https://github.com/random11235/forecaster-next-gen/actions/runs/52650371830)'s result and add it under "Merged before its proof, a second time", dated, with each part's time. If a part timed out, put the two options to Ralph: [#679](https://github.com/random11235/forecaster-next-gen/issues/679) is closed. (Superseded on 2026-12-30: done, under "The second proof failed". The per-part times are there; the choice was with Ralph, undecided.)
- If the merged report exists, the survivors can be read from it. Put to Ralph whether anyone looks at them. (Superseded on 2026-12-30: no merged report existed; the survivors were read from the part reports. See "The survivors, by file".)
- When Ralph decides on sixteen parts, add the date and the issue or PR here. A change to `.github/workflows/mutation-static.yml` is built locally: the factory does not push `.github/`.
- The scheduled run of 2027-01-03 at 04:23 UTC is the next proof. Add its run, the number of parts it ran with, and each part's time.
- If the survivors are to be triaged, the part reports on Ralph's Mac are the only named list once GitHub's copies expire. Start with the two files that held 326.
- After [PR #726](https://github.com/random11235/forecaster-next-gen/pull/726) merges: read each part's log of the next scheduled run for `Cache saved with key: mutation-incremental-static-`, and of the one after for `mutant result(s) are reused`. Add both here. (Added 2027-01-02.)

(Added 2027-01-01: the part reports were copied to `reports/static-mutants-2026-12-30/` in Ralph's checkout, outside the job's temporary folder; see [retriage-2027-01-01](retriage-2027-01-01.md).)

(Added 2027-01-02: [PR #726](https://github.com/random11235/forecaster-next-gen/pull/726), merged that day, also lets a test name the source a pull request's mutation run covers, with a `// Mutation targets:` line; see [handoff-2027-01-02](handoff-2027-01-02.md).)

# The scheduled static-mutants run never passed

A record, started on 2026-12-29, of the scheduled workflow "Mutation testing, static mutants" failing on its first run, the diagnosis, the fix and what the fix's proof run showed. Related: [factory-mutation-tickets](factory-mutation-tickets.md), [retros](retros.md), [waiting-on-ralph](waiting-on-ralph.md), [index](index.md).

## Sources

- [Run 52100554363](https://github.com/random11235/forecaster-next-gen/actions/runs/52100554363), the failed scheduled run, and [run 52447732397](https://github.com/random11235/forecaster-next-gen/actions/runs/52447732397), the fix's proof run, as read with `gh` on 2026-12-29.
- [#673](https://github.com/random11235/forecaster-next-gen/issues/673) and the body of [PR #674](https://github.com/random11235/forecaster-next-gen/pull/674), which hold the logs and the local measurements. This page gives their findings in brief and does not copy them.
- The EA's session `5d0b3d65-220a-4de3-a913-3f788c0bf530` of 2026-12-29.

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
- The proof run, [run 52447732397](https://github.com/random11235/forecaster-next-gen/actions/runs/52447732397), was dispatched on the fix's branch at 04:19 UTC. At 05:04 UTC on 2026-12-29, when this was written, it was in progress, with all four parts running after 45 minutes. In the red run every part had died within 80 seconds, by [#673](https://github.com/random11235/forecaster-next-gen/issues/673)'s account. Whether any part got past the initial test run was not read from the logs that day.
- So when this was written the fix was on `main` with [#673](https://github.com/random11235/forecaster-next-gen/issues/673)'s first acceptance criterion unproven.

## Lesson for the EA (2026-12-29)

- The subagent opened [PR #674](https://github.com/random11235/forecaster-next-gen/pull/674) at 04:19 UTC and reported to the EA about 40 minutes later, having watched the proof run in between. By the EA's account, Ralph merged the PR before the EA had told him it existed.
- What the EA adopted that day: a brief asks for a report when the PR opens, and for the proof as a second report.

## For the next session

- Read [run 52447732397](https://github.com/random11235/forecaster-next-gen/actions/runs/52447732397)'s result and add it under "Merged before its proof", dated. If a part failed in the initial test run, raise it with Ralph: [#673](https://github.com/random11235/forecaster-next-gen/issues/673) is closed.
- The next scheduled run on `main` is the first to hold the fix. Add its run, date and result here.

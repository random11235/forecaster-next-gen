# Watching long runs

Lessons the EA drew on 2026-12-29 and 2026-12-30 from watching a factory chain of nearly six hours and two mutation proof runs. The EA's own account of its work, not a rule Ralph gave. Related: [workstream-reports](workstream-reports.md), [spec-641-build](spec-641-build.md), [static-mutants-run](static-mutants-run.md), [ci-audit-failure](ci-audit-failure.md), [index](index.md).

## A watch prints the whole state on any change (2026-12-29)

- On 2026-12-29 the EA's first watch on spec [#641](https://github.com/random11235/forecaster-next-gen/issues/641)'s chain expired reporting no events, though [run 52470460608](https://github.com/random11235/forecaster-next-gen/actions/runs/52470460608) had finished at 08:28 UTC, half an hour earlier. The EA told Ralph of it at 09:00 UTC.
- What the EA adopted that day: a watch that prints the whole state (each run, each ticket's labels and state) whenever any of it changes. That watch reported every later step of the chain.
- A watch's silence is not evidence. When a watch ends with nothing to report, read the state directly before telling Ralph nothing happened.

## `in-progress` did not mean "building" (2026-12-29)

- The EA read a ticket's `in-progress` label as "the factory is building this". The factory left the label on tickets already merged into the spec's branch: [#645](https://github.com/random11235/forecaster-next-gen/issues/645) carried it from 05:25 UTC on 2026-12-29 until 01:29:58 UTC on 2026-12-30, though its build ended at 06:17 UTC on the first day.
- To tell which ticket a chain was on, read the run in progress and the "merged into spec/<n>" comments, not the label.

## The lesson on a brief's first report held (2026-12-30)

- [static-mutants-run](static-mutants-run.md) records the lesson of 2026-12-29: a brief asks for a report when the PR opens. Both subagents briefed that way on 2026-12-30, for [PR #680](https://github.com/random11235/forecaster-next-gen/pull/680) and for the fix on [PR #678](https://github.com/random11235/forecaster-next-gen/pull/678), reported as soon as their work was up.

## A "still running" that was not checked back (2026-12-31)

- By the EA's account, on 2026-12-31 it told Ralph that CI on `main` was "still running" after the merges of [PR #695](https://github.com/random11235/forecaster-next-gen/pull/695) and [PR #696](https://github.com/random11235/forecaster-next-gen/pull/696), and did not read the result. The runs had failed. Ralph found the failure nearly two hours later on [PR #698](https://github.com/random11235/forecaster-next-gen/pull/698). [ci-audit-failure](ci-audit-failure.md) has the record.
- The lesson, the EA's own: a run reported as still running is read again before the next report, and its result told.

## For the next session

Add a dated section when a watch misses an event or a label misleads again, with the run and what was read instead.

# CI's dependency audit failed on every run (2026-12-31)

A record of 2026-12-31, when the "Audit dependencies" step of CI's `check` job failed on `main` and on every PR for about three hours, and of how it was found: by Ralph, not by the EA.

Related: [watching-long-runs](watching-long-runs.md), [handoff-2026-12-31](handoff-2026-12-31.md), [goal-639-forecast-layout](goal-639-forecast-layout.md), [index](index.md).

## Sources

- The runs, PRs, issue, release and Dependabot alerts, read with `gh` between 11:11 and 11:15 UTC on 2026-12-31.
- Ralph's messages and the EA's in session `7b9b42be-1f82-47d0-8527-2bf634e29b6c`, read in its transcript, with their times.
- The EA's account to this page's writer, where a line says so.

## What failed

- Ralph merged [PR #695](https://github.com/random11235/forecaster-next-gen/pull/695) at 00:35:30 UTC on 2026-12-31 and [PR #696](https://github.com/random11235/forecaster-next-gen/pull/696) at 00:35:47. CI's three runs on `main` that followed all failed: [run 52871654687](https://github.com/random11235/forecaster-next-gen/actions/runs/52871654687), [run 52871694436](https://github.com/random11235/forecaster-next-gen/actions/runs/52871694436) and [run 52871721570](https://github.com/random11235/forecaster-next-gen/actions/runs/52871721570). In the first, the failing step was "Audit dependencies" in `check`.
- Dependabot opened alerts 11 to 18 at 00:36 UTC, on `ws`, `minimatch`, `glob` and `@isaacs/nonrecursive-glob-match`. Alert 10, on `minimatch`, had been open since 2026-12-30.
- The cause, by the EA's message of 02:25 UTC: new advisories in development dependencies, not the two merges. `npm audit` reported 7 (3 high, 4 moderate), and none with development dependencies left out, so nothing shipped was affected.
- A red run on `main` releases nothing, so the changes of [PR #695](https://github.com/random11235/forecaster-next-gen/pull/695) and [PR #696](https://github.com/random11235/forecaster-next-gen/pull/696) stayed unreleased.

## How it was found

- By the EA's account, it had told Ralph that CI on `main` was "still running" and did not check back. This page's writer did not find those words in the EA's messages in the transcript.
- The wiki's [PR #698](https://github.com/random11235/forecaster-next-gen/pull/698), docs only, failed the same step in [run 52875964718](https://github.com/random11235/forecaster-next-gen/actions/runs/52875964718) at 01:06 UTC and again at 01:26.
- At 02:24 UTC Ralph wrote: "CI failed https://github.com/random11235/forecaster-next-gen/pull/698". At 02:25 the EA answered that the step had failed on `main` since 00:35 UTC. At 02:28 he wrote: "fix dependabot issues".
- So `main` was red for nearly two hours before anyone looked, and it was Ralph who looked.

## The fix

- [#699](https://github.com/random11235/forecaster-next-gen/issues/699), "CI's dependency audit passes again: ws, glob and minimatch advisories in development dependencies", was raised at 02:26 UTC, and a subagent opened [PR #700](https://github.com/random11235/forecaster-next-gen/pull/700) at 02:29.
- [PR #700](https://github.com/random11235/forecaster-next-gen/pull/700) changed `package.json`, `package-lock.json` and `changes/699.md`. In `package.json`'s `overrides` it raised `glob` from `^14.0.6` to `^15.0.14` and added `ws` at `^8.23.4`; the `minimatch` override stayed at `^11.0.8`, and its patched version came through the lockfile.
- Ralph merged [PR #700](https://github.com/random11235/forecaster-next-gen/pull/700) at 03:48:19 UTC, and [#699](https://github.com/random11235/forecaster-next-gen/issues/699) closed. He merged [PR #698](https://github.com/random11235/forecaster-next-gen/pull/698) at 03:48:42, its own `check` still red from the audit.
- CI on `main` passed in [run 52896518187](https://github.com/random11235/forecaster-next-gen/actions/runs/52896518187). Alerts 10 to 18 were marked fixed at 03:48 UTC.
- Version 6.5.1 was released at 03:58 UTC, carrying [PR #695](https://github.com/random11235/forecaster-next-gen/pull/695), [PR #696](https://github.com/random11235/forecaster-next-gen/pull/696) and [PR #700](https://github.com/random11235/forecaster-next-gen/pull/700).
- Read at 11:15 UTC on 2026-12-31: no open Dependabot alert.

## The lesson (2026-12-31)

The EA's own, not a rule of Ralph's: a run reported as "still running" is read again before the next report. [watching-long-runs](watching-long-runs.md) holds it with the earlier lessons on watches.

## For the next session

- If the audit step fails again, read the open Dependabot alerts first, and add the date, the run and the packages here.

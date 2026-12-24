# The factory parks every build on `src/app/` coverage

A record, started on 2026-12-24, of two unrelated tickets parking on the same coverage failure in the factory, and of which `parked` and `ready-for-human` issues could run that day. Related: [forecast-page-look](forecast-page-look.md), [browser-check-flake](browser-check-flake.md), [index](index.md).

## Sources

- On 2026-12-24 Ralph asked which `parked` and `ready-for-human` issues could run. A read-only subagent answered that day from GitHub and from `main` at `random11235/forecaster-next-gen@26d97bc8`. Every finding below is that subagent's, as of 2026-12-24, unless it says otherwise.

## The parked issues

- Three open issues carried `parked` on 2026-12-24: [#645](https://github.com/random11235/forecaster-next-gen/issues/645), [#479](https://github.com/random11235/forecaster-next-gen/issues/479) and [#478](https://github.com/random11235/forecaster-next-gen/issues/478). None could run in the factory.

## The coverage failure

- [#645](https://github.com/random11235/forecaster-next-gen/issues/645) and [#479](https://github.com/random11235/forecaster-next-gen/issues/479), unrelated tickets, both parked on 2026-12-23 with the same `coverage:folders` failure: `src/app/` functions at 98.13% against a threshold of 98.17%.
- As of `random11235/forecaster-next-gen@26d97bc8`, the threshold was in `scripts/ownFolderCoverage.ts:27` (`functions: 98.17`), and the factory's `CHECK_COMMAND` in `.github/workflows/factory.yml:93` ran `npm run check:ci && npm run coverage:folders`.
- Locally on `main` on 2026-12-24 the subagent got 98.27%, and CI had passed. `src/app` and `test/app` had not changed since: their last commit at `26d97bc8` was `edc0928d`.
- Inferred, not proven: the factory's bwrap sandbox read lower than a local run or CI. (Superseded later on 2026-12-24: the diagnosis found that the sandbox skipped one test, and did not read coverage lower. See "Diagnosed (2026-12-24)" below.) What the inference rests on:
  - [PR #644](https://github.com/random11235/forecaster-next-gen/pull/644) had added `coverage:folders` to the factory's check.
  - The builds of `spec/627` had passed at 98.18%.
- No issue tracked the failure on 2026-12-24. (Superseded later on 2026-12-24: the EA raised [#661](https://github.com/random11235/forecaster-next-gen/issues/661). See "Diagnosed (2026-12-24)" below.)
- The consequence, as of 2026-12-24: a factory build from `main` would park whatever the ticket.
- [#646](https://github.com/random11235/forecaster-next-gen/issues/646), [#647](https://github.com/random11235/forecaster-next-gen/issues/647), [#648](https://github.com/random11235/forecaster-next-gen/issues/648), [#649](https://github.com/random11235/forecaster-next-gen/issues/649), [#650](https://github.com/random11235/forecaster-next-gen/issues/650) and [#651](https://github.com/random11235/forecaster-next-gen/issues/651) waited only on [#645](https://github.com/random11235/forecaster-next-gen/issues/645), through blocking edges, so spec [#641](https://github.com/random11235/forecaster-next-gen/issues/641) was stuck behind it.

## Two tickets the factory could never build

- The fixes for [#479](https://github.com/random11235/forecaster-next-gen/issues/479) and [#478](https://github.com/random11235/forecaster-next-gen/issues/478) belonged in `.github/` (`factory.yml`), which the factory did not push.
- [#478](https://github.com/random11235/forecaster-next-gen/issues/478) was labelled `ready-for-agent` on 2026-12-23 at 05:29 UTC, before the `.github/` triage rule merged in [PR #644](https://github.com/random11235/forecaster-next-gen/pull/644).
- [#479](https://github.com/random11235/forecaster-next-gen/issues/479) had been labelled `ready-for-agent` and `needs-triage` together twice, so build and triage raced.

## The `ready-for-human` issues

- 15 open issues carried `ready-for-human` on 2026-12-24. None could go straight to `ready-for-agent`.
- Three were process-only, each with a step first:
  - [#479](https://github.com/random11235/forecaster-next-gen/issues/479): build it locally.
  - [#227](https://github.com/random11235/forecaster-next-gen/issues/227): the owner approves the brief, which triage had found consistent with ADR-0003, then relabels it.
  - [#623](https://github.com/random11235/forecaster-next-gen/issues/623): run `/prototype` locally. This one was inferred.
- Twelve needed Ralph's decision: [#589](https://github.com/random11235/forecaster-next-gen/issues/589), [#536](https://github.com/random11235/forecaster-next-gen/issues/536), [#618](https://github.com/random11235/forecaster-next-gen/issues/618), [#481](https://github.com/random11235/forecaster-next-gen/issues/481), [#519](https://github.com/random11235/forecaster-next-gen/issues/519), [#579](https://github.com/random11235/forecaster-next-gen/issues/579), [#503](https://github.com/random11235/forecaster-next-gen/issues/503), [#431](https://github.com/random11235/forecaster-next-gen/issues/431), [#226](https://github.com/random11235/forecaster-next-gen/issues/226), [#28](https://github.com/random11235/forecaster-next-gen/issues/28), [#26](https://github.com/random11235/forecaster-next-gen/issues/26) and [#25](https://github.com/random11235/forecaster-next-gen/issues/25).

## Labels missing

- On 2026-12-24, [#624](https://github.com/random11235/forecaster-next-gen/issues/624) and [#474](https://github.com/random11235/forecaster-next-gen/issues/474) had no labels.
- [#626](https://github.com/random11235/forecaster-next-gen/issues/626), [#482](https://github.com/random11235/forecaster-next-gen/issues/482) and [#470](https://github.com/random11235/forecaster-next-gen/issues/470) had no triage label.

## Left open on 2026-12-24

- Ralph had decided nothing on any of these when this page was written on 2026-12-24.
- The sandbox cause was not proven, and no issue was raised for it on that date. (Superseded later on 2026-12-24: [#661](https://github.com/random11235/forecaster-next-gen/issues/661) was raised and a cause posted on it. See "Diagnosed (2026-12-24)" below.)

## Diagnosed (2026-12-24)

- On 2026-12-24 Ralph said to raise the coverage issue and start a diagnosis. The EA raised [#661](https://github.com/random11235/forecaster-next-gen/issues/661) that day, labelled `bug` only. A read-only subagent posted the cause on it at 03:02 UTC: [the diagnosis comment](https://github.com/random11235/forecaster-next-gen/issues/661#issuecomment-8018450699). Every finding in this section is that subagent's, as of 2026-12-24.
- The cause, held with high confidence but not run inside bwrap itself: the sandbox skipped one test. It did not read coverage lower.
  - As of `random11235/forecaster-next-gen@26d97bc8`, the test at `test/app/recordingBroken.test.ts:271`, added on 2026-12-21 by `4ed71d16` for [#607](https://github.com/random11235/forecaster-next-gen/issues/607), ran only where `/tmp` was world-writable and owned by another user.
  - The factory's check ran in bwrap with `--tmpfs /tmp`, which the sandbox's own user owned, so the test skipped there.
  - As of `26d97bc8` it was the only test in `test/app/` that covered `cantChange` (`src/app/lib/hookFiles.ts:147`). Without it, 685 of 697 functions became 684 of 697, and 98.27% became 98.13%.
- The evidence:
  - Both factory logs showed that test file at 31 tests with 1 skipped.
  - CI on the same base (`506052c9`) showed none skipped, and 685 of 697 functions.
  - Leaving the test out locally reproduced the factory's figures exactly: 96.52 / 92.62 / 98.13 / 97.07.
- Ruled out: the platform, the Node version and the coverage provider; a stale base; the cleared environment; a flake; and a wrong threshold (98.17% dated from [#237](https://github.com/random11235/forecaster-next-gen/issues/237)).
- The fix the subagent recommended: in that test, link the addon to the first of `/tmp` and `/var/tmp` that qualifies.
  - It was a few lines and not under `.github/`, so the factory could build it, and that build's own check would be the proof.
  - Whether `/var/tmp` qualified inside bwrap was unconfirmed on 2026-12-24.
- A sturdier alternative: a `chmod` refusal through a seam, which touched `src/`.
- Not recommended: changing the sandbox's `/tmp`, or lowering the threshold.
- Friction recorded on 2026-12-24:
  - The factory's check uploaded no `coverage-folders` artifact, and `coverage:folders` printed only totals.
  - A test skipped by its environment dropped coverage with no message naming it.
  - `npm run worktree` refused a branch that already existed locally.
- Ralph had not chosen a fix when this section was written on 2026-12-24.

## For the next session

If another ticket parks on `coverage:folders`, add the date, the issue, the folder and both percentages to "The coverage failure" above, and say whether the build ran from `main`.

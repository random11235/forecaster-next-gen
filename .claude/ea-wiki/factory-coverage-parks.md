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
- Inferred, not proven: the factory's bwrap sandbox read lower than a local run or CI. What the inference rests on:
  - [PR #644](https://github.com/random11235/forecaster-next-gen/pull/644) had added `coverage:folders` to the factory's check.
  - The builds of `spec/627` had passed at 98.18%.
- No issue tracked the failure on 2026-12-24.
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
- The sandbox cause was not proven, and no issue was raised for it on that date.

## For the next session

If another ticket parks on `coverage:folders`, add the date, the issue, the folder and both percentages to "The coverage failure" above, and say whether the build ran from `main`.

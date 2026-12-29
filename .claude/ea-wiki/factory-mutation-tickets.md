# The factory could not build a ticket that mutation testing proves

A record, started on 2026-12-24, of the factory failing twice to build [#474](https://github.com/random11235/forecaster-next-gen/issues/474), a ticket whose proof was a mutation run. Related: [static-mutants-run](static-mutants-run.md), [waiting-on-ralph](waiting-on-ralph.md), [factory-coverage-parks](factory-coverage-parks.md), [factory-review](factory-review.md), [workstream-reports](workstream-reports.md), [index](index.md).

## Sources

- [#474](https://github.com/random11235/forecaster-next-gen/issues/474), "Test the cost and agent-setups behaviour the mutation run found untested".
- The logs of the factory's two builds of it on 2026-12-24, [run 51504319601](https://github.com/random11235/forecaster-next-gen/actions/runs/51504319601) and [run 51508137765](https://github.com/random11235/forecaster-next-gen/actions/runs/51508137765), as the EA read them that day.
- The EA's conversation with Ralph on 2026-12-24.

## The two builds (2026-12-24)

- On 2026-12-24 the factory's triage labelled [#474](https://github.com/random11235/forecaster-next-gen/issues/474) `ready-for-agent`, as [factory-coverage-parks](factory-coverage-parks.md) records under "The five idle issues triaged (2026-12-24)". The factory built it twice that day. Both builds failed before the check.
- The first, [run 51504319601](https://github.com/random11235/forecaster-next-gen/actions/runs/51504319601), started at 03:53 UTC from a `main` without [PR #664](https://github.com/random11235/forecaster-next-gen/pull/664)'s coverage fix:
  - After 16 minutes the agent died with exit 137.
  - Its log showed it running `npx stryker run --mutate <the ticket's files>` in the background: a baseline first, then a targeted run after each batch of tests.
  - The last thing in its log was a `kill` of six process ids.
  - The EA's reading, not proven: the agent killed its own process tree.
- The second, [run 51508137765](https://github.com/random11235/forecaster-next-gen/actions/runs/51508137765), was a retry Ralph approved, from a `main` that held [PR #664](https://github.com/random11235/forecaster-next-gen/pull/664) (`random11235/forecaster-next-gen@f174a51e`):
  - It parked at the agent's 70-minute timeout.
  - A timed-out step printed no transcript, so what the agent ran was not confirmed.
- [#474](https://github.com/random11235/forecaster-next-gen/issues/474) stayed `parked` when this was written on 2026-12-24.

## Why CI's split of mutation testing did not apply (2026-12-24)

- On 2026-12-24 Ralph asked why CI's usual split of mutation testing had not applied to the build. The EA's answer, as of `random11235/forecaster-next-gen@dcac4d5a`:
  - The `mutation-part` job in `.github/workflows/ci.yml` ran four parts in parallel, at 45 minutes each, and on a pull request only.
  - The factory's build ran one agent in one sandbox, before any PR existed.
  - The factory's check ran `check:ci` and then `coverage:folders`. It held no mutation step.
- So the agent ran Stryker itself, because the ticket could not otherwise be verified inside the build.

## The options put to Ralph (2026-12-24)

- The EA put three options to Ralph on 2026-12-24:
  - Tell the agent in the brief that CI's mutation job on the PR is the proof. This was the EA's recommendation after reading the first run's log.
  - Split the ticket.
  - Build it locally.
- Ralph had not chosen when this was written on 2026-12-24.

## Lessons (2026-12-24)

- Neither build reached the check, so neither exercised the coverage fix for [#661](https://github.com/random11235/forecaster-next-gen/issues/661). When this was written on 2026-12-24, [#661](https://github.com/random11235/forecaster-next-gen/issues/661)'s own build remained that fix's only proof inside the sandbox.
- A lesson for the EA on names: it had called this workstream "TRIAGE". Ralph asked how [#474](https://github.com/random11235/forecaster-next-gen/issues/474) could be dying in triage while it was in progress. A workstream's name must not be a stage of the process. See [workstream-reports](workstream-reports.md).

## The month's record reviewed (2026-12-24)

- A read-only subagent's review of the factory's record, reported on 2026-12-24, counted these two builds as one park each (exit 137, and the 70-minute timeout) and proposed refusing mutation work at the triage gate. It read [#474](https://github.com/random11235/forecaster-next-gen/issues/474)'s park comments only, not its logs. See [factory-review](factory-review.md).

## Still parked (2026-12-29)

- On 2026-12-29 [#474](https://github.com/random11235/forecaster-next-gen/issues/474) was still `parked`, and Ralph had chosen none of the three options above. The EA put them to him again that day as one of nine items. See [waiting-on-ralph](waiting-on-ralph.md).
- The proposal to refuse mutation work at the gate had been raised as [#668](https://github.com/random11235/forecaster-next-gen/issues/668) on 2026-12-24. See [factory-review](factory-review.md).
- A different mutation failure, in CI and not in the factory, was found and fixed on 2026-12-29: the scheduled static-mutants run. See [static-mutants-run](static-mutants-run.md). Its fix changed the config a pull request's mutation run read (`random11235/forecaster-next-gen@d07d90f1`), the run the first option above would name as [#474](https://github.com/random11235/forecaster-next-gen/issues/474)'s proof.

## For the next session

If another ticket's agent runs a mutation tool inside a factory build, add the date, the issue, the run and how it ended to "The two builds" above, and say whether its brief named CI's mutation job as the proof.

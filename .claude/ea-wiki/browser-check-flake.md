# CI's `browser` job fails, then passes on a rerun

A record, started on 2026-12-24, of CI's `browser` job failing on changes that touched no app code. Related: [ticketless-work](ticketless-work.md), [factory-coverage-parks](factory-coverage-parks.md), [waiting-on-ralph](waiting-on-ralph.md), [index](index.md).

## The failures

- 2026-12-23, on [PR #655](https://github.com/random11235/forecaster-next-gen/pull/655), head `random11235/forecaster-next-gen@3a6ce79b`: `agent-browser find label Low fill 5 --exact` gave "Element not found" (`scripts/browserCheck.ts`). The branch changed only workflow files. The job passed on a rerun.
- 2026-12-24, on `main` at `random11235/forecaster-next-gen@458d74c7`, the merge of [PR #657](https://github.com/random11235/forecaster-next-gen/pull/657), which changed only wiki pages: `agent-browser wait --text confident of finishing by` gave "Wait timed out after 25000ms", against the local app. The run: https://github.com/random11235/forecaster-next-gen/actions/runs/51472136219. The EA reran the failed job that day. The `browser` job passed on that rerun (attempt 2); the run's later jobs had not finished when this page was written.
- The two failures were at different steps of the check, a day apart.

## What a red run on `main` costs

As of `random11235/forecaster-next-gen@458d74c7`, `docs/agents/pull-requests.md` said a red run on `main` releases nothing and does not restart the local app. A wiki-only merge releases nothing in any case, but the restart is skipped too.

## Left open on 2026-12-24

- The cause was not diagnosed. The EA offered Ralph a diagnosis on 2026-12-24; he had not answered when the EA session ended that day.
- No issue was raised for it on that date.
- On 2026-12-29 the EA put the offer to Ralph again, as one of nine items. It was still unanswered when that was written, and CI's two runs on `main` that day passed. See [waiting-on-ralph](waiting-on-ralph.md).

## For the next session

If the job fails again on a change with no app code, add the date, the commit, the failing `agent-browser` command and its message to "The failures" above, and raise the diagnosis with Ralph again.

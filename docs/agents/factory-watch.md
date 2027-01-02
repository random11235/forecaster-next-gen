# The factory's watch

[`.github/workflows/factory-watch.yml`](../../.github/workflows/factory-watch.yml) tells the owner when a run of a factory workflow (`factory.yml`, `factory-relay.yml` or `factory-smoke.yml`) ends as neither `success` nor `skipped` (#671). The factory's own jobs report only from inside a run that started, so a run that never starts, a `startup_failure`, reaches no one without it. The rest of the factory is in [`factory.md`](factory.md).

## What the owner sees

An issue titled **Factory runs that ended as neither success nor skipped**, opened by `github-actions[bot]`, which mentions the repo's owner. It lists each run: the workflow, the event, the conclusion, a link to that attempt's page and when it was created. The run's page says why it ended so.

- While the issue is open, later runs are added to it as comments, one comment for each sweep, so repeat failures make one issue.
- Close it once its runs are seen to. The next bad run opens a new issue; a run an earlier alert named, open or closed, is not told again.
- One issue or comment lists at most 50 runs, oldest first. The rest follow in the next comment.
- The issue gets no label, so triage and the factory leave it alone.

A build whose run fails is listed here too, as well as in its ticket's park comment.

## What it leaves out

- A `success` or `skipped` run, and one still going.
- A run cancelled before any of its jobs started. `factory.yml`'s concurrency groups cancel a waiting run when a later one takes its place, as when one triage batch labels many issues, which is how they are meant to work. A run cancelled after a job started is told.
- Every workflow but the three above: CI's and the board sync's runs are not the factory's.
- Its own failed run. GitHub emails a failed scheduled run to whoever last changed the workflow's `cron`.

## When it runs

- When a watched workflow's run completes (`workflow_run`), unless it ended as `success` or `skipped`, which starts no runner.
- Every hour, since GitHub's docs don't say whether a run that never started sends `workflow_run`.
- By hand: `gh workflow run factory-watch.yml`, or with `-f dry_run=true` to print what it would post and post nothing.

Each run does the same thing. It reads the repo's runs created in the last 48 hours (`LOOKBACK_HOURS`) and the alerts that changed in that time, and tells every bad run no alert names yet ([`factory/factoryWatch.ts`](../../factory/factoryWatch.ts)). So a run read twice is told once, and the schedule can stall for up to 48 hours with nothing missed.

## What it may write

It is the one workflow besides `factory.yml` whose job holds `issues: write`, which `factory/test/workflowPermissions.test.ts` pins. It writes only its own alert issue and comments on it. Their text is fixed but for what GitHub sets for a run: its id, attempt, event, conclusion and time. A PR's title or branch name, which a stranger can set, never reaches it. Only an issue `github-actions[bot]` opened that carries the alert mark is an alert, and only that bot's comments count as naming a run, so nobody else's comment can hide one.

## `pull_request_target` on a public repo

GitHub blocks the `pull_request_target` event on public repos by default: each such run ends in `startup_failure`, with the annotation "GitHub restricts `pull_request_target` on public repositories by default. To allow the event trigger, configure an Actions policy." ([GitHub's docs](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target)). That is what stopped `factory.yml`'s `close` job and the board sync's PR runs here from 2026-12-02 to 2026-12-21. A public fork that runs the factory must allow the event in its Actions policy, or a merged spec's PR closes nothing.

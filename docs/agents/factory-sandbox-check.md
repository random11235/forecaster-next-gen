# The scheduled check in the factory's sandbox

The `check` job of [`.github/workflows/factory-smoke.yml`](../../.github/workflows/factory-smoke.yml) runs the default branch's install and check commands in the sandbox the factory checks a ticket's commits in, with no ticket, no agent and no secret (#670). The factory's sandbox is not CI: when the two differ, every build from `main` parks until someone notices, as #645 and #479 did when a test skipped under bwrap's `/tmp` (#661). This job shows the difference on `main` itself. The rest of the factory is in [`factory.md`](factory.md).

## When it runs

- Every day, at 03:41 UTC, and on no push: a change to the workflows or the factory is checked by the next day's run, or by hand.
- By hand: `gh workflow run factory-smoke.yml -f agent=false`. Without `-f agent=false` the agent's smoke test runs too, which spends model usage. Only a run by hand starts the agent.

## What fails it

- **The check fails in the sandbox.** `INSTALL_COMMAND`, then `CHECK_COMMAND`, which runs a second time if it fails, as in a build.
- **The sandbox skips a test the plain runner runs.** The job runs the tests twice more with Vitest's JSON reporter, once in bwrap and once on the plain runner, and its last step fails if the runner ran a test the sandbox skipped or never reported ([`factory/sandboxSkips.ts`](../../factory/sandboxSkips.ts)). The step's log names each such test, by its file and full name. A test skipped in both, or only on the runner, fails nothing.

A test that fails in one of the two extra runs, after the check passed, only warns: it is flaky, and the comparison counts it as run.

## What the owner does

A failed run means the next build from `main` would park, or would pass a check that ran less than CI's. Open the run and read the failed step:

- The check step: fix `main` as for a red CI run. If CI is green on the same commit, the failure is the sandbox's: the log shows what the test needs that bwrap hides.
- The last step: make each named test run in the sandbox, or skip in both, before labelling anything `ready-for-agent`.

Nothing in this job tells the owner by itself: it holds no write permission. The factory's watch (`.github/workflows/factory-watch.yml`, #671) opens an issue that mentions the owner for any run of this workflow that ends as neither `success` nor `skipped`. Until the watch is on `main`, a failure shows only as a red run, and in GitHub's own email for a failed scheduled run.

## One sandbox, two jobs

[`factory/checkSandbox.sh`](../../factory/checkSandbox.sh) is the sandbox's one definition: the bwrap flags, the install and check, and the second run. `factory.yml`'s `check` job runs the default branch's copy, kept in the runner's temp dir before the ticket's commits are checked out, so those commits can't change it. To change what the sandbox hides or allows, change that script, and both jobs change together.

The scheduled job differs from a build's check in two ways. It gets Node from `actions/setup-node`, linked at `/opt/node`, where a build's check unpacks it from nodejs.org. And it checks the repo out with `actions/checkout`, where a build's check uses a plain clone, as no agent's code runs here.

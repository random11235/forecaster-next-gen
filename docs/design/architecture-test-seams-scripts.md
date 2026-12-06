# Architecture: Script tests

Part of the test seams; see [`architecture-test-seams.md`](architecture-test-seams.md), whose index is [`architecture.md`](architecture.md).

None of `test/scripts/` is a forecasting seam. Each test file tests one script, named below with the input it is driven through, its seam. What a workflow or a runner does around a script is checked by a real run, not by tests, as each section says.

## Local app and checks

- **`restartLocal.test.ts`** runs `scripts/restartLocal.sh` against the built app on a spare `PORT`, with a stand-in `open` on `PATH`, writing the app's launch agent to its own directory (`LAUNCH_AGENTS_DIR`), so the app runs under launchd, in the login session, where it can read the keychain (#290). The script runs only on macOS, as the runner does, so the test skips on CI's Linux and runs in the pre-push hook. The restart workflow (`.github/workflows/restart-local.yml`) and the runner setup wizard (`scripts/setupRunner.sh`) are checked by a real merge.
- **`prePush.test.ts`** runs the pre-push hook (`.husky/pre-push`) in a stand-in clone whose `npm run check` passes or fails.
- **`changeFiles.test.ts`** tests `changeFileProblems` in `scripts/changeFiles.ts`, the change-file check `check:static` runs, on a branch's files at its base and head. `scripts/bumpFloors.ts` is tested through it, with the `MIGRATIONS` source built by `test/migrationsSource.ts`, which `test/storage/storedValues.test.ts` shares.
- **`mergeBase.test.ts`** tests `scripts/mergeBase.ts`, how those checks find the commit they diff from.
- **`lintBoundaries.test.ts`** and **`lintBoundaries.layering.test.ts`** run the module-boundary check (`scripts/lintBoundaries.ts`) over the real repo and over the stand-in repos of `test/scripts/boundariesRepo.ts`.
- **`sourceFiles.test.ts`** tests `scripts/sourceFiles.ts`, how the scans find and resolve imports.
- **`moduleDepth.test.ts`** tests `scripts/moduleDepth.ts`, the shallowest modules CI's summary lists, on stand-in modules and then the real `src/`.
- **`ownFolderCoverage.test.ts`** tests `scripts/ownFolderCoverage.ts` on Vitest's coverage summary. CI runs the measuring itself.
- **`mutationTargets.test.ts`** tests `scripts/mutationTargets.ts` on diffs written in `git diff -U0`'s format. **`mutationSummary.test.ts`** tests `scripts/mutationSummary.ts` on reports written in Stryker's schema; a real PR's run checks that Stryker writes the report and that CI shows it.

## Build and release

- **`feedbackRepo.test.ts`** tests `scripts/feedbackRepo.ts`, which `npm run build` runs to record the GitHub repo the build sends Feedback to (#370), on `GITHUB_REPOSITORY` and origin's URL.
- **`recordUsage.test.ts`** tests `recordUsage` in `scripts/recordUsage.ts`, the usage recorder, on recorded Claude Code `result` events (`test/scripts/fixtures/`) and its arguments, posting through an injected runner for `gh` and a transport for Jira; and runs the built app's copy, `dist/recordUsage.js`, once with Node.
- `scripts/buildWeb.ts`'s `webPage` is tested by the web build smoke test, in [`architecture-test-seams-app.md`](architecture-test-seams-app.md).
- **The release** ([`architecture.md`](architecture.md#release)), `scripts/release.ts`, is tested in git repos of its own, never the real repo's, each with the tags, branches and merges its case needs (`test/scripts/releaseRepo.ts`). `release.test.ts` calls it on such a repo; `release.run.test.ts` runs the script as the release job does, from a clone of a bare repo standing in for GitHub. The job itself is checked by a real merge.

## The factory

The factory is its own module, `factory/`: its scripts at its root, their tests in `factory/test/`, and its composite actions in `factory/actions/`. The tests below are in `factory/test/`. They take the factory's config with the workflow's defaults, read from `factory.yml`'s top-level `env:` (`factory/test/workflowConfig.ts`), so a test that doesn't name a value runs on what GitHub's runners do.

The factory's workflows (`.github/workflows/factory.yml`, which runs `factory/factoryBuild.ts`, `factory/factoryAdmit.ts`, `factory/factoryNext.ts`, `factory/factorySpecOpen.ts`, `factory/factorySpecClose.ts`, `factory/factoryAsk.ts`, `factory/triageList.ts`, `factory/triageRun.ts` and `factory/triageCheck.ts`, and `factory-smoke.yml`, which runs `factory/factorySmoke.ts`) need a GitHub runner, bwrap and the OAuth token, so they are checked by real runs: the factory on throwaway tickets, recorded in each ticket's PR; the smoke test only when dispatched by hand, never in CI. The scripts they run are tested on what GitHub, Sandcastle and Claude Code give them:

- **`factorySandcastle.test.ts`** tests `factory/factorySandcastle.ts`, the one module that imports Sandcastle, on what it relies on that Sandcastle doesn't promise to keep: the agent's command, run through `sh -c` with a stand-in `claude`, as Sandcastle runs it, which throws if `claudeCode()` stops ending in `-p -`; and the outcome of what `run()` throws, inside effect's FiberFailure, made with the effect and error classes Sandcastle bundles; and how a run's own options, the files copied into the worktree and the install run in the sandbox before the agent, become `run()`'s, which only the adapter knows. A bump past the pinned 0.14.0 that changes either fails it. It pins too that no other script or test imports Sandcastle.
- **`factoryTicket.test.ts`** tests `factory/factoryTicket.ts`, the prompt for a ticket or a spec's ticket, on the ticket and its comments as GitHub's REST API gives them, and the check command the factory runs, which the prompt's rules block names.
- **`factoryDecisionLog.test.ts`** tests `factory/factoryDecisionLog.ts`, the decision-log entry `publish` comments on the spec for a ticket merged into `spec/<n>`, on the agent's reply. The prompts read the log back, so `factoryTicket.test.ts` and `factoryQuestion.test.ts` cover it too.
- **`factoryPullRequest.test.ts`** tests `factory/factoryPullRequest.ts`, the body of the PR the factory opens, on the agent's reply.
- **`factoryOutcome.test.ts`** tests `factory/factoryOutcome.ts`, how a build ended, on what the sandbox's run returned or threw and Claude Code's stream-json.
- **`factoryGate.test.ts`** tests `factory/factoryGate.ts`, what the gate makes of the issue a label or a dispatch names, on the issue as GitHub's GraphQL API gives it, the repo's open PRs as `gh pr list` gives them, and the run's event and hop. `factory/factoryAdmit.ts` does the I/O.
- **`factoryFrontier.test.ts`** tests `factory/factoryFrontier.ts`, what the factory does next on a spec, on the spec's sub-issues as GitHub's GraphQL API gives them and how many runs chained before this one.
- **`factorySpecPullRequest.test.ts`** tests `factory/factorySpecPullRequest.ts`, the title and body of a spec's PR to `main`, on the spec and its sub-issues as GitHub's REST API gives them.
- **`factorySpecMerged.test.ts`** tests `factory/factorySpecMerged.ts`, what the factory does once a PR closes, on the `pull_request_target` event's PR and the spec and its sub-issues as GitHub's REST API gives them.
- **`factoryTree.test.ts`** tests `factory/factoryTree.ts`, how the factory readies the tree it builds on and which required skills the runner lacks, on the runner's and the tree's checkouts.
- **`factoryConfig.test.ts`** tests `factory/factoryConfig.ts`, the config every script reads, on the workflow's env. The scripts' own tests cover the values flowing through.
- **`factoryQuestion.test.ts`** tests `factory/factoryQuestion.ts`, a question for the factory, on the comment that asks it, what the workflow fetched from GitHub's APIs, and the default branch's `git log`. **`factoryAsked.test.ts`** pins that `factory/factoryAsked.ts`, which the workflow runs before it installs anything, imports no package, through all it imports, and runs it as the `asked` step does, with the workflow's env, on a Conversation-tab event and on a relayed review comment.
- `factory/factoryTrust.ts`, whose words the factory believes, is tested through the prompts and the frontier.
- **`workflowPermissions.test.ts`** reads the workflow files: what `factoryTrust.ts`'s github-actions rule rests on. **`factorySetup.test.ts`** reads them too: that the factory's set up their own Node and dependencies, that what a job sets where it can't read `env`, and what the smoke test repeats, matches the config; and that the workflow names a label elsewhere only through it.
- **`smokeVerdict.test.ts`** tests `factory/smokeVerdict.ts`, the smoke test's checks, on Claude Code's stream-json, the agent's `<smoke-report>` and what changed on the host. **`smokeHost.test.ts`** tests `factory/smokeHost.ts`, whether a write reached the host and how to undo it, on what was at the target and its directory before the run and after. `factory/factorySmoke.ts` does the I/O.
- **`triagePlan.test.ts`** tests `factory/triagePlan.ts`, the check between the triage agent's plan and any write (ADR 0006), on a batch's issue numbers and the plan as the agent returns it. `factory/triageCheck.ts` runs it in the apply job, from the factory's own code at the workflow's commit.
- **`triageBatch.test.ts`** tests `factory/triageBatch.ts`, what the triage agent reads, on the repo's open issues, their events and the batch's comments as GitHub's REST API gives them, their last body edits as its GraphQL API does, the role of each who labelled or edited one, and the paths of `/triage`'s skill files. `factory/triageList.ts` does the I/O.
- **`triageApply.test.ts`** tests `factory/triageApply.ts`, the steps the apply job takes for an accepted plan's writes, on those writes as `checkPlan` returns them.

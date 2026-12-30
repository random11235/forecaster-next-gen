# The factory parks every build on `src/app/` coverage

A record, started on 2026-12-24, of two unrelated tickets parking on the same coverage failure in the factory, and of which `parked` and `ready-for-human` issues could run that day. Related: [forecast-page-look](forecast-page-look.md), [browser-check-flake](browser-check-flake.md), [mcp-prototype](mcp-prototype.md), [factory-mutation-tickets](factory-mutation-tickets.md), [factory-review](factory-review.md), [waiting-on-ralph](waiting-on-ralph.md), [retros](retros.md), [spec-641-build](spec-641-build.md), [index](index.md).

## Sources

- On 2026-12-24 Ralph asked which `parked` and `ready-for-human` issues could run. A read-only subagent answered that day from GitHub and from `main` at `random11235/forecaster-next-gen@26d97bc8`. Every finding below is that subagent's, as of 2026-12-24, unless it says otherwise.

## The parked issues

- Three open issues carried `parked` on 2026-12-24: [#645](https://github.com/random11235/forecaster-next-gen/issues/645), [#479](https://github.com/random11235/forecaster-next-gen/issues/479) and [#478](https://github.com/random11235/forecaster-next-gen/issues/478). None could run in the factory. (Superseded later on 2026-12-24 for [#479](https://github.com/random11235/forecaster-next-gen/issues/479) and [#478](https://github.com/random11235/forecaster-next-gen/issues/478): both were built by hand and lost `parked`. See "The two `.github/` tickets built by hand (2026-12-24)" below.)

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
  - [#623](https://github.com/random11235/forecaster-next-gen/issues/623): run `/prototype` locally. This one was inferred. (Superseded later on 2026-12-24: the prototype was built locally. See [mcp-prototype](mcp-prototype.md).)
- Twelve needed Ralph's decision: [#589](https://github.com/random11235/forecaster-next-gen/issues/589), [#536](https://github.com/random11235/forecaster-next-gen/issues/536), [#618](https://github.com/random11235/forecaster-next-gen/issues/618), [#481](https://github.com/random11235/forecaster-next-gen/issues/481), [#519](https://github.com/random11235/forecaster-next-gen/issues/519), [#579](https://github.com/random11235/forecaster-next-gen/issues/579), [#503](https://github.com/random11235/forecaster-next-gen/issues/503), [#431](https://github.com/random11235/forecaster-next-gen/issues/431), [#226](https://github.com/random11235/forecaster-next-gen/issues/226), [#28](https://github.com/random11235/forecaster-next-gen/issues/28), [#26](https://github.com/random11235/forecaster-next-gen/issues/26) and [#25](https://github.com/random11235/forecaster-next-gen/issues/25).

## Labels missing

- On 2026-12-24, [#624](https://github.com/random11235/forecaster-next-gen/issues/624) and [#474](https://github.com/random11235/forecaster-next-gen/issues/474) had no labels.
- [#626](https://github.com/random11235/forecaster-next-gen/issues/626), [#482](https://github.com/random11235/forecaster-next-gen/issues/482) and [#470](https://github.com/random11235/forecaster-next-gen/issues/470) had no triage label.
- (Superseded later on 2026-12-24: all five went through the factory's triage. See "The five idle issues triaged (2026-12-24)" below.)

## Left open on 2026-12-24

- Ralph had decided nothing on any of these when this page was written on 2026-12-24. (Superseded later on 2026-12-24 for [#479](https://github.com/random11235/forecaster-next-gen/issues/479) and [#478](https://github.com/random11235/forecaster-next-gen/issues/478): Ralph said to build them locally. See "The two `.github/` tickets built by hand (2026-12-24)" below.)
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
  - Whether `/var/tmp` qualified inside bwrap was unconfirmed on 2026-12-24. (Superseded later on 2026-12-24: the factory's build of the fix passed its own check, coverage included. See "The fix built by the factory (2026-12-24)" below.)
- A sturdier alternative: a `chmod` refusal through a seam, which touched `src/`.
- Not recommended: changing the sandbox's `/tmp`, or lowering the threshold.
- Friction recorded on 2026-12-24:
  - The factory's check uploaded no `coverage-folders` artifact, and `coverage:folders` printed only totals.
  - A test skipped by its environment dropped coverage with no message naming it.
  - `npm run worktree` refused a branch that already existed locally.
- Ralph had not chosen a fix when this section was written on 2026-12-24. (Superseded later on 2026-12-24: he said to have the factory build the `/var/tmp` fix. See "The fix built by the factory (2026-12-24)" below.)

## The two `.github/` tickets built by hand (2026-12-24)

- On 2026-12-24 Ralph said to start local builds of [#479](https://github.com/random11235/forecaster-next-gen/issues/479) and [#478](https://github.com/random11235/forecaster-next-gen/issues/478). Two subagents built them that day, in parallel worktrees. Every finding in this section is theirs, as of 2026-12-24, unless it says otherwise.
- [#478](https://github.com/random11235/forecaster-next-gen/issues/478) went up as [PR #662](https://github.com/random11235/forecaster-next-gen/pull/662) at 03:13 UTC. As of `random11235/forecaster-next-gen@930b43a6`:
  - Three added lines in the ask job of `factory.yml` fetched `pulls/<n>/reviews`.
  - A new `factory/factoryReview.ts` held `reviewSummaries`, which [#477](https://github.com/random11235/forecaster-next-gen/issues/477) could reuse.
  - `questionPrompt` rendered `## Review by @login (STATE)` between the conversation and the line comments.
  - It had no change file, because `factory/` was not the app.
  - The local `npm run check` and `coverage:folders` passed, and CI was green. It was not merged when this section was written on 2026-12-24. (Later on 2026-12-24 it was merged up to `main` and security-reviewed, and was still unmerged. See "PR #662 merged up and security-reviewed (2026-12-24)" below.) (Superseded later on 2026-12-24: Ralph merged it at 04:17 UTC. See "PR #664, PR #662 and the wiki merged (2026-12-24)" below.)
- [#479](https://github.com/random11235/forecaster-next-gen/issues/479) went up as [PR #663](https://github.com/random11235/forecaster-next-gen/pull/663) at 03:14 UTC. As of `random11235/forecaster-next-gen@8e9f402b`:
  - All 36 read-only `gh` calls in `factory.yml` went through `factory/ghRead.sh`: 3 tries, waiting 5s then 15s, on a 5xx or a network error only. Writes stayed bare.
  - Two tests for it sat in `factory/test/`.
  - It adopted two commits from a git bundle in the `ticket` artifact of the factory's second parked run, which had parked only for [#661](https://github.com/random11235/forecaster-next-gen/issues/661)'s cause.
  - It added one fix (`8e9f402b`): a `--jq` parse error ending "unexpected EOF" had been retried as a dropped connection.
  - `gate` and `triage-list` checked out before the sender check; `tell`, `start` and `park` gained `contents: read`; `gh run download` was wrapped too.
  - The local checks passed, and CI was green. It was not merged when this section was written on 2026-12-24. (Superseded later on 2026-12-24: Ralph merged it at 03:38 UTC. See "Merged (2026-12-24)" below.)
  - The workflow's shell had never run on that date, since factory runs used `main`'s copy of `factory.yml`. (Superseded later on 2026-12-24: it ran in full for the first time, and succeeded. See "The fix built by the factory (2026-12-24)" below.)
- The two PRs conflicted in the ask job's fetch step, as of `930b43a6` and `8e9f402b`. The second to merge had to wrap [PR #662](https://github.com/random11235/forecaster-next-gen/pull/662)'s new read in `ghRead.sh`. (Later on 2026-12-24: [PR #663](https://github.com/random11235/forecaster-next-gen/pull/663) merged first, and [PR #662](https://github.com/random11235/forecaster-next-gen/pull/662) was merged up with its read wrapped. See "PR #662 merged up and security-reviewed (2026-12-24)" below.)
- Labels on 2026-12-24: on both issues `parked` was removed and `in-progress` added. [#479](https://github.com/random11235/forecaster-next-gen/issues/479) kept `ready-for-human`.

### Facts for later

- As of 2026-12-24 the factory had never pushed its parked branches to the remote, but a parked run's `ticket` artifact could hold a git bundle of the work.
- With two build agents running at once on 2026-12-24 (load average 31), `npm run check` timed out twice in `lintBoundaries.layering.test.ts` and passed on a third run.
- The [#478](https://github.com/random11235/forecaster-next-gen/issues/478) agent also saw one first-run failure that it did not identify, which passed on a rerun. Inferred, not proven: the same cause.
- `toSorted` failed the typecheck's lib target on 2026-12-24; `930b43a6` sorted without it.

### Lesson for the EA (2026-12-24)

- Running two full builds in parallel on this machine made the test suite time out. Stagger them, or expect reruns.

## Merged (2026-12-24)

- On 2026-12-24 at 03:38 UTC Ralph merged [PR #663](https://github.com/random11235/forecaster-next-gen/pull/663), as `random11235/forecaster-next-gen@78ed36c7`.
- He merged the wiki's [PR #659](https://github.com/random11235/forecaster-next-gen/pull/659) the same day, at 03:35 UTC.

## The fix built by the factory (2026-12-24)

- On 2026-12-24 Ralph said to have the factory build the `/var/tmp` fix for [#661](https://github.com/random11235/forecaster-next-gen/issues/661). The EA posted a brief on it, [the brief comment](https://github.com/random11235/forecaster-next-gen/issues/661#issuecomment-8019216523), and labelled it `ready-for-agent`.
- The first run, [run 51501460268](https://github.com/random11235/forecaster-next-gen/actions/runs/51501460268):
  - The build and the check passed, `coverage:folders` included. That confirmed the diagnosis, which until then had not been run inside bwrap.
  - Its `publish` job failed: "refusing to allow a GitHub App to create or update workflow `.github/workflows/factory.yml` without `workflows` permission".
  - The cause: the build was made on `random11235/forecaster-next-gen@26d97bc8`, and [PR #663](https://github.com/random11235/forecaster-next-gen/pull/663) merged during it (`78ed36c7`), so the branch's `factory.yml` differed from `main`'s.
  - The ticket parked.
- The EA relabelled it the same day. The second run, [run 51502881438](https://github.com/random11235/forecaster-next-gen/actions/runs/51502881438), started at 03:43 UTC:
  - It succeeded on [PR #663](https://github.com/random11235/forecaster-next-gen/pull/663)'s rewritten workflow, which was that workflow's first full run.
  - It opened [PR #664](https://github.com/random11235/forecaster-next-gen/pull/664) from `agent/661-51502881438`: one file, `test/app/recordingBroken.test.ts`, +21/−20, head `841b6882`.
  - [PR #664](https://github.com/random11235/forecaster-next-gen/pull/664) was not merged when this section was written on 2026-12-24. [#661](https://github.com/random11235/forecaster-next-gen/issues/661) carried `bug` and `in-progress`. (Superseded later on 2026-12-24: Ralph merged it at 04:16 UTC, and [#661](https://github.com/random11235/forecaster-next-gen/issues/661) closed with it. See "PR #664, PR #662 and the wiki merged (2026-12-24)" below.)
- So, when this section was written on 2026-12-24, `main` did not hold the fix, and a factory build from `main` would still have parked on `coverage:folders`. (Superseded later on 2026-12-24: `main` held the fix from `random11235/forecaster-next-gen@f174a51e`. See "PR #664, PR #662 and the wiki merged (2026-12-24)" below.)

### Lesson: a workflow merge during a factory build (2026-12-24)

- A factory build in flight when a PR changing `.github/workflows/` merges will park at the push: its branch holds the old workflow file, and the factory's token may not push a change to one.
- Hold such merges until the builds in flight finish, or relabel the parked ticket afterwards.
- This was not written into `docs/agents/factory.md` on 2026-12-24.

## PR #662 merged up and security-reviewed (2026-12-24)

- On 2026-12-24, after [PR #663](https://github.com/random11235/forecaster-next-gen/pull/663) merged, a subagent merged `main` into [PR #662](https://github.com/random11235/forecaster-next-gen/pull/662) as `random11235/forecaster-next-gen@d2b941a3` (03:46 UTC), wrapping its new reviews fetch in `"$GH_READ"`. CI was green on it.
- A security review of it the same day found it safe to merge: 0 high, 0 medium, 5 low. The reviewer did not run the tests. Its findings, as of `d2b941a3`:
  - `reviewSummaries` kept only reviews whose `user.type === 'User'`, with an author association of OWNER, MEMBER or COLLABORATOR, and a non-empty body.
  - Two lows the PR introduced:
    - No null guard on a review's `user`, at `factory/factoryReview.ts:25`. Whether GitHub returns null there was unconfirmed.
    - Reviews sat mid-list in the prompt, so they pushed out older comments when the prompt was over its cap.
  - Three lows that were there before it:
    - A fork PR's `title` and `headRefName` reached the prompt unfiltered, at `factory/factoryQuestion.ts:106`.
    - `factory/test/workflowPermissions.test.ts` had no pin for `factoryJob('ask')`.
    - A collaborator's body could forge the prompt's headings. Collaborators were trusted, per ADR 0005.
- [PR #662](https://github.com/random11235/forecaster-next-gen/pull/662) was not merged when this section was written on 2026-12-24. (Superseded later on 2026-12-24: Ralph merged it at 04:17 UTC. See "PR #664, PR #662 and the wiki merged (2026-12-24)" below.)

## The five idle issues triaged (2026-12-24)

- On 2026-12-24 Ralph said to add `needs-triage` to the five idle issues listed under "Labels missing" above. The EA did, and the factory's triage gave:
  - [#624](https://github.com/random11235/forecaster-next-gen/issues/624): `ready-for-human`, because its first criterion is a CI job under `.github/`.
  - [#626](https://github.com/random11235/forecaster-next-gen/issues/626) and [#470](https://github.com/random11235/forecaster-next-gen/issues/470): `ready-for-human`, as spec-sized.
  - [#482](https://github.com/random11235/forecaster-next-gen/issues/482): `ready-for-human`, because it would widen what the `PROJECT_PAT` secret is used for.
  - [#474](https://github.com/random11235/forecaster-next-gen/issues/474): `ready-for-agent`.
- The factory started building [#474](https://github.com/random11235/forecaster-next-gen/issues/474) at once, in [run 51504319601](https://github.com/random11235/forecaster-next-gen/actions/runs/51504319601) (03:53 UTC), from a `main` that did not yet hold [PR #664](https://github.com/random11235/forecaster-next-gen/pull/664)'s fix. Inferred from "The coverage failure" above, not seen: that build would park on `coverage:folders`. It was still running when this section was written. (Superseded later on 2026-12-24: that build did not reach the check. Its agent died after 16 minutes with exit 137, and a retry timed out. See [factory-mutation-tickets](factory-mutation-tickets.md).)
- Three of the five label events' runs were cancelled as the batch collapsed.

## PR #664, PR #662 and the wiki merged (2026-12-24)

- On 2026-12-24 Ralph merged three PRs:
  - [PR #664](https://github.com/random11235/forecaster-next-gen/pull/664) at 04:16 UTC, as `random11235/forecaster-next-gen@f174a51e`.
  - [PR #662](https://github.com/random11235/forecaster-next-gen/pull/662) at 04:17 UTC, as `random11235/forecaster-next-gen@73d7be0a`.
  - The wiki's [PR #665](https://github.com/random11235/forecaster-next-gen/pull/665) at 04:17 UTC, as `random11235/forecaster-next-gen@dcac4d5a`.
- [#661](https://github.com/random11235/forecaster-next-gen/issues/661), [#478](https://github.com/random11235/forecaster-next-gen/issues/478) and [#479](https://github.com/random11235/forecaster-next-gen/issues/479) closed with them that day.
- The order was the one the EA had advised on 2026-12-24: [PR #664](https://github.com/random11235/forecaster-next-gen/pull/664) first, then [PR #662](https://github.com/random11235/forecaster-next-gen/pull/662) while no factory build ran, then the wiki. The reason for the middle step was the lesson above: [PR #662](https://github.com/random11235/forecaster-next-gen/pull/662) changed `factory.yml`, and a workflow merge parks a factory build in flight.
- From `f174a51e` on, `main` held the coverage fix.
- Neither of the factory's two builds of [#474](https://github.com/random11235/forecaster-next-gen/issues/474) on 2026-12-24 reached the check, so neither exercised the fix. When this section was written on 2026-12-24, [#661](https://github.com/random11235/forecaster-next-gen/issues/661)'s own build (the two runs under "The fix built by the factory (2026-12-24)" above) remained the fix's only proof inside the sandbox. See [factory-mutation-tickets](factory-mutation-tickets.md).

## The seam between the factory and the rest of the code (2026-12-24)

- On 2026-12-24, after the merges, Ralph asked whether the seam between the factory and the rest of the code was conserved. The EA checked that day at `random11235/forecaster-next-gen@dcac4d5a`:
  - `npm run lint:boundaries` found no violations, over 719 modules.
  - [PR #662](https://github.com/random11235/forecaster-next-gen/pull/662) and [PR #663](https://github.com/random11235/forecaster-next-gen/pull/663) had touched only `factory/`, `factory.yml` and docs.
  - Nothing in `src`, `scripts` or `test` imported `factory/`.
- The soft spot the EA named: [PR #664](https://github.com/random11235/forecaster-next-gen/pull/664) had changed an app test, `test/app/recordingBroken.test.ts`, with a comment naming the factory's sandbox `/tmp`. That coupled the app's tests to the factory in knowledge, not in imports, so no boundary check would see it.

## Local branches deleted (2026-12-24)

- On 2026-12-24 the EA deleted 23 local branches that were merged into `origin/main`, with `git branch -d`, on Ralph's yes.
- 27 unmerged local branches were left in place that day.

## The month's record reviewed (2026-12-24)

- On 2026-12-24 a read-only subagent reviewed the factory's record from 2026-11-25 to 2026-12-24. It counted this page's two coverage parks among 6 check failures in 38 parks, and measured about 17 hours from the coverage park to its diagnosis. See [factory-review](factory-review.md).

## #645 still parked after the fix (2026-12-29)

- On 2026-12-29 [#645](https://github.com/random11235/forecaster-next-gen/issues/645) still carried `parked`, as the factory had left it on 2026-12-23 at 10:11 UTC. [PR #664](https://github.com/random11235/forecaster-next-gen/pull/664) had fixed the park's recorded cause on 2026-12-24, and nobody had taken the label off since.
- Spec [#641](https://github.com/random11235/forecaster-next-gen/issues/641) and its other six tickets, [#646](https://github.com/random11235/forecaster-next-gen/issues/646) to [#651](https://github.com/random11235/forecaster-next-gen/issues/651), stood behind it, open and unbuilt that day.
- The EA put the restart to Ralph on 2026-12-29 as one of nine items. He had not decided when this was written. See [waiting-on-ralph](waiting-on-ralph.md) and [retros](retros.md).
- (Superseded later on 2026-12-29: Ralph said "restart spec 641" at 05:24 UTC. The EA took `parked` off [#645](https://github.com/random11235/forecaster-next-gen/issues/645) and labelled [#641](https://github.com/random11235/forecaster-next-gen/issues/641) `ready-for-agent`, and [run 52456200093](https://github.com/random11235/forecaster-next-gen/actions/runs/52456200093) built [#645](https://github.com/random11235/forecaster-next-gen/issues/645) from `main` at `random11235/forecaster-next-gen@f5a9503e`, which held [PR #664](https://github.com/random11235/forecaster-next-gen/pull/664)'s fix. Its check passed. That fits the park's recorded cause and does not prove it, as the logs of the run that parked on 2026-12-23 were never read. The other six tickets followed with no park, and the spec merged on 2026-12-30. See [spec-641-build](spec-641-build.md).)

## Labels (2026-12-29)

- On 2026-12-29 the session opened on open issues that carried no triage label. On Ralph's yes, the EA applied `ready-for-human` to seven at 03:26 UTC:
  - [#639](https://github.com/random11235/forecaster-next-gen/issues/639) and [#660](https://github.com/random11235/forecaster-next-gen/issues/660).
  - [#668](https://github.com/random11235/forecaster-next-gen/issues/668), [#669](https://github.com/random11235/forecaster-next-gen/issues/669), [#670](https://github.com/random11235/forecaster-next-gen/issues/670), [#671](https://github.com/random11235/forecaster-next-gen/issues/671) and [#672](https://github.com/random11235/forecaster-next-gen/issues/672), the five from [factory-review](factory-review.md).
- Seven were left with no triage label that day, since a spec's label starts its chain:
  - Spec [#666](https://github.com/random11235/forecaster-next-gen/issues/666), which had no tickets.
  - [#646](https://github.com/random11235/forecaster-next-gen/issues/646) to [#651](https://github.com/random11235/forecaster-next-gen/issues/651), the tickets of spec [#641](https://github.com/random11235/forecaster-next-gen/issues/641) behind the parked [#645](https://github.com/random11235/forecaster-next-gen/issues/645).
- (Superseded on 2026-12-30: [#646](https://github.com/random11235/forecaster-next-gen/issues/646) to [#651](https://github.com/random11235/forecaster-next-gen/issues/651) were built by the spec's chain on 2026-12-29 and closed with it on 2026-12-30. Spec [#666](https://github.com/random11235/forecaster-next-gen/issues/666) still had no triage label and no tickets that day.)

## Two builds side by side, one full check each (2026-12-30)

- The lesson under "The two `.github/` tickets built by hand (2026-12-24)" was that two full builds in parallel made the test suite time out.
- On 2026-12-30 two subagents built side by side, for [PR #680](https://github.com/random11235/forecaster-next-gen/pull/680) and for the fix on [PR #678](https://github.com/random11235/forecaster-next-gen/pull/678). Each was told to run the full check once, at the push, through the pre-push hook. Both passed first time.
- Not shown: that the single run each made the difference. The machine's load was not read on 2026-12-30.

## For the next session

If another ticket parks on `coverage:folders`, add the date, the issue, the folder and both percentages to "The coverage failure" above, and say whether the build ran from `main` and whether `main` held [PR #664](https://github.com/random11235/forecaster-next-gen/pull/664)'s fix (`random11235/forecaster-next-gen@f174a51e`, merged on 2026-12-24).

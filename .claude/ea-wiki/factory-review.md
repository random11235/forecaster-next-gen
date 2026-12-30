# The factory's first month reviewed

A record, started on 2026-12-24, of a review of the factory's record from 2026-11-25 to 2026-12-24: how many builds succeeded, why the rest parked, and the changes the review proposed. Related: [factory-coverage-parks](factory-coverage-parks.md), [factory-mutation-tickets](factory-mutation-tickets.md), [retros](retros.md), [waiting-on-ralph](waiting-on-ralph.md), [board-auto-close](board-auto-close.md), [factory-timeout-park](factory-timeout-park.md), [index](index.md).

## Sources

- A read-only subagent reviewed the factory's record on 2026-12-24, covering 2026-11-25 to 2026-12-24. Every figure, judgement and proposal below is that subagent's, as reported on 2026-12-24, unless it says otherwise.
- "Verified" below means the subagent verified it from GitHub that day. What it did not verify is under "Not verified by the review".

## The figures, verified from GitHub (2026-12-24)

### Builds

- 129 builds started: 90 succeeded (70%), 38 parked and 1 was unknown.
- 104 distinct tickets were built, and 76 of them never parked.

| Week of the period | Succeeded | Started |
| --- | --- | --- |
| 1 | 22 | 35 |
| 2 | 22 | 27 |
| 3 | 11 | 14 |
| 4 | 26 | 37 |
| 5 | 9 | 16 |

### Single tickets

- 38 PRs: 37 merged and 1 was closed as superseded.
- Of the 37 merged: 28 merged untouched, 6 needed only a merge of `main`, and 3 needed human commits.
- The median from start to PR was 10 minutes, and from open to merge 59 minutes.

### Spec chains

- 52 tickets merged into a spec branch, at a median of 18 minutes.
- Of 5 chain-built spec PRs, 2 merged untouched. [PR #621](https://github.com/random11235/forecaster-next-gen/pull/621) took 18 commits after opening, and [PR #653](https://github.com/random11235/forecaster-next-gen/pull/653) was split by hand, as [forecast-page-look](forecast-page-look.md) records.

### Usage

- 61 usage records since 2026-12-08: 3.4M output tokens and 505M cache-read tokens. The median build used 47k output tokens.

## The 38 parks by cause (2026-12-24)

| Cause | Parks | Detail |
| --- | --- | --- |
| Setup failed before the agent ran | 10 | 3 on day one; 7 from 2026-12-15 to 2026-12-17, from a failed skills restore |
| Commits changed `.github/` | 9 | 7 tickets; [#478](https://github.com/random11235/forecaster-next-gen/issues/478) three times |
| Check failed | 6 | 2 the sandbox's skipped test ([factory-coverage-parks](factory-coverage-parks.md)); 1 a test in [#602](https://github.com/random11235/forecaster-next-gen/issues/602) that looked flaky; 3 probably the ticket's own |
| Push failed | 3 | 2 on day one; 1 from `main` moving |
| Cancelled | 3 | Cause unknown; all 5 to 7 minutes in |
| Usage limit | 2 | |
| `.claude/settings.json` left in the branch | 2 | |
| Exit 137 | 1 | [factory-mutation-tickets](factory-mutation-tickets.md) |
| 70-minute timeout | 1 | [factory-mutation-tickets](factory-mutation-tickets.md) |
| No commit | 1 | |

- The reviewer's tally: at most 5 of the 38 were the agent failing the ticket, about 20 were the environment, and 11 were tickets that should never have been labelled.

## What the review judged had worked (2026-12-24)

- The workflow doing every write, and the check running before the PR.
- Parking with a reason: all 38 parks could be classified from their comments alone.
- Small single tickets.
- The decision log and the chain.

## Recurring classes, with the one change proposed for each (2026-12-24)

In the review's order of payoff:

1. **Triage admitted what the factory could not build** (11 parks). Proposed: refuse at the gate tickets naming `.github/` or mutation work, and rebuilds of a ticket parked for `.github/`.
2. **Check failures said nothing useful** (6 parks). The coverage one took about 17 hours from park to diagnosis. Proposed: put the failing step, the failed and skipped tests and the coverage delta in the park comment.
3. **The sandbox differed from CI.** Proposed: have `factory-smoke.yml` run the check command on `main` in the sandbox, on a schedule and after workflow changes, failing on any skipped test.
4. **Workflow failures were silent.** 74 `pull_request_target` runs ended `startup_failure` from 2026-12-02 to 2026-12-21, so the `close` job never ran for [PR #469](https://github.com/random11235/forecaster-next-gen/pull/469), [PR #549](https://github.com/random11235/forecaster-next-gen/pull/549), [PR #564](https://github.com/random11235/forecaster-next-gen/pull/564) and [PR #586](https://github.com/random11235/forecaster-next-gen/pull/586). Proposed: alert on any factory run that ended neither success nor skipped.
5. **Builds in flight against a moving `main`** (1 park). Too rare to act on yet.
6. **Spec tickets closed under the owner's account** about a minute after merging into the spec branch ([#632](https://github.com/random11235/forecaster-next-gen/issues/632), [#602](https://github.com/random11235/forecaster-next-gen/issues/602), [#574](https://github.com/random11235/forecaster-next-gen/issues/574) and [#461](https://github.com/random11235/forecaster-next-gen/issues/461)), against `docs/agents/factory.md`. Cause not found.

## Complexity (2026-12-24)

- As the review counted on 2026-12-24: 1,657 lines of workflow in 17 jobs, about 3,200 lines of scripts and 3,800 of tests, and 63 commits to `factory.yml` in a month. The review named no commit for these counts.
- Safeguards never seen in any park: the budget stop, the idle timeout, uncommitted changes, a tampered bundle, an ambiguous push and the hop cap.
- The core section of `docs/agents/factory.md` was one very long paragraph in a 19 KB file.

## Not verified by the review (2026-12-24)

- Why the startup failures began, which was after [PR #427](https://github.com/random11235/forecaster-next-gen/pull/427) merged, or why they stopped.
- What closed the spec tickets.
- Why 3 builds were cancelled.
- Human minutes and dollar cost, which were not recorded anywhere.
- [#474](https://github.com/random11235/forecaster-next-gen/issues/474)'s logs: the review read its park comments only. The EA's own reading of the first run's log is in [factory-mutation-tickets](factory-mutation-tickets.md).

## Left open on 2026-12-24

- Ralph had decided nothing on any of these proposals when this was written on 2026-12-24. (Superseded on 2026-12-29: five of the six had been raised as issues on 2026-12-24. See "Raised as issues" below.)

## Raised as issues (2026-12-29)

- On 2026-12-29 the EA found five issues, each opening by citing this review and each raised on 2026-12-24 at 06:28 UTC:

| Proposal | Issue |
| --- | --- |
| 1 | [#668](https://github.com/random11235/forecaster-next-gen/issues/668) |
| 2 | [#669](https://github.com/random11235/forecaster-next-gen/issues/669) |
| 3 | [#670](https://github.com/random11235/forecaster-next-gen/issues/670) |
| 4 | [#671](https://github.com/random11235/forecaster-next-gen/issues/671) |
| 6 | [#672](https://github.com/random11235/forecaster-next-gen/issues/672) |

- The wiki's branch of 2026-12-24 predated them: its commit, `random11235/forecaster-next-gen@c50d98af`, was made at 06:21 UTC that day. So this page said nothing of them until 2026-12-29.
- Who decided to raise them was not verified on 2026-12-29. GitHub showed the owner's account as their author, as it does for an agent's work too.
- Proposal 5 had no issue on 2026-12-29, as the review had judged it too rare to act on.
- On 2026-12-29, on Ralph's yes, the EA labelled all five `ready-for-human`. See "Labels (2026-12-29)" in [factory-coverage-parks](factory-coverage-parks.md).
- On 2026-12-29 a survey named a cause for proposal 6, which this review had not found: the project board's "Auto-close issue" workflow. See [waiting-on-ralph](waiting-on-ralph.md).
- Ralph had decided on none of the five issues when this was written on 2026-12-29.
- (Superseded later on 2026-12-29 for proposal 6: Ralph turned the board's "Auto-close issue" workflow off, and the EA reopened four of the eight tickets the diagnosis on [#672](https://github.com/random11235/forecaster-next-gen/issues/672) named. [#672](https://github.com/random11235/forecaster-next-gen/issues/672) itself was still open on 2026-12-30. See [board-auto-close](board-auto-close.md).)

## A park this review's classes did not hold (2026-12-30)

- On 2026-12-30 the factory parked [#684](https://github.com/random11235/forecaster-next-gen/issues/684) after its agent had finished and committed: the agent step reached its 70-minute limit half a second later, and the commits were never bundled. The park comment blamed bundling or uploading.
- This review counted one 70-minute timeout in the month, an agent that had not finished, and judged that all 38 parks could be classified from their comments alone. The park of 2026-12-30 could not. [factory-timeout-park](factory-timeout-park.md) records it, and the factory ticket the EA offered Ralph, undecided at 03:24 UTC that day.

## For the next session

If Ralph takes up a proposal, add the date, the proposal's number above and the issue or PR to "Raised as issues".

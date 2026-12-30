# Spec #641 restarted, built without a park and merged

A record, started on 2026-12-30, of the factory building spec [#641](https://github.com/random11235/forecaster-next-gen/issues/641) (nothing on the screen moves unless the EM moved it) on 2026-12-29, the review of its PR, the fix made by hand, the merge and release on 2026-12-30, and the price chip fault found on the way, with the PR the factory opened for it. Related: [factory-coverage-parks](factory-coverage-parks.md), [retros](retros.md), [board-auto-close](board-auto-close.md), [browser-check-flake](browser-check-flake.md), [watching-long-runs](watching-long-runs.md), [waiting-on-ralph](waiting-on-ralph.md), [handoff-2026-12-30](handoff-2026-12-30.md), [index](index.md).

## Sources

- GitHub's state of each issue, PR and run, and their label events, as read with `gh` on 2026-12-30 between 01:39 and 01:46 UTC.
- The body of [PR #678](https://github.com/random11235/forecaster-next-gen/pull/678), which holds the factory's review and the account of the fix. This page gives them in brief and does not copy them.
- The EA's session `5d0b3d65-220a-4de3-a913-3f788c0bf530`, which ran from 2026-12-29 into 2026-12-30. Ralph's words below are from its log.

## The restart (2026-12-29)

- On 2026-12-29 at 05:24 UTC Ralph said "restart spec 641". It was item 2 of the nine in [waiting-on-ralph](waiting-on-ralph.md).
- The EA took `parked` off [#645](https://github.com/random11235/forecaster-next-gen/issues/645) at 05:24:38 UTC and labelled [#641](https://github.com/random11235/forecaster-next-gen/issues/641) `ready-for-agent` at 05:24:40. The factory started [run 52456200093](https://github.com/random11235/forecaster-next-gen/actions/runs/52456200093) at 05:24:42.
- The EA told Ralph that day that the park's cause was inferred: nobody had read the logs of the run that parked [#645](https://github.com/random11235/forecaster-next-gen/issues/645) on 2026-12-23. The build below passed the check that had failed, which fits the cause [factory-coverage-parks](factory-coverage-parks.md) records and does not prove it.

## The chain (2026-12-29)

- The factory built all seven tickets on `spec/641` with no park, each run starting as the last ended. The ticket beside each run is by the chain's order, as [PR #678](https://github.com/random11235/forecaster-next-gen/pull/678)'s table gives it; the runs' titles do not name their tickets.

| Run | Ticket | Started (UTC) | Ended (UTC) |
| --- | --- | --- | --- |
| [run 52456200093](https://github.com/random11235/forecaster-next-gen/actions/runs/52456200093) | [#645](https://github.com/random11235/forecaster-next-gen/issues/645) | 05:24 | 06:17 |
| [run 52463067011](https://github.com/random11235/forecaster-next-gen/actions/runs/52463067011) | [#646](https://github.com/random11235/forecaster-next-gen/issues/646) | 06:17 | 07:10 |
| [run 52470460608](https://github.com/random11235/forecaster-next-gen/actions/runs/52470460608) | [#647](https://github.com/random11235/forecaster-next-gen/issues/647) | 07:10 | 08:28 |
| [run 52481764676](https://github.com/random11235/forecaster-next-gen/actions/runs/52481764676) | [#648](https://github.com/random11235/forecaster-next-gen/issues/648) | 08:28 | 08:54 |
| [run 52485758913](https://github.com/random11235/forecaster-next-gen/actions/runs/52485758913) | [#649](https://github.com/random11235/forecaster-next-gen/issues/649) | 08:53 | 09:28 |
| [run 52491285698](https://github.com/random11235/forecaster-next-gen/actions/runs/52491285698) | [#650](https://github.com/random11235/forecaster-next-gen/issues/650) | 09:28 | 09:57 |
| [run 52496060284](https://github.com/random11235/forecaster-next-gen/actions/runs/52496060284) | [#651](https://github.com/random11235/forecaster-next-gen/issues/651) | 09:57 | 11:05 |
| [run 52507060428](https://github.com/random11235/forecaster-next-gen/actions/runs/52507060428) | The whole-spec review | 11:05 | 11:09 |

- **The third run sat queued.** [Run 52470460608](https://github.com/random11235/forecaster-next-gen/actions/runs/52470460608) was created at 07:10:27 UTC and its first job started at 07:47:52. The cause was not found. Ruled out by the EA that day: Actions minutes, as the repo is public; the workflow's concurrency group; a GitHub incident.
- [#645](https://github.com/random11235/forecaster-next-gen/issues/645) stayed open after it merged into `spec/641`, and closed only with the spec on 2026-12-30. See [board-auto-close](board-auto-close.md).
- The factory left `in-progress` on [#645](https://github.com/random11235/forecaster-next-gen/issues/645) from 05:25 UTC on 2026-12-29 until 01:29:58 UTC on 2026-12-30, the whole time the other six were built. See [watching-long-runs](watching-long-runs.md).
- [Run 52507060428](https://github.com/random11235/forecaster-next-gen/actions/runs/52507060428) was the whole-spec review that [retros](retros.md) calls fix 1 ([PR #652](https://github.com/random11235/forecaster-next-gen/pull/652)). On 2026-12-29 that page said it had not been checked whether the review had run on a real spec; this was a run on one.

## PR #678 and its review (2026-12-29)

- The factory opened [PR #678](https://github.com/random11235/forecaster-next-gen/pull/678) at 11:08:50 UTC on 2026-12-29, from `spec/641` at `random11235/forecaster-next-gen@66a0315c`.
- Its body carries the review's three findings "between tickets" and no security finding.
- CI's first attempt on it, [run 52507694278](https://github.com/random11235/forecaster-next-gen/actions/runs/52507694278), failed in the `browser` job at 11:09 UTC. See [browser-check-flake](browser-check-flake.md). The job was rerun at 11:21 UTC and passed at 11:28.
- A read-only subagent assessed the PR for the EA that day:
  - The `browser` failure was the known flake, not the spec's work.
  - Finding 1 was confirmed in code: a save in place reopened every `details.reads-differently` in the section, where the EM had opened one.
  - Findings 2a, 2b and 3 were confirmed and judged not blocking: Cadence's note that the typed counts were cleared, Agent setups' refusals, and a doc that said "lists" where one list was left.

## The fix made by hand (2026-12-30)

- On 2026-12-30 at 00:55 UTC Ralph said "yes to both, fix finding 1 and raise the mutants bug". The second half is in [static-mutants-run](static-mutants-run.md).
- A subagent fixed finding 1 test-first and reworded principle 5, as one commit, `random11235/forecaster-next-gen@208e8872`, made at 00:59 UTC:
  - Each price's chip carried `data-kind`, and the script told a section's `details` apart by class and kind (`src/app/lib/agentSetupsPrices.ts`, `src/app/inputsScript.ts`).
  - Principle 5 in `docs/design/frontend-essentials-decisions.md` named findings 2a and 2b as two moves the movement check did not yet cover. Neither was changed, and no issue was raised for either by 2026-12-30.
  - Finding 3's doc said the one list.
- The commit's message and the PR's body date Ralph's approval 2026-12-29. The session's log has it at 00:55 UTC on 2026-12-30.
- CI passed on `208e8872` in [run 52650695154](https://github.com/random11235/forecaster-next-gen/actions/runs/52650695154).

## Merged and released (2026-12-30)

- Ralph merged [PR #678](https://github.com/random11235/forecaster-next-gen/pull/678) on 2026-12-30 at 01:29 UTC, as `random11235/forecaster-next-gen@a4092c1c`. CI on `main` passed on it in [run 52654942976](https://github.com/random11235/forecaster-next-gen/actions/runs/52654942976).
- The factory closed [#645](https://github.com/random11235/forecaster-next-gen/issues/645) to [#651](https://github.com/random11235/forecaster-next-gen/issues/651) and then [#641](https://github.com/random11235/forecaster-next-gen/issues/641) between 01:29:59 and 01:30:17 UTC.
- Version 6.4.0 was released at 01:36 UTC, as `random11235/forecaster-next-gen@8d524d55`. It was the first release since v6.3.0 of 2026-12-24.
- This settled fix 6 of the retro of 2026-12-23, the jitter check. See [retros](retros.md).

## The price chip: #681 (2026-12-30)

- The subagent fixing finding 1 noticed two faults on Agent setups at a 1280 px window: a chip's label clipped, and its panel running off the right edge.
- On 2026-12-30 at 01:01 UTC Ralph said "raise the clipped price chip as an issue", then "and set the bug ticket into the factory for a fix".
- A subagent raised [#681](https://github.com/random11235/forecaster-next-gen/issues/681) at 01:03 UTC, labelled `bug` and `ready-for-human`. Its body holds the measurements: the panel's overflow was on `main` (measured at `random11235/forecaster-next-gen@e3b857a9`), and the clipped label only on `spec/641` (read from the CSS at `random11235/forecaster-next-gen@208e8872`, not run).
- The EA held `ready-for-agent` until [PR #678](https://github.com/random11235/forecaster-next-gen/pull/678) merged, so that the factory would build from a `main` that held both faults. It applied the label at 01:38:09 UTC, after version 6.4.0.
- The factory started [run 52656142164](https://github.com/random11235/forecaster-next-gen/actions/runs/52656142164) at 01:38:11 UTC, from `main` at `random11235/forecaster-next-gen@8d524d55`. At 01:46 UTC on 2026-12-30, when this was written, its `build` job was in progress, [#681](https://github.com/random11235/forecaster-next-gen/issues/681) carried `in-progress`, and no PR was open for it. (Superseded later on 2026-12-30: the run ended in success at 01:58 UTC and opened [PR #683](https://github.com/random11235/forecaster-next-gen/pull/683); see the bullets below.)
- [Run 52656142164](https://github.com/random11235/forecaster-next-gen/actions/runs/52656142164) ended in success on 2026-12-30 at 01:58:32 UTC with no park: its `build` job ran from 01:38 to 01:54 and its `check` job from 01:54 to 01:58. Its `review` job was skipped, as the ticket was not a spec.
- The factory opened [PR #683](https://github.com/random11235/forecaster-next-gen/pull/683) at 01:58:29 UTC, from the branch `agent/681-52656142164`. As read at 02:06 UTC on 2026-12-30:
  - **State:** open, not a draft, not merged, and mergeable with no conflict, at `random11235/forecaster-next-gen@a47dd075`. [#681](https://github.com/random11235/forecaster-next-gen/issues/681) was open and still carried `in-progress`.
  - **CI:** green in [run 52658907506](https://github.com/random11235/forecaster-next-gen/actions/runs/52658907506). `check` passed at 02:03 UTC, `browser` at 02:05 on its first attempt, and the four mutation parts and their merge by 02:01.
  - **Review:** the body's "Left from review" section holds four items, none of them fixed in the PR. Two bear on the change: the panel in Prices always opens leftward, by CSS, where the tooltip flips only when it would cross the edge, which the PR leaves to Ralph as a design call; and no automated check asserts that the label is whole or the panel inside the window, which rests on the screenshots and the measured positions. The other two are the demo files' names and the chip's markup written by hand in three places, which the PR calls pre-existing.
  - **Demos:** four screenshots, before and after at 1280 px and at 800 px, and a table of measured positions at three widths.
- Nobody had assessed [PR #683](https://github.com/random11235/forecaster-next-gen/pull/683) for the EA at 02:06 UTC on 2026-12-30, and Ralph had not been told of it. (Superseded later on 2026-12-30: the EA told him of it at 02:08 UTC, and he merged it at 02:19; see the next section.)

## PR #683 merged, and version 6.5.0 (2026-12-30)

- Ralph merged [PR #683](https://github.com/random11235/forecaster-next-gen/pull/683) on 2026-12-30 at 02:19:14 UTC, as `random11235/forecaster-next-gen@ee28a2ad`. [#681](https://github.com/random11235/forecaster-next-gen/issues/681) closed at 02:19:15.
- Nobody had assessed it for the EA. At 02:08 UTC the EA had told Ralph that it was open and green, that one of its four "Left from review" items was a design call of his (the panel in Prices always opens leftward), and that nobody had assessed it. The session's log shows no answer from him on the design call. So the four items stood as the PR's body left them, none taken up by 03:24 UTC.
- CI on `main` passed on the merge in [run 52661811181](https://github.com/random11235/forecaster-next-gen/actions/runs/52661811181). Its `release` job committed version 6.5.0 at 02:36 UTC, as `random11235/forecaster-next-gen@b12f30e4`, and the release was published at 02:45. It was a minor version: the PR carried `changes/681.md` and four demo screenshots.
- At 02:31 UTC Ralph told the EA "merged 682". It was [PR #683](https://github.com/random11235/forecaster-next-gen/pull/683) that had merged; [PR #682](https://github.com/random11235/forecaster-next-gen/pull/682), the wiki, was still open, its `check` and `browser` jobs waiting for a runner. By the EA's account at 02:41 UTC the queue was the twelve parts of the static-mutants proof holding runners; see [static-mutants-run](static-mutants-run.md). He merged [PR #682](https://github.com/random11235/forecaster-next-gen/pull/682) at 03:14 UTC.

## For the next session

- Read [run 52656142164](https://github.com/random11235/forecaster-next-gen/actions/runs/52656142164)'s result and add it under "The price chip", dated: the PR it opened, or the park and its cause. (Superseded later on 2026-12-30: done; it opened [PR #683](https://github.com/random11235/forecaster-next-gen/pull/683).)
- Assess [PR #683](https://github.com/random11235/forecaster-next-gen/pull/683), the "Left from review" design call first, and put it to Ralph to merge. Add the assessment and the merge under "The price chip", dated. (Superseded on 2026-12-30: he merged it unassessed; see "PR #683 merged, and version 6.5.0".)
- The four "Left from review" items of [PR #683](https://github.com/random11235/forecaster-next-gen/pull/683) had no issue on 2026-12-30. If Ralph takes one up, the leftward panel first, add the date and the issue under "PR #683 merged, and version 6.5.0".
- If a finding of [PR #678](https://github.com/random11235/forecaster-next-gen/pull/678)'s review is taken up (2a or 2b), add the date and the issue under "The fix made by hand".

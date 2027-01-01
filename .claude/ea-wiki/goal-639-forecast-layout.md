# The goal: #639, the Milestone forecast's target layout

A record, started on 2026-12-31, of the feature Ralph named as the goal that day: [#639](https://github.com/random11235/forecaster-next-gen/issues/639), "The Milestone forecast's target layout: date first, a metrics strip, agent cost below". It is the major feature that uses the usage recordings shipped as spec [#489](https://github.com/random11235/forecaster-next-gen/issues/489). It covers his words, what the feature is, where it had got to, the related issues, the route to building it and the questions open with him.

Related: [adlc-serves-the-goal](adlc-serves-the-goal.md), [forecast-page-look](forecast-page-look.md), [retros](retros.md), [handoff-2026-12-31](handoff-2026-12-31.md), [handoff-2027-01-01](handoff-2027-01-01.md), [title-every-number](title-every-number.md), [board-next-steps](board-next-steps.md), [stay-in-this-repo](stay-in-this-repo.md), [browser-check-flake](browser-check-flake.md), [ci-audit-failure](ci-audit-failure.md), [index](index.md).

## Sources

- Ralph's messages in the EA's session `7b9b42be-1f82-47d0-8527-2bf634e29b6c`, read in its transcript by this page's writer, with their times.
- The final report of a research subagent of that session (`agent-a0a6cb22ee97c2517`), 2026-12-31. This page's writer read the report and not the rest of its transcript. Claims marked "inferred" are that subagent's inferences.
- [#639](https://github.com/random11235/forecaster-next-gen/issues/639) and the states of the related issues and PRs, read with `gh` at 01:23 UTC on 2026-12-31.
- The code at `random11235/forecaster-next-gen@f4abe027`, `origin/main` on 2026-12-31, where a line below says "checked".
- The prototype's source, on the branch under "The prototype".
- For "Slice 1: tickets, the split, the build and PR #707", added later on 2026-12-31 by another writer: Ralph's messages in the same session's transcript, with their times; the EA's messages to him in that transcript, for the review rounds, which left no comment on the PR; [#701](https://github.com/random11235/forecaster-next-gen/issues/701), [#703](https://github.com/random11235/forecaster-next-gen/issues/703) to [#706](https://github.com/random11235/forecaster-next-gen/issues/706), [PR #707](https://github.com/random11235/forecaster-next-gen/pull/707) and the four factory runs, read with `gh` between 11:11 and 11:15 UTC on 2026-12-31; and `src/app/lib/forecastCost.ts` at `random11235/forecaster-next-gen@7e741faa`, the head of `origin/spec/701`.
- For "Slice 1 merged, and the rulings on spec #706", added on 2027-01-01 by a third writer: Ralph's messages and the EA's in the same session's transcript, from 12:47 UTC on 2026-12-31 to 00:59 UTC on 2027-01-01, with their times; the final reports of five subagents as that transcript holds them (the two reviewers of [PR #707](https://github.com/random11235/forecaster-next-gen/pull/707), the fix agent, the reviewer of [PR #711](https://github.com/random11235/forecaster-next-gen/pull/711) and the checker of the test seams), read as reports and not checked against their transcripts; [PR #707](https://github.com/random11235/forecaster-next-gen/pull/707), [PR #711](https://github.com/random11235/forecaster-next-gen/pull/711), [#701](https://github.com/random11235/forecaster-next-gen/issues/701), [#703](https://github.com/random11235/forecaster-next-gen/issues/703) to [#706](https://github.com/random11235/forecaster-next-gen/issues/706), [#710](https://github.com/random11235/forecaster-next-gen/issues/710), [#618](https://github.com/random11235/forecaster-next-gen/issues/618), the two runs and the release, read with `gh` at about 01:00 UTC on 2027-01-01; and the two code lines it cites, read at `random11235/forecaster-next-gen@321a3e15`.

## What Ralph said (2026-12-31)

- At 00:59 UTC: "we were developing a feature. Please describe and next steps". The EA guessed he meant tixflow; [stay-in-this-repo](stay-in-this-repo.md) has what followed.
- At 01:08 UTC he ran `/retro` with: "this agent is confused as to priorities.  We were working on a major feature involving using the new recordings but that seems to have been forgotten.  The board updates are ADCL work  and not the goal, they instead accelerate the other goal"
- At 01:10 UTC, asked what ADCL meant: "Agentic Development Lifecycle". [adlc-serves-the-goal](adlc-serves-the-goal.md) has the term.
- At 01:17 UTC, as typed: "let's but 639 as the feature milestone/ goal". The EA read "but" as "put".

What these settle: [#639](https://github.com/random11235/forecaster-next-gen/issues/639) is the feature goal, and work on the board is not.

## How it came to be forgotten (2026-12-31)

- [#639](https://github.com/random11235/forecaster-next-gen/issues/639) was filed on 2026-12-23. On 2026-12-31 it was open, with no comment, labelled `enhancement` and `ready-for-human`, and Ready on the board.
- Neither handoff named it. Checked at `random11235/forecaster-next-gen@f4abe027`: "639" and "recording" each appear zero times in `handoff-2026-12-30.md`, `handoff-2026-12-31.md` and `waiting-on-ralph.md`.
- The EA's sessions of 2026-12-30 and 2026-12-31 went on the agents' environment: the factory, the mutation runs, the browser check, the board. [retros](retros.md) has the retro Ralph ran on that.

## The feature

What the EM sees on the Milestone forecast, top to bottom, as artboard C of the prototype and [#639](https://github.com/random11235/forecaster-next-gen/issues/639) have it:

1. The date leads, alone: "85% confident of finishing by 8 Feb 2027". One line under it gives the 50% date, the tickets left and the weekly pace.
2. "When the simulations finish", the chart of finishes per week.
3. "When it could finish", the table of confidence level and date.
4. "Worth watching", a strip of four small figures, each with a line of its weeks since the milestone started. In the prototype: cost per finished ticket, spent last week, tickets finished last week, and the share of finished tickets with measured usage.
5. "Agent cost", a lower section in plain words: "likely $3,050, up to $3,650", the 50% and 85% figures. Under it: how that sits against an agreed amount, the chart of spent so far and what the rest could add, spent so far marked estimated, and the agent setup it is costed with.

Why it matters, in Ralph's words of 2026-12-22, as [#639](https://github.com/random11235/forecaster-next-gen/issues/639) quotes them: the same confidence wording for the date and for cost "will inevitably become confusing".

How recordings feed it, by the subagent's report: through measured usage. Finished tickets' usage comments and ledger records, priced, give spent so far, cost per finished ticket and the share of tickets measured.

## What was decided before 2026-12-31

[forecast-page-look](forecast-page-look.md) has the record.

- 2026-12-22: the date is first and cost is a layer under it. The figure is named "agent cost", as what agents bill. Costing only the share of tickets agents build is deferred.
- 2026-12-23: no dashboard is built in the app. That data goes out by export, spec [#627](https://github.com/random11235/forecaster-next-gen/issues/627).
- [#639](https://github.com/random11235/forecaster-next-gen/issues/639) says of itself that it "is not a spec and is not ready to build".

## Where the code stood (2026-12-31)

Nothing of the layout was built at `random11235/forecaster-next-gen@f4abe027`.

- The headline joined date and cost. Checked: `src/app/lib/forecastCost.ts` gives the headline's cost as ", for no more than $584" (line 34) and each date row's as " and bills no more than $412" (line 40). `docs/design/cost-screens.md` describes cost in a side-column section, **Agent setup**.
- Reusable, by the subagent's report: the cost at each confidence level, spent so far with its measured counts, each ticket's measured usage, each ticket's finish time, and the forecast ledger's history (`src/forecast/lib/figureSet.ts`, `src/forecast/lib/figureHistory.ts`). Checked: both files and `src/cost/lib/spentSoFar.ts` exist at that commit. What each offers was not checked by this page's writer.
- Missing, by the subagent's report: a weekly history of spent so far, any "agreed amount", and the strip itself. Checked: `git grep -i "agreed amount"` finds nothing under `src/` at that commit.

## The prototype (2026-12-31)

- Until 2026-12-31 the three artboards' source was only in the git-ignored folder `reports/prototype-forecast-or-dashboard/project/` in Ralph's checkout, on no branch. [#639](https://github.com/random11235/forecaster-next-gen/issues/639) said capturing it was "still to do".
- On 2026-12-31 a subagent put it on the branch [`prototype/639-forecast-layout`](https://github.com/random11235/forecaster-next-gen/tree/prototype/639-forecast-layout/prototype/639-forecast-layout), commit `random11235/forecaster-next-gen@7ebcc7e6`, under `prototype/639-forecast-layout/`: `Main.dc.html` (A), `Dashboard.dc.html` (B), `Strip.dc.html` (C), `canvas.json` and a `README.md`. The four prototype files are byte for byte as found, on example data. Each loads `./support.js`, the canvas's runtime, which was not in the folder and is not on the branch.
- The branch is a throwaway with no PR, as the earlier `prototype/` branches are. A [comment on #639](https://github.com/random11235/forecaster-next-gen/issues/639#issuecomment-8240480541) links it. The issue's labels and body were left as they were.

## Related issues, sorted (2026-12-31)

By the subagent's report; the states were read with `gh` at 01:23 UTC.

- **Part of it:** none.
- **Prerequisite:** none hard. [#618](https://github.com/random11235/forecaster-next-gen/issues/618), 1-hour cache writes priced at the 5-minute rate, makes every dollar figure low, so it is fixed before cost is promoted (inferred). It was open and `ready-for-human`.
- **The export sibling, separate:** spec [#627](https://github.com/random11235/forecaster-next-gen/issues/627), open; draft [PR #653](https://github.com/random11235/forecaster-next-gen/pull/653), open and conflicting with `main`; [#660](https://github.com/random11235/forecaster-next-gen/issues/660), open and `ready-for-human`. [PR #656](https://github.com/random11235/forecaster-next-gen/pull/656) had merged.
- **Also separate:** [#589](https://github.com/random11235/forecaster-next-gen/issues/589), [#470](https://github.com/random11235/forecaster-next-gen/issues/470), [#503](https://github.com/random11235/forecaster-next-gen/issues/503), [#624](https://github.com/random11235/forecaster-next-gen/issues/624), [#626](https://github.com/random11235/forecaster-next-gen/issues/626), [#536](https://github.com/random11235/forecaster-next-gen/issues/536), [#519](https://github.com/random11235/forecaster-next-gen/issues/519), [#25](https://github.com/random11235/forecaster-next-gen/issues/25), [#26](https://github.com/random11235/forecaster-next-gen/issues/26), [#28](https://github.com/random11235/forecaster-next-gen/issues/28) and [#666](https://github.com/random11235/forecaster-next-gen/issues/666). [#137](https://github.com/random11235/forecaster-next-gen/issues/137) overlaps on weekly history only (inferred). This page's writer did not read these.

## The route (2026-12-31)

The subagent's proposal. Ralph had not agreed it when this was written.

It judged the work spec-sized on all three tests of `docs/agents/triage-labels.md`: it reverses `docs/design/cost-screens.md`, splits into several tickets, and spans `forecast/`, `cost/` and `app/`.

1. Agent: put the artboards on a `prototype/` branch and link it on [#639](https://github.com/random11235/forecaster-next-gen/issues/639). Done on 2026-12-31, as above.
2. Ralph: settle the open questions below, in a `/grilling` session.
3. Agent: `/to-spec`, then close [#639](https://github.com/random11235/forecaster-next-gen/issues/639) as not planned with a link to the spec.
4. Ralph: approve the spec. Agent: `/to-tickets`. The first slice is the date-only headline plus the Agent cost section, which needs existing data only (inferred).
5. Ralph: label the spec `ready-for-agent`.

## Open with Ralph on 2026-12-31

The subagent's five questions. The first four restate calls [#639](https://github.com/random11235/forecaster-next-gen/issues/639) lists under "Open"; the fifth is the subagent's own.

1. Rename the glossary's Cost to "agent cost", or keep Cost and say on the page what it leaves out?
2. "Agreed amount": does the app hold one? The glossary avoids "budget".
3. Which four figures the strip holds, and what "cost per finished ticket" is called. The glossary avoids "cost per ticket".
4. What a team with no costed setup, or the browser build, sees.
5. Is weekly spend counted by the week a ticket finished or by the date of the usage?

[#639](https://github.com/random11235/forecaster-next-gen/issues/639) lists a sixth call, the share of tickets agents build, as "Deferred, not dropped".

None was answered when this was written. (Superseded later on 2026-12-31: he answered most of them; see "Decisions of 2026-12-31" below.)

## Decisions of 2026-12-31

The EA interviewed Ralph on 2026-12-31, after the sections above were written. His words are quoted as he typed them. A subagent then wrote the spec, [#701](https://github.com/random11235/forecaster-next-gen/issues/701), "Spec: The Milestone forecast leads with the date, with a Worth watching strip and Cost below", published that day and labelled `enhancement` only. (Superseded later on 2026-12-31: retitled "Spec: The Milestone forecast leads with the date, with Cost below" when slices 2 to 4 moved out of it; see "Slice 1: tickets, the split, the build and PR #707" below.) It supersedes the route's step 3 above in one respect: [#639](https://github.com/random11235/forecaster-next-gen/issues/639) was left open and as labelled, with a [comment](https://github.com/random11235/forecaster-next-gen/issues/639#issuecomment-8243962388) linking the spec.

What he decided:

1. **The term.** "Honestly: keep Cost.  We don't know enough to rename yet". The glossary keeps Cost; nothing is renamed "agent cost" or "Token cost". He had said "Token cost" earlier that day and withdrew it. This supersedes the claim of 2026-12-22 above that the figure is named "agent cost". The EA's reading, which he had not confirmed: the section is headed "Cost", with one plain line saying what the figure leaves out.
2. **No agreed amount.** "We're not into budgeting, just reports". The Cost section reports likely and upper Cost and spent so far, and compares them with nothing. The prototype's line against an agreed amount goes.
3. **The strip.** "yes, keep those four figures.  Ideally they're pluginnable widgets and could be swapped in and out in the future". The EA's reading of "pluggable", which he had not confirmed: each figure is built behind one common shape (name, last week's value, weekly series, a "can't show this" state), the strip lays out the figures it is given, and no screen lets the EM choose figures.
4. **Usage without tickets.** On the EA's claim about what the hosted page reads: "I suspect this isn't sound.  We're wanting to have this run without tickets". Asked how usage with no ticket reaches a milestone: "yes, repo and date, local app only for now". So usage recorded in the milestone's repo since the milestone started counts towards it whether or not it names a ticket, and Cost per finished ticket is that spend over the tracker's count of tickets finished in the period.
5. **The fourth figure, no costed setup, and the date of spend.** "yes to the fourth figure, the agent setup link and usage date". So: the fourth figure is the share of spend that is measured rather than estimated; a team with no costed agent setup sees the Cost heading with one line saying Cost needs an agent setup and a link to Agent setups, the strip's cost figures show "can't show this", and the date, chart and table are unchanged; weekly spend is counted by the date of the usage. The first of these he had earlier answered inside a compound "yes".
6. **Builds.** The strip and measured spend are in the local app only for now. The hosted page shows the date and the forecast Cost. A team store is out of scope.

The EA's error, corrected the same day:

- The EA told Ralph that the hosted page reads usage from ticket comments only. It had not verified that. A research subagent (`agent-a83b2e8c8170aa863`, citing `random11235/forecaster-next-gen@6f2fe5cd`) found otherwise: the docs said the web build read no usage at all (`docs/design/cost-usage-records.md`, the comment on `CostContext.readMarked` in `src/forecast/costingPort.ts`), while the code appeared to hand a signed-in hosted page the reader of marked comments (`src/forecast/lib/usageRecordsRead.ts`, through `src/forecast/lib/teamCall.ts`). The spec's writer checked those two code paths at that commit and did not run the hosted page. The spec lists the mismatch as a finding for Ralph to settle, and fixes nothing.
- The same research found that usage with no ticket counted towards nothing: as of `random11235/forecaster-next-gen@6f2fe5cd`, `src/cost/lib/ledgerUsage.ts` only counted a ledger line naming no ticket, and ADR 0010 said its tokens "count in no ticket's measured usage or spent so far".

What the spec's writer found, as of `random11235/forecaster-next-gen@6f2fe5cd`:

- A ledger line held a repo only inside its ticket (`docs/design/usage-record.schema.json`), so a line with no ticket named no repo. Usage by repo and date therefore needs the line to name its repo, a version 2 of the line. It is the only slice of the spec that needs new data.
- No weekly history needs storing: each part of spend has a date, so the spec works the history out on each showing.
- The spec proposes amending ADR 0010's consequence quoted above, and entry L1 of `docs/design/usage-accuracy-keeping.md`. It found no conflict with ADRs 0008, 0013 or 0014.
- It was published as an issue and not committed under `docs/specs/`: `docs/agents/issue-tracker.md` keeps that folder for a map ticket that rewrites a spec.

The spec's slices: (1) the date-only headline and the Cost section, on both builds, from data the app already kept; (2) usage by repo and date; (3) the weekly history and the Cost section's chart; (4) the strip and its four figures.

Open with Ralph when this was written on 2026-12-31, as [#701](https://github.com/random11235/forecaster-next-gen/issues/701) lists them:

- The two readings of the EA's above (the "Cost" heading and its line; "pluggable").
- [#618](https://github.com/random11235/forecaster-next-gen/issues/618) fixed before Cost is promoted; the spec recommends before slice 2.
- The share of tickets agents build: still deferred.
- Five choices in usage by repo and date: whether unmeasured finished tickets are still estimated beside it; whether it takes ticketed lines outside the milestone; a team with no GitHub connection, which has no repo; lines recorded before the slice, which name no repo; which repos a line names.
- The hosted page and usage comments, as above; and the spec's test seams.

Next step on 2026-12-31: Ralph reviews [#701](https://github.com/random11235/forecaster-next-gen/issues/701), then `/to-tickets`. Nothing was labelled `ready-for-agent`. (Superseded later on 2026-12-31: he said to ticket slice 1 and to split the spec, and the factory built slice 1; see the next section.)

## Slice 1: tickets, the split, the build and PR #707 (2026-12-31)

Added later on 2026-12-31, after the sections above. The last bullet of "Sources" has what this section rests on.

### The tickets and the split

- At 05:30 UTC Ralph said: "yes, break slice 1 into tickets". Slice 1 of spec [#701](https://github.com/random11235/forecaster-next-gen/issues/701) became three tickets, raised at 05:33 UTC as its sub-issues:
  - [#703](https://github.com/random11235/forecaster-next-gen/issues/703), "The Milestone forecast's headline and date rows give the date alone, and Cost is said below as "likely" and "up to"".
  - [#704](https://github.com/random11235/forecaster-next-gen/issues/704), "The Cost section holds spent so far, the costed setup and what Cost comes from, and the side column's Agent setup section goes".
  - [#705](https://github.com/random11235/forecaster-next-gen/issues/705), "With no costed setup, the Cost section says Cost needs an agent setup and links to Agent setups".
- At 05:33 UTC he said: "yes, split then label 701 ready-for-agent". The reason for the split, which the EA had put to him: the factory's spec PR closes the spec and all its sub-issues on merge, so slices 2 to 4, left in [#701](https://github.com/random11235/forecaster-next-gen/issues/701), would have closed untouched.
- Slices 2 to 4 moved to a new spec, [#706](https://github.com/random11235/forecaster-next-gen/issues/706), "Spec: The Milestone forecast counts usage by repo and date, with a weekly history, a Cost chart and a Worth watching strip", raised at 05:36 UTC. Read at 11:11 UTC: open, labelled `enhancement` only, with no tickets. It calls itself "Not ready to build", and lists ten points under "Open, the owner's to settle", each with the number it had in [#701](https://github.com/random11235/forecaster-next-gen/issues/701).
- [#701](https://github.com/random11235/forecaster-next-gen/issues/701) was retitled at 05:37 UTC, from "Spec: The Milestone forecast leads with the date, with a Worth watching strip and Cost below" to "Spec: The Milestone forecast leads with the date, with Cost below". It kept one open point, the Cost section's heading and line.
- [#701](https://github.com/random11235/forecaster-next-gen/issues/701) was labelled `ready-for-agent` at 05:38:06 UTC, and the factory took the label off at 05:38:34 as it started.

### The factory's build

The factory built the three tickets one after another with no park, then reviewed the whole spec and opened [PR #707](https://github.com/random11235/forecaster-next-gen/pull/707) at 07:07 UTC, from `spec/701`. All four runs ended in success, as read with `gh`:

| Run | Started (UTC) | Ended (UTC) | What, by its place in the chain |
| --- | --- | --- | --- |
| [run 52909913672](https://github.com/random11235/forecaster-next-gen/actions/runs/52909913672) | 05:38 | 06:07 | The first ticket |
| [run 52913434897](https://github.com/random11235/forecaster-next-gen/actions/runs/52913434897) | 06:07 | 06:37 | The second ticket |
| [run 52917127276](https://github.com/random11235/forecaster-next-gen/actions/runs/52917127276) | 06:37 | 07:05 | The third ticket |
| [run 52920658870](https://github.com/random11235/forecaster-next-gen/actions/runs/52920658870) | 07:05 | 07:07 | The review of the whole spec |

- Each build took about half an hour. Which run built which ticket was read from the order of the branch's commits ([#703](https://github.com/random11235/forecaster-next-gen/issues/703), then [#704](https://github.com/random11235/forecaster-next-gen/issues/704), then [#705](https://github.com/random11235/forecaster-next-gen/issues/705)), not from the runs.
- At 06:35 UTC, during the second build, Ralph asked: "are you working on this?  I don't see any working agents".

### The review loop

Ralph ran `/code-review 707` at 08:39 UTC. The findings below are the EA's messages to him; the reviews left no comment on the PR.

- **Round one**, reported at 08:43 UTC, on `main` (`2c058457`) to `spec/701` (`e587a9dc`), ten commits and 49 files:
  - Standards: 0 high, 3 medium, 9 low. Spec: 0 high, 2 medium, 7 low.
  - The mediums, four between the two axes: How it works still said cost is given "beside each date" (both axes); the page put the table before the chart, against the spec's order (Spec); test titles too long (Standards); overlapping tests (Standards).
- At 09:07 UTC Ralph said: "fix mediums".
- **The fix**, commits `e9f33a89` and `fb925658`, pushed at 10:49 UTC, with CI green in [run 52951069251](https://github.com/random11235/forecaster-next-gen/actions/runs/52951069251):
  - It swapped the page to chart, table, Cost, the order [#701](https://github.com/random11235/forecaster-next-gen/issues/701) lists. **The EA chose that without Ralph's ruling on the order question.** It told him so at 09:08 UTC and offered to have it reverted; he had not answered when this was written.
  - It rewrote the two How it works sentences, shortened ten test titles, removed three overlapping tests, retook ten "after" screenshots, and listed the sixteen lows in the PR's body under "Left from review".
  - It was made in a worktree added by hand; see "Friction" below.
- **Round two**, reported at 11:00 UTC, confirmed round one's mediums fixed and found two new ones, both made by the fix:
  - Spec: the overlap cut had removed the only test of "setups but none costed", which [#705](https://github.com/random11235/forecaster-next-gen/issues/705) names. The Standards reviewer thought another test covered it; the Spec reviewer was right. [retros](retros.md) has the lesson.
  - Standards: the screenshots sat outside the PR body's Evidence section, and the ten retaken ones were embedded nowhere.
  - Both were fixed at `7e741faa`, committed at 11:01 UTC, with CI green in [run 52952721233](https://github.com/random11235/forecaster-next-gen/actions/runs/52952721233).
- **Round three**, reported at 11:11 UTC: no high or medium finding on either axis, two lows on Standards and nothing on Spec. The loop was done.

### PR #707 when this was written

- Read with `gh` at 11:15 UTC on 2026-12-31: [PR #707](https://github.com/random11235/forecaster-next-gen/pull/707) was **open and not merged**, not a draft, mergeable, at head `random11235/forecaster-next-gen@7e741faa`, with `check`, `browser` and the mutation jobs green. [#701](https://github.com/random11235/forecaster-next-gen/issues/701) and [#703](https://github.com/random11235/forecaster-next-gen/issues/703) to [#705](https://github.com/random11235/forecaster-next-gen/issues/705) were open, the three tickets carrying `in-progress`.
- The EA told Ralph at 11:11 UTC that it was ready for his merge. Merging is his.
- (Superseded on 2027-01-01: he merged it at 00:23 UTC that day; see "Slice 1 merged, and the rulings on spec #706" below.)

### Open with Ralph when this was written

1. **The four on-screen wordings**, quoted from `src/app/lib/forecastCost.ts` at `random11235/forecaster-next-gen@7e741faa`, whose comments mark the first three "the owner's to confirm":
   - The heading: "Cost".
   - The heading line with a costing: "Cost: likely $X, up to $Y".
   - The line saying what Cost leaves out, with the two confidence levels filled in: "Likely is the 50% figure and up to is the 85% one. Cost is what the agents bill, not people’s time, and each is read on its own: 85% for the date and 85% for the Cost is not 85% for both."
   - The line with no costed setup: "Cost needs an agent setup: add one, and cost the forecast with it, on Agent setups." "Agent setups" is a link.
2. **Spent so far.** Whether it needs words saying that Cost is what is still to come. A low of the review, left as it was.
3. **The 800 px layout.** At that width Pace and Capacity sat between the table and Cost at `7e741faa`. [#701](https://github.com/random11235/forecaster-next-gen/issues/701) and the design doc are silent on the narrow layout, by the fixing subagent's report and round two's Spec reviewer.
4. **The page's order.** Chart, table, Cost, as the EA chose above.
5. **[#706](https://github.com/random11235/forecaster-next-gen/issues/706)'s ten open points.** (Superseded on 2027-01-01: he ruled on all ten that day; see "The rulings on spec #706" below. Items 1 to 4 were not put to him again in what this page's later writer read.)

### Friction

- `npm run worktree` refuses a branch that already exists, so the fix on `spec/701` was made in a worktree added by hand with `git worktree add`, at `.claude/worktrees/spec-701`. It was still there at 11:15 UTC, at `7e741faa`. Item 8 of [handoff-2026-12-31](handoff-2026-12-31.md) has the earlier refusals.
- The browser check failed twice locally on the fix before passing, once with a symptom not seen before. [browser-check-flake](browser-check-flake.md) has it.
- One retaken screenshot for [#704](https://github.com/random11235/forecaster-next-gen/issues/704) showed the other setup at +$184 and −$256, where the first take read +$129 and −$311. By the fixing subagent's report the usage first typed for the shot was not recorded, so the retake typed other figures.

### Next step when this was written

1. Ralph merges [PR #707](https://github.com/random11235/forecaster-next-gen/pull/707), or says what to change. On the merge the factory closes [#701](https://github.com/random11235/forecaster-next-gen/issues/701) and [#703](https://github.com/random11235/forecaster-next-gen/issues/703) to [#705](https://github.com/random11235/forecaster-next-gen/issues/705), and CI's run on `main` releases it as a minor version.
2. Ralph settles [#706](https://github.com/random11235/forecaster-next-gen/issues/706)'s ten open points.
3. `/to-tickets` on [#706](https://github.com/random11235/forecaster-next-gen/issues/706), slices 2 to 4, then he labels it `ready-for-agent`.

(Superseded on 2027-01-01: steps 1 and 2 were done that day. The next step became his reading of the rewritten spec; see "Next step when this was written (2027-01-01)" below.)

## Slice 1 merged, and the rulings on spec #706 (2027-01-01)

Added on 2027-01-01, after the sections above. The last bullet of "Sources" has what this section rests on. From that day the EA gave Ralph each number with a short title, as [title-every-number](title-every-number.md) records; this page keeps its own form.

### A fresh review of the whole PR (2026-12-31)

- At 12:47 UTC on 2026-12-31, after the three rounds above, Ralph asked for a code review of [PR #707](https://github.com/random11235/forecaster-next-gen/pull/707). Two new reviewers read the whole diff at `random11235/forecaster-next-gen@7e741faa`, and neither ran tests.
- Reported at 12:51 UTC: no high finding, and three mediums.
  - Spec: the "after" screenshot of the "subscription beyond the horizon" state still showed the side column's Agent setup section, which the head no longer drew, and was not in the PR body's Evidence.
  - Standards: How it works hard-coded the Cost heading word, outside the one constant that holds it.
  - Standards: two web-build tests pinned again what component tests already pinned.
- At 00:20 UTC on 2027-01-01 he asked "screenshot where?", and at 00:21: "ok - fix mediums". The EA sent the fix agent back to `spec/701`. It had recommended declining the third medium.

### The merge and the release

- [PR #707](https://github.com/random11235/forecaster-next-gen/pull/707), the date-first Milestone forecast layout, slice 1, merged at 00:23:15 UTC on 2027-01-01. Its head was `random11235/forecaster-next-gen@7e741faa` and the merge commit `a6abb081`.
- The factory closed spec [#701](https://github.com/random11235/forecaster-next-gen/issues/701) and tickets [#703](https://github.com/random11235/forecaster-next-gen/issues/703), [#704](https://github.com/random11235/forecaster-next-gen/issues/704) and [#705](https://github.com/random11235/forecaster-next-gen/issues/705) between 00:23:31 and 00:23:36 UTC.
- Version 6.6.0 was released, as commit `321a3e15`; GitHub dates the release 00:32 UTC. CI on that commit, [run 53062588127](https://github.com/random11235/forecaster-next-gen/actions/runs/53062588127), ended in success at 00:38 UTC. "Restart local app", [run 53063524815](https://github.com/random11235/forecaster-next-gen/actions/runs/53063524815), ended in success at 00:39 UTC. By the EA's message of 00:44 UTC the local app then showed 6.6.0; this page's writer did not open it.
- [#639](https://github.com/random11235/forecaster-next-gen/issues/639) was open, still labelled `enhancement` and `ready-for-human`, at about 01:00 UTC.

### The three mediums were not in it

- He merged before the fix was pushed. `main` took the layout with the three mediums open. By the EA's message of 00:24 UTC none was a fault a user would meet. [retros](retros.md) has the lesson, under "A lesson from PR #707's merge".
- The EA told the fix agent to stop pushing to the merged branch. The fixes went to [#710](https://github.com/random11235/forecaster-next-gen/issues/710), raised at 00:25 UTC and labelled `bug` and `in-progress`, and [PR #711](https://github.com/random11235/forecaster-next-gen/pull/711), opened at 00:35 UTC from `fix/710-cost-review-follow-up`.
- By the fix agent's report: How it works takes the heading word and the words on what Cost leaves out from `src/app/lib/forecastCost.ts`; the screenshot was retaken; four assertions left the web-build tests, each still pinned by a component test. Its change file is `minor`, for the changed wording.
- An independent review, reported at 00:44 UTC at head `1aaf53f6`: "merge as is", with no high or medium finding and one low.
- **[PR #711](https://github.com/random11235/forecaster-next-gen/pull/711) when this was written**, read with `gh` at about 01:00 UTC on 2027-01-01: open, not merged, not a draft, mergeable, at head `random11235/forecaster-next-gen@1aaf53f6`, with `check`, `browser` and the mutation jobs green. [#710](https://github.com/random11235/forecaster-next-gen/issues/710) was open. The EA told Ralph at 00:44 UTC that it was ready for his merge. (Superseded later on 2027-01-01: he merged it at 01:42:33 UTC as `5774338d`, and [#710](https://github.com/random11235/forecaster-next-gen/issues/710) closed. CI's run on the merge, [run 53070875964](https://github.com/random11235/forecaster-next-gen/actions/runs/53070875964), was in progress at 01:48 UTC, with no release of it yet.)
- The worktree `.claude/worktrees/spec-701` held that branch at `1aaf53f6`, and stays until the PR merges.

### The rulings on spec #706

Between 00:31 and 00:58 UTC on 2027-01-01 the EA took Ralph through the ten open points of [#706](https://github.com/random11235/forecaster-next-gen/issues/706): usage by repo and date, the weekly history and Cost chart, and the "Worth watching" strip. It took them in its own order, not the spec's, and added one, the strip's fourth figure. His words are quoted as typed.

1. **Which usage counts by repo and date** (00:34 UTC): "everything recorded in the repo since the start date... I don't understand what "usage with no ticket would be"  - surely that's a subset of the whole?  the recordings are the primary source". The EA's reading, told to him and not corrected: the recordings are the source, and a ticket is one thing a line may say about itself. The spec had read as ticket-first, with repo and date for the leftovers.
2. **The estimate for finished tickets with no recorded usage** (00:36 UTC): "recordings only, drop the estimate". He had first asked when such a ticket could occur. The EA's reading, told to him and not confirmed: "recordings" takes in usage a teammate or CI posted to a ticket as a comment.
3. **Which repos a recorded line names** (00:37 UTC): "any GitHub repo the session ran in".
4. **Usage recorded before slice 2 ships** (00:38 UTC): "do the one-off backfill". The EA put it as its own ticket after slice 2's main ones.
5. **Teams with no GitHub connection** (00:40 UTC), on leaving them out of this spec: "yes, leave it out and raise an issue: date is the initial priority as that absence is misleading.  repo may need be dealt with differently." The EA's reading, told to him and not confirmed: for such a team, showing no spend is misleading, so counting its usage by date comes first, and how its usage is tied to a repo is a separate question.
6. **The cache-pricing fix** (00:41 UTC): "yes, fix the cache pricing first". [#618](https://github.com/random11235/forecaster-next-gen/issues/618), 1-hour cache writes priced at the 5-minute rate, lands before slice 2 ships. At about 01:00 UTC it was open and `ready-for-human`.
7. **The strip's figures** (00:41 UTC): "yes, common shape, no chooser screen for now". This confirms the reading of "pluggable" under "Decisions of 2026-12-31" above.
8. **The strip's fourth figure** (00:46 UTC): "spend tied to tickets". With the estimate gone, "share of spend measured" would always read 100%. Its replacement is the share of a period's recorded dollars that came from sessions that named a ticket. This supersedes the fourth figure in decision 5 of 2026-12-31 above. He had objected to the EA's first name for it, "share of spend on a ticket", as not the same statement as its description.
9. **The hosted page and whose costs these are** (00:52 UTC): "I think we should be explicit in that costs are tied to the user's unique setting.  I can see problems two, when multiple users of the same project incur multiple reports printed to the tickets.  That could be handled but isn't now." The EA put its reading to him: the page states that costs are the user's own, the hosted page keeps reading posted usage under an explicit label, and the multi-user case is raised as an issue for later. At 00:53 UTC: "yes, that's right".
10. **The test seams** (00:54 UTC): "yes, those three entry points, but I'd like to see codebase-review run to check that". The three are the team's forecast view, the costing and the recording. By the EA's message of 00:54 UTC the repo had no skill of that name, and it ran the check with `codebase-design`, telling him so. "What the check of the seams found" below has the result.
11. **The share of tickets agents build** (00:58 UTC): "yes, keep it deferred".

### Where his reasoning overturned the EA's

- **The narrow counting rule.** The EA offered, beside the wide rule, counting only usage with no ticket. His answer in ruling 1 showed the choice rested on reading tickets first. The EA then said the narrow option "only existed because today's spent so far is built from tickets first".
- **Keeping the estimate.** The spec as written recommended keeping it. After ruling 1 the EA recommended dropping it, and after his question listed six cases of a finished ticket with no recorded usage, in three of which the estimate counted work twice or added a cost that never happened. The EA had not traced the cases in the code.
- **Hiding spend on the hosted page.** At 00:49 UTC the EA recommended that the hosted page show no spent so far, so that one figure stood in one place. At 00:50 UTC he asked: "but, isn't everyone not me a host user?" The EA withdrew the recommendation: anyone who has not installed the local app uses the hosted page, so hiding spend there would hide it from nearly everyone but him. Ruling 9 followed.

### What the check of the seams found

A subagent's report of 00:56 UTC, from reading the code and running nothing. Its verdict: "right with named changes", with no new seam. This page's writer read the two lines in the first finding at `random11235/forecaster-next-gen@321a3e15` and none of the others.

- **The ledger may not reach the Milestone forecast's costing.** `src/app/costing.ts:28` attaches the ledger only to a context that has `readMarked`. `src/forecast/lib/milestoneForecastView.ts:276-277` builds the context as `{ teamId, today }` and hands it to `costForecast`. If the reading holds, the Milestone forecast's spent so far left out the computer's recordings at that commit. It is to be settled by a failing test, as slice 2's first ticket.
- **The costing port must grow.** By the report, it carried no repo, time zone or milestone start.
- **Dropping the estimate reaches the export.** The figures that spent so far hands on lose their estimated parts, and the export's figure set reads them. The spec had said the export was unchanged.
- **Ruling 3 runs against a user story behind ADR 0014.** It keeps the names of repos no team has connected. The ruling stood as his, with the ADR to be amended in the spec.
- The report also gave two limits of the backfill, a simpler boundary (one function in `cost/` turning lines and counted comments into dated spend) and the docs to change. The EA told Ralph it would take the simpler boundary.

### Spec #706 when this was written

- Read with `gh` at about 01:00 UTC on 2027-01-01: [#706](https://github.com/random11235/forecaster-next-gen/issues/706) was open, labelled `enhancement` only, with no comment, last updated at 05:36 UTC on 2026-12-31. It still called itself "Not ready to build" and did not hold the rulings.
- A subagent was rewriting it with the rulings, and raising three issues. `gh issue list --search "706 in:body" --state open` found none at about 01:00 UTC and all three at 01:03 UTC, each raised at 01:02 and labelled `enhancement` only: [#712](https://github.com/random11235/forecaster-next-gen/issues/712) (a team with no GitHub connection gets no usage counted), [#713](https://github.com/random11235/forecaster-next-gen/issues/713) (the hosted page reads posted usage, against the docs: test it, then label whose costs it shows) and [#714](https://github.com/random11235/forecaster-next-gen/issues/714) (several users of one project posting usage to the same tickets). This page's writer read their titles and not their bodies.
- **The rewrite of the spec itself was in progress, not done**, at 01:03 UTC. (Superseded later on 2027-01-01: it landed at 01:05 UTC; see the next section.)

### Spec #706 rewritten (2027-01-01, 01:05 UTC)

Read with `gh` at 01:06 UTC. This page's writer read the spec's opening note, its "Open, the owner's to settle" section and the start of its "Further Notes", and not the rest of its 53,000 characters.

- [#706](https://github.com/random11235/forecaster-next-gen/issues/706) was rewritten at 01:05 UTC, by its own note "to carry the owner's eleven rulings of that day, each quoted where it applies and listed under Further Notes". It kept its title and the label `enhancement` only, and still called itself "Not ready to build".
- [#712](https://github.com/random11235/forecaster-next-gen/issues/712), [#713](https://github.com/random11235/forecaster-next-gen/issues/713) and [#714](https://github.com/random11235/forecaster-next-gen/issues/714) carried `enhancement` only. By the rewriting agent's account, as the EA relayed it, it left `needs-triage` off because that label starts the factory's triage, which can add `ready-for-agent` (ADR 0006).
- [#618](https://github.com/random11235/forecaster-next-gen/issues/618) gained a [comment](https://github.com/random11235/forecaster-next-gen/issues/618#issuecomment-8269714185) at 01:05 UTC quoting ruling 6. Its labels, `enhancement` and `ready-for-human`, were unchanged. Its triage of 2026-12-22 had called it "Spec-sized", and the rewrite's point 15 says it lists four decisions of its own. So it is triaged against one ticket before it is built beside slice 2.
- **The spec's "Open" section held fifteen points**, none decided:
  - Point 1, to approve: the amendment to ADR 0014. A line keeps the `owner/repo` of any GitHub `origin`, a repo no team connects included, and the backfill reads `cwd`. It follows from ruling 3.
  - Points 2 to 6, wordings on screen, to confirm when built: the line saying whose costs these are; the label for spend from posted usage, on both builds; "Spend tied to tickets" as the fourth figure's name; whether spent so far keeps the word "estimated"; and the lines saying what spent so far leaves out, and from which date usage with no ticket is counted.
  - Points 7 to 15, found by the rewrite and not settled by the rulings. The spec is written with one reading of each. [handoff-2027-01-01](handoff-2027-01-01.md) lists them in a line each.
- **Two of the nine change what is counted**, and are the ones to raise first:
  - Point 9: usage before the start date on one of the milestone's finished tickets counted whenever it happened; the spec as rewritten leaves it out, by ruling 1's words. That lowers spent so far for a ticket started before the milestone.
  - Point 7: ruling 9's read-back says the costs a user sees are their own, and the EA's reading of ruling 2 counts usage teammates and CI posted. The spec is written as "the recordings this copy can read", each source named on the page.

### Next step when this was written (2027-01-01)

1. Ralph reads the rewritten [#706](https://github.com/random11235/forecaster-next-gen/issues/706), once it is there. (Added at 01:06 UTC: it was there. He reads its "Open" section, fifteen points, points 9 and 7 first.)
2. On his word, `/to-tickets` for slice 2. Its first ticket is the failing test of whether the ledger reaches the Milestone forecast's costing. [#618](https://github.com/random11235/forecaster-next-gen/issues/618), the cache pricing, is built beside it and lands before slice 2 ships.
3. He merges [PR #711](https://github.com/random11235/forecaster-next-gen/pull/711), the three review fixes. It does not block the list above. (Superseded later on 2027-01-01: merged at 01:42 UTC.)

[handoff-2027-01-01](handoff-2027-01-01.md) carries these.

## The board (2026-12-31)

- On 2026-12-31 the EA set [#639](https://github.com/random11235/forecaster-next-gen/issues/639) to P0 on the [project board](https://github.com/users/random11235/projects/3), as the goal. Read at 01:23 UTC: Priority P0, Status Ready, and a "Next step" beginning "THE GOAL (set by you on 2026-12-31)". [board-next-steps](board-next-steps.md) has the board's record.

## For the next session

- Open your first report with this goal and the next step on it. On 2026-12-31 that step was Ralph's answers to the five questions.
- Read [#639](https://github.com/random11235/forecaster-next-gen/issues/639) and `origin/main` again before acting; both will have moved.
- (Added later on 2026-12-31: the next step became Ralph's review of spec [#701](https://github.com/random11235/forecaster-next-gen/issues/701), then `/to-tickets`; see "Decisions of 2026-12-31" below.)
- (Added later still on 2026-12-31: slice 1 was built as [PR #707](https://github.com/random11235/forecaster-next-gen/pull/707), open and awaiting Ralph's merge at 11:15 UTC. The next step is under "Slice 1: tickets, the split, the build and PR #707". Read the PR's state with `gh` first; if it merged, add the time, the release and the closed issues there, dated.)
- (Added on 2027-01-01: [PR #707](https://github.com/random11235/forecaster-next-gen/pull/707) merged and version 6.6.0 was released; he ruled on [#706](https://github.com/random11235/forecaster-next-gen/issues/706)'s open points. The next step is under "Next step when this was written (2027-01-01)". Read [#706](https://github.com/random11235/forecaster-next-gen/issues/706) first: if the rewrite is there, add its date under "Spec #706 when this was written". Done at 01:06 UTC that day, as "Spec #706 rewritten".)
- When Ralph answers a question, or a spec replaces [#639](https://github.com/random11235/forecaster-next-gen/issues/639), add the date and the link here, and mark what it supersedes.

# The goal: #639, the Milestone forecast's target layout

A record, started on 2026-12-31, of the feature Ralph named as the goal that day: [#639](https://github.com/random11235/forecaster-next-gen/issues/639), "The Milestone forecast's target layout: date first, a metrics strip, agent cost below". It is the major feature that uses the usage recordings shipped as spec [#489](https://github.com/random11235/forecaster-next-gen/issues/489). It covers his words, what the feature is, where it had got to, the related issues, the route to building it and the questions open with him.

Related: [adlc-serves-the-goal](adlc-serves-the-goal.md), [forecast-page-look](forecast-page-look.md), [retros](retros.md), [handoff-2026-12-31](handoff-2026-12-31.md), [board-next-steps](board-next-steps.md), [stay-in-this-repo](stay-in-this-repo.md), [index](index.md).

## Sources

- Ralph's messages in the EA's session `7b9b42be-1f82-47d0-8527-2bf634e29b6c`, read in its transcript by this page's writer, with their times.
- The final report of a research subagent of that session (`agent-a0a6cb22ee97c2517`), 2026-12-31. This page's writer read the report and not the rest of its transcript. Claims marked "inferred" are that subagent's inferences.
- [#639](https://github.com/random11235/forecaster-next-gen/issues/639) and the states of the related issues and PRs, read with `gh` at 01:23 UTC on 2026-12-31.
- The code at `random11235/forecaster-next-gen@f4abe027`, `origin/main` on 2026-12-31, where a line below says "checked".
- The prototype's source, on the branch under "The prototype".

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

The EA interviewed Ralph on 2026-12-31, after the sections above were written. His words are quoted as he typed them. A subagent then wrote the spec, [#701](https://github.com/random11235/forecaster-next-gen/issues/701), "Spec: The Milestone forecast leads with the date, with a Worth watching strip and Cost below", published that day and labelled `enhancement` only. It supersedes the route's step 3 above in one respect: [#639](https://github.com/random11235/forecaster-next-gen/issues/639) was left open and as labelled, with a [comment](https://github.com/random11235/forecaster-next-gen/issues/639#issuecomment-8243962388) linking the spec.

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

Next step on 2026-12-31: Ralph reviews [#701](https://github.com/random11235/forecaster-next-gen/issues/701), then `/to-tickets`. Nothing was labelled `ready-for-agent`.

## The board (2026-12-31)

- On 2026-12-31 the EA set [#639](https://github.com/random11235/forecaster-next-gen/issues/639) to P0 on the [project board](https://github.com/users/random11235/projects/3), as the goal. Read at 01:23 UTC: Priority P0, Status Ready, and a "Next step" beginning "THE GOAL (set by you on 2026-12-31)". [board-next-steps](board-next-steps.md) has the board's record.

## For the next session

- Open your first report with this goal and the next step on it. On 2026-12-31 that step was Ralph's answers to the five questions.
- Read [#639](https://github.com/random11235/forecaster-next-gen/issues/639) and `origin/main` again before acting; both will have moved.
- (Added later on 2026-12-31: the next step became Ralph's review of spec [#701](https://github.com/random11235/forecaster-next-gen/issues/701), then `/to-tickets`; see "Decisions of 2026-12-31" below.)
- When Ralph answers a question, or a spec replaces [#639](https://github.com/random11235/forecaster-next-gen/issues/639), add the date and the link here, and mark what it supersedes.

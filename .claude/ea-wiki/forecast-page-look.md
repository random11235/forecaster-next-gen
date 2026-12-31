# Forecast page look, and how cost sits on it

A record of a discussion with Ralph on 2026-12-22 about how the Milestone forecast should look once it carries cost. Related: [staged-token-costing](staged-token-costing.md), [489-design-review](489-design-review.md), [factory-coverage-parks](factory-coverage-parks.md), [mcp-prototype](mcp-prototype.md), [waiting-on-ralph](waiting-on-ralph.md).

## Sources

- The prototype canvas "Forecast page or metrics dashboard": https://claude.ai/artifact/7JHD1q1VnhEqJDKNrU5R7b (private to Ralph). Three artboards: A forecast page, B metrics dashboard, C forecast page with a metrics strip. Example data, static, never rendered by the EA.
- Its source files, on 2026-12-22, sat in the git-ignored `reports/prototype-forecast-or-dashboard/project/`. No issue and no `prototype/` branch existed for it on that date. (Superseded: [#639](https://github.com/random11235/forecaster-next-gen/issues/639) was filed for layout C on 2026-12-23, and on 2026-12-31 the source went onto the branch `prototype/639-forecast-layout`, commit `random11235/forecaster-next-gen@7ebcc7e6`, after Ralph named [#639](https://github.com/random11235/forecaster-next-gen/issues/639) the goal; see [goal-639-forecast-layout](goal-639-forecast-layout.md).)
- Three comment threads on that canvas, 2026-12-22.
- The artifact "Token costing use cases": https://claude.ai/artifact/LzVcYJXUGMvV2YBQHdibfD, which the EA reviewed as a product manager on 2026-12-22, adding "Where the opportunity is" and a rivals rating per use case.

## What Ralph said and decided (2026-12-22)

- He thinks EMs are used to sophisticated interfaces, "akin to a metrics dash from new relic", and asked for both looks side by side.
- On seeing them: the dashboard "has lots of lovely data but doesn't look as nice as the other". He wants both, and suggested exporting to a visualising platform as the cheaper way to get the dashboard. He asked for the third artboard (C).
- "Most teams still comprise of significant numbers of humans", so the coster only rules on a pure-agent team. On the EA's remark that the forecast overstates cost on a mixed team, he corrected it: it overstates the token cost but understates the real cost.
- Of three ways to handle that (1 name the figure as agent cost, 2 cost only the share of tickets agents build, 3 add the cost of people), he chose "1 to begin with. 2 adds complexity when we don't yet have the core product."
- He is concerned that the same confidence language for cost and time "will inevitably become confusing".
- He asked for the date-first rework of A and C, which the EA made the same day: the headline carries the date and its confidence only; agent cost is a lower section in plain words ("likely $3,050, up to $3,650", the 50% and 85% figures).
- After the rework and a review pass, he commented on artboard C (date first, a metrics strip, agent cost as a lower section): "I like this". The EA took that as his choice among the three; no issue stated it as the target on that date.
- On 2026-12-23, asked whether to export figures to a visualising platform, he answered "yes". The EA read that as: the dashboard is not built inside the app, and comes from export. Which build exports, to which platform first, and what leaves the machine were not decided that day.

## The EA's view, given to Ralph (2026-12-22)

- Keep the answer-first forecast page; do not build a dashboard inside the app. Add a short strip of metrics now, and export figures to a platform teams already run later.
- The date is the product for every team; cost is a layer on it.
- 85% for the date and 85% for the cost is not 85% for both. The glossary, on that date, read cost "at the same confidence" as the date, each on its own.

## Left open on 2026-12-22

- Whether to export to a visualising platform, and for which build. Ralph raised it; nothing was decided. (Superseded on 2026-12-23: he said yes to exporting; the build and the platform stayed open.)
- Renaming the glossary's "Cost" to "agent cost" in the app. The prototype uses it; no issue was raised.
- A gap the discussion exposed: nothing in the glossary, `docs/design/cost.md`, `docs/design/cost-drawing.md` or `docs/design/prd-v1.md` covered the share of tickets agents build, as of `random11235/forecaster-next-gen@ea35c636`.
- Two offers on the "Token costing use cases" artifact that Ralph had not answered: rewrite its opportunity 2 and move it below opportunity 3; write use case 2's pieces 2 to 4 as a spec issue.

## The export spec (2026-12-23)

- On 2026-12-23 Ralph asked for the export spec to be drafted. The EA filed [#627](https://github.com/random11235/forecaster-next-gen/issues/627), "Spec: Export a milestone's figures to the team's metrics platform", labelled `enhancement` only. It was left without `ready-for-agent` so the factory would not build it while decisions were open.
- The EA's recommendations in it, none accepted by Ralph on that date: a CSV file from both builds, with the forecast ledger's history; a push in OTLP over HTTP from the installed app only, sent when a forecast is logged; one ready-made Grafana dashboard; export off until the EM turns it on; ticket keys sent, titles, people, computers and sessions never.
- Seams proposed: Seam B (`Forecasting`, with a canned sender given at opening) and Seam D for what the costing port gains. Ralph had not confirmed them on that date.
- It was not broken into tickets on that date.
- Later on 2026-12-23 Ralph accepted the three recommendations (file from both builds and push from the installed app; OTLP with a Grafana dashboard first; ticket keys sent, off until turned on). He asked for the tickets to be published, then stopped that before any was, and asked for a `/codebase-design` review of the spec.
- The review, against `random11235/forecaster-next-gen@ea35c636`, changed the spec, and Ralph asked for #627 to be rewritten to it the same day: the export became a module of its own, `export/`, fed plain figure sets by `forecast/`; it sends each time the Milestone forecast is shown, because `logForecast` skips a forecast identical to the last; `Secrets`, which kept one tracker token per team, changes to named secrets; the figure names live in `export/`.
- One of the review's findings was half wrong, and the EA corrected it in the rewrite: the cost log held the cost at each confidence level and the costed setup's measured tokens, not spent so far, so the ledger's history carries dates, tickets remaining and cost only.
- A fact for later: labelling a spec's sub-issues `ready-for-agent` starts nothing; the factory builds a spec's tickets when the spec itself is labelled (`docs/agents/factory.md`).
- On 2026-12-23 Ralph approved the re-cut and the EA published eight tickets as sub-issues of #627, each labelled `enhancement` and `ready-for-agent`, with native blocking edges: [#628](https://github.com/random11235/forecaster-next-gen/issues/628) Export page and file, [#629](https://github.com/random11235/forecaster-next-gen/issues/629) cost and spent so far, [#630](https://github.com/random11235/forecaster-next-gen/issues/630) per-ticket measured usage, [#631](https://github.com/random11235/forecaster-next-gen/issues/631) ledger history, [#632](https://github.com/random11235/forecaster-next-gen/issues/632) named secrets, [#633](https://github.com/random11235/forecaster-next-gen/issues/633) send to an endpoint, [#634](https://github.com/random11235/forecaster-next-gen/issues/634) send on each showing, [#635](https://github.com/random11235/forecaster-next-gen/issues/635) Grafana dashboard. The factory's gate ran on each label and built nothing; #627 itself was not labelled `ready-for-agent` that day.
- Later on 2026-12-23 Ralph asked for #627 to be labelled `ready-for-agent`, which the EA did; the factory started on #628 and had reached #629 within the hour.
- On 2026-12-23 Ralph asked for an issue stating layout C as the target. The EA filed [#639](https://github.com/random11235/forecaster-next-gen/issues/639), labelled `enhancement` only, so neither triage nor the factory acts on it. It lists what he decided and six calls left open (agent cost against the glossary's Cost, "agreed amount", cost per finished ticket, the strip's four figures, a team with no costed setup, the share of tickets agents build). The prototype was still on no `prototype/` branch that day.
- A fact for later: on 2026-12-23 a repository rule refused a direct push to `main` ("Changes must be made through a pull request"), so this page went up as [PR #638](https://github.com/random11235/forecaster-next-gen/pull/638) from `docs/wiki-forecast-page-look`.

## PR #653 assessed (2026-12-23)

- On 2026-12-23 the factory had built all eight tickets on `spec/627` and opened [PR #653](https://github.com/random11235/forecaster-next-gen/pull/653). Ralph said he was unsure what the work delivered, was concerned it added risk for little gain, and was tempted to leave it on its branch semi-permanently. He had not decided that day. (Superseded later on 2026-12-23: he said to split it; see "The split" below.)
- A subagent merged `origin/main` (`506052c9`) into the branch as `fa9f606d`, with no conflicts, and rewrote the PR body. `npm run check` and `npm run coverage:folders` passed locally on it.
- Its findings, as of `random11235/forecaster-next-gen@fa9f606d`:
  - The work delivered a CSV download in both builds and an opt-in OTLP push from the installed app. With export off, showing the forecast made no network request (checked by hand against a local listener).
  - The main risk was migration step 25 (`src/storage/lib/migrations.ts`, the `export_settings` table). `src/storage/sqliteStorage.ts` refused a file from a newer schema, so a revert after release would fail, and `changes/633.md` set a major bump (6.2.0 to 7.0.0).
  - The tracker token's keychain service was unchanged, so there was no secrets migration.
  - Lesser points: in the installed app the figure set was built on every showing, outside the `try` in `src/forecast/lib/forecasting.ts`; `src/export/lib/sending.ts` accepted `http` endpoints; the whole-spec review from [PR #652](https://github.com/random11235/forecaster-next-gen/pull/652) never ran on it, because the PR opened before [#652](https://github.com/random11235/forecaster-next-gen/pull/652) merged; the eight tickets were already closed though nothing was on `main`.
- A split was judged practical: the branch cut at `8fbfec6e` held tickets [#628](https://github.com/random11235/forecaster-next-gen/issues/628) to [#631](https://github.com/random11235/forecaster-next-gen/issues/631) (file download only: no migration, no Secrets change, no network send). That slice was not built or checked that day. (Superseded later on 2026-12-23: it was cut and opened as [PR #656](https://github.com/random11235/forecaster-next-gen/pull/656); see "The split" below.)
- The cost of parking: the next migration step on `main` would also be numbered 25 and force a hand renumber.
- The EA's view, given to Ralph that day: lean towards merging the download half and parking or dropping the push half.

## The split (2026-12-23)

- Later on 2026-12-23 Ralph said "go ahead and split it". A subagent cut the download half (tickets [#628](https://github.com/random11235/forecaster-next-gen/issues/628) to [#631](https://github.com/random11235/forecaster-next-gen/issues/631)) at `8fbfec6e`, merged `origin/main` (`506052c9`) into it and opened [PR #656](https://github.com/random11235/forecaster-next-gen/pull/656) from the branch `export-download-628-631`, head `20160e37`. CI was green on it. It was not merged that day.
- As of `random11235/forecaster-next-gen@20160e37`: no migration step, no change under `src/secrets/`, no added network call and no dependency change. Its change files were 628 to 631 only, all `minor`.
- Merging [#656](https://github.com/random11235/forecaster-next-gen/pull/656) would not start the factory's `close` job: as of `random11235/forecaster-next-gen@506052c9`, `.github/workflows/factory.yml` gated the job on a head ref starting `spec/`, and `factory/factorySpecMerged.ts` required `^spec/([1-9]\d*)$`. Merging [#653](https://github.com/random11235/forecaster-next-gen/pull/653) would still close [#627](https://github.com/random11235/forecaster-next-gen/issues/627) and delete `spec/627`.
- [PR #653](https://github.com/random11235/forecaster-next-gen/pull/653) was converted to a draft on 2026-12-23, with a note at its top that the rest was parked on `spec/627`. No workflow listened for a draft conversion at `506052c9`.
- Seen by hand on 2026-12-23, in the installed build's demo mode: the Export page, and a CSV with finish dates, tickets remaining, cost and the ledger's history.
- Not seen by hand that day: spent so far, tickets finished and the per-ticket usage rows (the demo fixture's milestone tickets carried no usage), and the hosted build's Export page. (Superseded in part on 2026-12-24: the first three were seen by hand in demo mode; the hosted build's Export page was not.)
- The latest forecast appeared twice in the CSV, as the ledger's last entry and as that day's. It was not fixed that day. (Superseded on 2026-12-24: fixed in `65da92a4`; see "PR #656 made ready" below.)
- Left for Ralph on 2026-12-23:
  - Tickets [#632](https://github.com/random11235/forecaster-next-gen/issues/632) to [#635](https://github.com/random11235/forecaster-next-gen/issues/635) were closed though their work was not on `main`.
  - Whether to fix the duplicate row before merging [#656](https://github.com/random11235/forecaster-next-gen/pull/656). (Superseded on 2026-12-24: he asked for it to be fixed; see "PR #656 made ready" below.)
  - After [#656](https://github.com/random11235/forecaster-next-gen/pull/656) merges, `spec/627` would conflict with `main` only on `docs/design/export.md` (take `spec/627`'s side), and its migration step 25 would need renumbering if `main` added a step first.
- A fact for later: on 2026-12-23 demo mode could not show spent so far or per-ticket rows for a milestone, so that part of the export could not be demoed without a real tracker. (Superseded on 2026-12-24: `65da92a4` on [PR #656](https://github.com/random11235/forecaster-next-gen/pull/656) gave the demo milestone usage; not on `main` that day. Superseded later on 2026-12-24: it reached `main` with the merge, `f24dcae4`.)

## PR #656 made ready (2026-12-24)

- On 2026-12-24 Ralph asked for the duplicated row to be fixed and the demo data extended on [PR #656](https://github.com/random11235/forecaster-next-gen/pull/656). A subagent merged `origin/main` into the branch as `947fc96d`, then pushed `ee5fd0ec`, `9fa08e88` and `65da92a4`. Every CI job was green on `65da92a4`. The PR was open and unmerged when the EA session ended that day. (Superseded later on 2026-12-24: Ralph merged it. See "PR #656 merged" below.)
- The duplicate row:
  - The decision log of [#631](https://github.com/random11235/forecaster-next-gen/issues/631) had called it deliberate ("the file holds both"). Ralph's instruction overrode that.
  - As of `random11235/forecaster-next-gen@65da92a4`, each forecast was in the file once. Today's rows were the ones kept, because only they carried spent so far, tickets finished and the per-ticket rows.
  - The same-forecast test was `logForecast`'s own, pulled out as `isLogOf` in `src/forecast/lib/forecastLedger.ts`. The forecast view and `FigureSet` carried an optional `logId`, and `figureFile` in `src/export/lib/figureFile.ts` dropped the history set with today's `logId`.
  - A consequence, told to Ralph on 2026-12-24 and unanswered that day: an unchanged forecast's `when` was the instant the Export page was opened, not when the forecast was first logged.
- The demo data:
  - As of `random11235/forecaster-next-gen@65da92a4`, `DEMO_LAUNCH_RUNS` in `src/connectors/canned/demo.ts` gave 8 of the 9 finished tickets of the demo milestone "Synthetic launch" usage comments. They are the demo tracker's tickets 322 to 329: demo data, not GitHub issues, so they carry no links here. No production code changed for it. (Qualified on 2026-12-24: the review found that wording loose, since `src/connectors/canned/demo.ts` ships with the app; see "PR #656 reviewed" below.)
  - Seen by hand on 2026-12-24 in the installed build's demo mode: spent so far $14.88 at 85% ($10.56 for seven measured tickets, $0.98 of shared usage, $3.34 estimated for two unmeasured), 9 finished, 7 measured.
  - Finished tickets had not shown on 2026-12-23 because the demo recipe's start date (2026-11-02) was after all nine were finished. `docs/agents/demos.md` was changed to 2026-09-01 on the branch.
- Not verified as of 2026-12-24: the hosted build's Export page (tests only), the file opened in a spreadsheet, and the file from a real tracker. No automated test covered the demo's per-ticket figures through costing.
- Facts for later, all as of 2026-12-24:
  - Demo mode fetched prices live from models.dev, so its dollar figures differed by day.
  - With the added runs, the Agent setups demo read nine more usage records, so the screenshots for tickets [#570](https://github.com/random11235/forecaster-next-gen/issues/570), [#599](https://github.com/random11235/forecaster-next-gen/issues/599), [#604](https://github.com/random11235/forecaster-next-gen/issues/604) and [#608](https://github.com/random11235/forecaster-next-gen/issues/608) no longer matched a fresh run.
  - `spec/627` had its own demo milestone, "Costed launch" (from [#635](https://github.com/random11235/forecaster-next-gen/issues/635)), overlapping this one.
  - A trial merge of `65da92a4` into `origin/spec/627` (`fa9f606d`) conflicted only on one sentence of `docs/design/export.md`.
  - `npm run worktree` refused a branch that already existed locally. The subagent made the worktree with `git worktree add` and ran `npm ci` by hand.
- Left open for Ralph on 2026-12-24:
  - Merging [PR #656](https://github.com/random11235/forecaster-next-gen/pull/656). (Superseded later on 2026-12-24: Ralph merged it. See "PR #656 merged" below.)
  - Whether tickets [#632](https://github.com/random11235/forecaster-next-gen/issues/632) to [#635](https://github.com/random11235/forecaster-next-gen/issues/635) stay closed while their work is parked on `spec/627` (draft [PR #653](https://github.com/random11235/forecaster-next-gen/pull/653)).

## PR #656 reviewed (2026-12-24)

- On 2026-12-24 Ralph asked for a code review of [PR #656](https://github.com/random11235/forecaster-next-gen/pull/656). A subagent ran `/code-review` under `docs/agents/review.md` at head `65da92a4` against the merge-base `458d74c7`. It was the PR's first full review: the whole-spec review of [PR #652](https://github.com/random11235/forecaster-next-gen/pull/652) had never run on it. Nobody ran the tests locally for the review; CI was green on the head.
- The verdict: safe to merge as it stood. Standards: 0 high, 0 medium, 16 low. Spec: 0 high, 2 medium, 8 low.
- The two mediums, both as of `random11235/forecaster-next-gen@65da92a4`:
  - `src/forecast/lib/figureSet.ts:60`: `tickets_finished_with_usage` was the costed setup's measured count, not "finished tickets with usage comments" as [#629](https://github.com/random11235/forecaster-next-gen/issues/629) words it. In the demo, 8 tickets carried usage comments, the row said 7, and there were 8 per-ticket rows. The figure matched the screen and `docs/design/export.md`, and the decision log of [#627](https://github.com/random11235/forecaster-next-gen/issues/627) had already flagged the name.
  - `src/export/lib/figureFile.ts:38-39`: after the dedupe, the last forecast's `when` was the instant the page was opened, not when the forecast was logged ([#631](https://github.com/random11235/forecaster-next-gen/issues/631)), so an unchanged forecast got a new `when` with each download. The PR body disclosed it.
- Lows worth keeping, all as of `random11235/forecaster-next-gen@65da92a4`:
  - The whole CSV went into a `data:` href, and the local ledger had no bound (`src/app/exporting.ts:35`). Chrome's limit was not verified.
  - The file had no UTF-8 BOM, so Excel might garble non-ASCII text. The file had never been opened in a spreadsheet.
  - The `ledger_unreadable` row never showed when there was no forecast that day.
  - Reloading `/export` could log a forecast that was never shown.
  - `GLOSSARY.md`'s Export entry listed only the three figures of [#628](https://github.com/random11235/forecaster-next-gen/issues/628), and "figure set" had no entry.
- The PR body's claims, checked against the diff:
  - "No migration step, no stored shape changed, no secret stored, nothing sent" held.
  - Nothing from [#632](https://github.com/random11235/forecaster-next-gen/issues/632) to [#635](https://github.com/random11235/forecaster-next-gen/issues/635) had leaked in.
  - "No production code changed" for the demo data was loose: `src/connectors/canned/demo.ts` ships with the app, though only demo mode reached it.
- The reviewer's view, given on 2026-12-24: settle the two mediums before the push half ([PR #653](https://github.com/random11235/forecaster-next-gen/pull/653)) makes the file's names a contract.
- Ralph had not decided on the merge when this was written on 2026-12-24. (Superseded later on 2026-12-24: he merged it after the review. See "PR #656 merged" below.)
- On 2026-12-24 Ralph asked for a follow-up issue covering the review's two mediums only. The EA raised [#660](https://github.com/random11235/forecaster-next-gen/issues/660) that day, labelled `enhancement` only, so that neither triage nor the factory would act on it.
- On 2026-12-24 a subagent found that [#632](https://github.com/random11235/forecaster-next-gen/issues/632), [#633](https://github.com/random11235/forecaster-next-gen/issues/633), [#634](https://github.com/random11235/forecaster-next-gen/issues/634) and [#635](https://github.com/random11235/forecaster-next-gen/issues/635) had been closed by `random11235`, not by the bot, about a minute after the factory's `merged into spec/627` comment. Whether they stay closed was still Ralph's to decide (see "PR #656 made ready" above). The same subagent's other findings are in [factory-coverage-parks](factory-coverage-parks.md).
- Friction for later agents, met on 2026-12-24:
  - `gh issue view --comments` returned the comments only, so the issue's body needed a second fetch.
  - In zsh, `git show $R:path` failed; it needed `"${R}:path"`.

## PR #656 merged (2026-12-24)

- On 2026-12-24 at 03:35 UTC Ralph merged [PR #656](https://github.com/random11235/forecaster-next-gen/pull/656), after the review above. The merge commit was `random11235/forecaster-next-gen@f24dcae4`, and the PR's head was `65da92a4`, so the duplicate-row fix and the demo milestone's usage reached `main` with it.
- Version 6.3.0 was released from it the same day, as `random11235/forecaster-next-gen@4e8aad2e` (03:39 UTC).
- The review's two mediums were not fixed before the merge; they stayed with [#660](https://github.com/random11235/forecaster-next-gen/issues/660).
- Still open for Ralph when this was written on 2026-12-24: whether tickets [#632](https://github.com/random11235/forecaster-next-gen/issues/632) to [#635](https://github.com/random11235/forecaster-next-gen/issues/635) stay closed while their work is parked on `spec/627` (draft [PR #653](https://github.com/random11235/forecaster-next-gen/pull/653)).

## #660 and PR #653 on 2026-12-29

- On 2026-12-29 [#660](https://github.com/random11235/forecaster-next-gen/issues/660) was open, and draft [PR #653](https://github.com/random11235/forecaster-next-gen/pull/653) waited on what it decides. GitHub showed the PR as conflicting with `main` that day.
- The EA labelled [#660](https://github.com/random11235/forecaster-next-gen/issues/660) `ready-for-human` on 2026-12-29, on Ralph's yes, and put the pair to him as one of nine items. He had not decided when this was written. See [waiting-on-ralph](waiting-on-ralph.md).
- The question of 2026-12-24 above, whether [#632](https://github.com/random11235/forecaster-next-gen/issues/632) to [#635](https://github.com/random11235/forecaster-next-gen/issues/635) stay closed, had by then been raised as [#672](https://github.com/random11235/forecaster-next-gen/issues/672). See [factory-review](factory-review.md).

## The MCP prototype (2026-12-24)

- On 2026-12-24 the other way to more screens was prototyped for [#623](https://github.com/random11235/forecaster-next-gen/issues/623): an MCP server that answers an EM's questions from the forecast's figures. Its record is in [mcp-prototype](mcp-prototype.md). Its recommendation was to offer both, and to build a `whatIf` way in to `forecast/` first, which a screen would need too. Ralph had not decided when that was written.

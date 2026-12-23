# Forecast page look, and how cost sits on it

A record of a discussion with Ralph on 2026-12-22 about how the Milestone forecast should look once it carries cost. Related: [staged-token-costing](staged-token-costing.md), [489-design-review](489-design-review.md).

## Sources

- The prototype canvas "Forecast page or metrics dashboard": https://claude.ai/artifact/7JHD1q1VnhEqJDKNrU5R7b (private to Ralph). Three artboards: A forecast page, B metrics dashboard, C forecast page with a metrics strip. Example data, static, never rendered by the EA.
- Its source files, on 2026-12-22, sat in the git-ignored `reports/prototype-forecast-or-dashboard/project/`. No issue and no `prototype/` branch existed for it on that date.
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

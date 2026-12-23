# Export

Being built: spec [Export a milestone's figures to the team's metrics platform](https://github.com/random11235/forecaster-next-gen/issues/627). Built so far: the Export page and its file (#628). The push to a metrics endpoint, the forecast ledger's history in the file, the cost figures and the Grafana dashboard are still to come.

## The module

`export/` gives out a team's **Export** ([glossary](../../GLOSSARY.md#exporting-figures)). Its one input is a **figure set**: the milestone's figures as the forecast shown gives them, with the names that tell them apart (`forecast/figureSet.ts`, types only). `forecast/` gathers it (`Forecasting.figureSet`) from the same forecast the Milestone forecast view is built from, so the two never disagree. `export/` reads no ledger, costing or tracker, and computes no figure of its own.

`app/` wires it in one file, `app/exporting.ts`, and renders the Export page from `export/`'s view. A build can leave it out, as it can `cost/`: the local server launched with `FORECASTER_EXPORT=off` opens none, and the web build built with `--no-export` swaps that file for one opening none, so it holds no export code. Its dependency rules are in [`architecture-dependency-rules.md`](architecture-dependency-rules.md).

## The Export page

Reached from the Milestone forecast screen ("Export these figures"), not the sidebar, in the local server build and on the hosted page. The shared HTML file has none. It lists what the file holds, each figure by its name, and downloads the file.

## The file

A CSV, long form: one figure per row, so one file holds every figure and a spreadsheet pivots it. Its columns are `when` (the instant the forecast was made), `team`, `milestone`, `figure` (a name below), `confidence_level` (a percent, for a finish date; empty otherwise), `value` and `unit`. A finish date is an ISO calendar date.

A figure the app wouldn't show is left out, never given as zero or a made-up value: a finish date beyond the horizon, and tickets finished where the tracker doesn't give the milestone's finished tickets (the browser build without a connection, or an incomplete read).

## Figures

The names are `export/`'s one list (`src/export/lib/figures.ts`); `test/export/figureNames.test.ts` holds this table against it.

| Name                                     | Figure            | Per                         | Unit    |
| ---------------------------------------- | ----------------- | --------------------------- | ------- |
| `forecaster.milestone.finish_date`       | Finish date       | milestone, confidence level | date    |
| `forecaster.milestone.tickets_remaining` | Tickets remaining | milestone                   | tickets |
| `forecaster.milestone.tickets_finished`  | Tickets finished  | milestone                   | tickets |

With each figure: the team's name, the milestone's name, and when it was forecast. Never a ticket's title, a person, a computer or a session.

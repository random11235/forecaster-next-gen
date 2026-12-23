# Export

Being built: spec [Export a milestone's figures to the team's metrics platform](https://github.com/random11235/forecaster-next-gen/issues/627). Built so far: the Export page and its file (#628), the cost figures in it (#629), and each finished ticket's measured usage (#630). The push to a metrics endpoint, the forecast ledger's history in the file and the Grafana dashboard are still to come.

## The module

`export/` gives out a team's **Export** ([glossary](../../GLOSSARY.md#exporting-figures)). Its one input is a **figure set**: the milestone's figures as the forecast shown gives them, with the names that tell them apart (`forecast/figureSet.ts`, types only). `forecast/` gathers it (`Forecasting.figureSet`) from the same forecast the Milestone forecast view is built from, so the two never disagree. `export/` reads no ledger, costing or tracker, and computes no figure of its own.

`app/` wires it in one file, `app/exporting.ts`, and renders the Export page from `export/`'s view. A build can leave it out, as it can `cost/`: the local server launched with `FORECASTER_EXPORT=off` opens none, and the web build built with `--no-export` swaps that file for one opening none, so it holds no export code. Its dependency rules are in [`architecture-dependency-rules.md`](architecture-dependency-rules.md).

## The Export page

Reached from the Milestone forecast screen ("Export these figures"), not the sidebar, in the local server build and on the hosted page. The shared HTML file has none. It lists what the file holds, each figure by its name, and downloads the file.

## The file

A CSV, long form: one figure per row, so one file holds every figure and a spreadsheet pivots it. Its columns are `when` (the instant the forecast was made), `team`, `milestone`, `figure` (a name below), `confidence_level` (a percent, for a finish date, a cost, and a metered setup's spent so far; empty otherwise), `value`, `unit`, `qualifier`, and, for a per-ticket figure alone, `ticket` (its key), `harness`, `model` and `effort` (the agent setup it counts toward) and `gen_ai.token.type` (the token kind of measured usage: `input`, `output`, `cache_write` or `cache_read`). A finish date is an ISO calendar date; an amount is in US dollars, the unit the Milestone forecast states its cost in, to the cent.

`qualifier` marks spent so far `estimated`, and a subscription's cost at a level whose finish is beyond the horizon `more_than`, as the screen says "more than" it; it is empty otherwise. A metered setup's spent so far has the confidence level the screen states it at (85%); a subscription's has none.

The cost figures come from the costing call that gives the Milestone forecast its cost (`costForecast`), placed in the figure set as the view holds them, so the file and the screen can't differ. Finished tickets with usage comments is the count spent so far gives beside its finished tickets: those with usage comments of the costed setup. A subscription has no such count.

The per-ticket figures come from the same call. Each of the milestone's finished tickets measured for one of the team's metered setups (its usage comments, and this computer's ledger lines, counted once, name that setup's harness, model and effort alone, its shares of a parent's included) has a row of measured usage per token kind and one of what that usage prices to at today's prices, as spent so far prices it. A ticket is named by its key as the tracker shows it (`#12`, `ABC-12`), and its setup by harness, model id and effort. A ticket worked with mixed setups counts toward the costed setup, as spent so far prices it from its own tokens, so the costed setup's tickets' prices sum to the part of spent so far priced from tickets' own tokens. A ticket whose comments name none of the team's setups, a ledger line naming no ticket, and a subscription setup's tickets have no per-ticket row; nor are there any with no costed setup or where spent so far is given no finished tickets. A ticket measured only through its share of a parent's usage, whose own comments weren't read, is named by its id, the only name the app holds for it. A metered setup whose model hasn't every price has its usage rows but no price row.

A figure the app wouldn't show is left out, never given as zero or a made-up value: a finish date beyond the horizon, and tickets finished where the tracker doesn't give the milestone's finished tickets (the browser build without a connection, or an incomplete read). With no costed setup, one that still needs something, or a build or launch without cost, there is no cost figure at all, never one of zero; and spent so far and finished tickets with usage comments are left out where the screen shows no spent so far (no finished tickets given, or none finished yet).

## Figures

The names are `export/`'s one list (`src/export/lib/figures.ts`); `test/export/figureNames.test.ts` holds this table against it.

| Name                                               | Figure                                   | Per                                                                                             | Unit    |
| -------------------------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------- | ------- |
| `forecaster.milestone.finish_date`                 | Finish date                              | milestone, confidence level                                                                     | date    |
| `forecaster.milestone.tickets_remaining`           | Tickets remaining                        | milestone                                                                                       | tickets |
| `forecaster.milestone.tickets_finished`            | Tickets finished                         | milestone                                                                                       | tickets |
| `forecaster.milestone.cost`                        | Cost                                     | milestone, confidence level                                                                     | USD     |
| `forecaster.milestone.spent_so_far`                | Spent so far, estimated                  | milestone                                                                                       | USD     |
| `forecaster.milestone.tickets_finished_with_usage` | Finished tickets with usage comments     | milestone                                                                                       | tickets |
| `forecaster.ticket.token_usage`                    | Measured usage                           | finished ticket’s key, token kind as gen_ai.token.type, agent setup’s harness, model and effort | tokens  |
| `forecaster.ticket.usage_priced`                   | Measured usage priced, at today’s prices | finished ticket’s key, agent setup’s harness, model and effort                                  | USD     |

With each figure: the team's name, the milestone's name, and when it was forecast; with a per-ticket figure, the ticket's key and the agent setup's harness, model and effort. Never a ticket's title, a branch, a person, a computer or a session.

# Export

Being built: spec [Export a milestone's figures to the team's metrics platform](https://github.com/random11235/forecaster-next-gen/issues/627). Built so far: the Export page and its file (#628), the cost figures in it (#629), each finished ticket's measured usage (#630), the forecast ledger's history (#631), sending to a metrics endpoint from the Export page's test (#633), and each time the Milestone forecast is shown (#634). The Grafana dashboard is still to come.

## The module

`export/` gives out a team's **Export** ([glossary](../../GLOSSARY.md#exporting-figures)). Its one input is a **figure set**: the milestone's figures as the forecast shown gives them, with the names that tell them apart (`forecast/figureSet.ts`, types only). `forecast/` gathers it (`Forecasting.figureSet`) from the same forecast the Milestone forecast view is built from, so the two never disagree; and one per forecast in the forecast ledger (`Forecasting.figureHistory`). `export/` reads no ledger, costing or tracker, and computes no figure of its own.

`app/` wires it in one file, `app/exporting.ts`, and renders the Export page from `export/`'s view. A build can leave it out, as it can `cost/`: the local server launched with `FORECASTER_EXPORT=off` opens none, and the web build built with `--no-export` swaps that file for one opening none, so it holds no export code. Its dependency rules are in [`architecture-dependency-rules.md`](architecture-dependency-rules.md).

## The Export page

Reached from the Milestone forecast screen ("Export these figures"), not the sidebar, in the local server build and on the hosted page. The shared HTML file has none. It lists what the file holds, each figure by its name, and downloads the file. Its Send section, in the local server build, turns sending on and off and tests it, beside the names that leave, and says when the last send worked and what went wrong at the last that didn't ([Sending](#sending)); on the hosted page it shows no endpoint or key and says sending needs the installed app.

## The file

A CSV, long form: one figure per row, so one file holds every figure and a spreadsheet pivots it. Its columns are `when` (the instant the forecast was made), `team`, `milestone`, `figure` (a name below), `confidence_level` (a percent, for a finish date, a cost, and a metered setup's spent so far; empty otherwise), `value`, `unit`, `qualifier`, and, for a per-ticket figure alone, `ticket` (its key), `harness`, `model` and `effort` (the agent setup it counts toward) and `gen_ai.token.type` (the token kind of measured usage: `input`, `output`, `cache_write` or `cache_read`), and `release` (the release that made the forecast, package.json's version). A finish date is an ISO calendar date; an amount is in US dollars, the unit the Milestone forecast states its cost in, to the cent.

`qualifier` marks spent so far `estimated`, and a subscription's cost at a level whose finish is beyond the horizon `more_than`, as the screen says "more than" it; it is empty otherwise. A metered setup's spent so far has the confidence level the screen states it at (85%); a subscription's has none.

The cost figures come from the costing call that gives the Milestone forecast its cost (`costForecast`), placed in the figure set as the view holds them, so the file and the screen can't differ. Finished tickets with usage comments is the count spent so far gives beside its finished tickets: those with usage comments of the costed setup. A subscription has no such count.

The per-ticket figures come from the same call. Each of the milestone's finished tickets measured for one of the team's metered setups (its usage comments, and this computer's ledger lines, counted once, name that setup's harness, model and effort alone, its shares of a parent's included) has a row of measured usage per token kind and one of what that usage prices to at today's prices, as spent so far prices it. A ticket is named by its key as the tracker shows it (`#12`, `ABC-12`), and its setup by harness, model id and effort. A ticket worked with mixed setups counts toward the costed setup, as spent so far prices it from its own tokens, so the costed setup's tickets' prices sum to the part of spent so far priced from tickets' own tokens. A ticket whose comments name none of the team's setups, a ledger line naming no ticket, and a subscription setup's tickets have no per-ticket row; nor are there any with no costed setup or where spent so far is given no finished tickets. A ticket measured only through its share of a parent's usage, whose own comments weren't read, is named by its id, the only name the app holds for it. A metered setup whose model hasn't every price has its usage rows but no price row.

A figure the app wouldn't show is left out, never given as zero or a made-up value: a finish date beyond the horizon, and tickets finished where the tracker doesn't give the milestone's finished tickets (the browser build without a connection, or an incomplete read). With no costed setup, one that still needs something, or a build or launch without cost, there is no cost figure at all, never one of zero; and spent so far and finished tickets with usage comments are left out where the screen shows no spent so far (no finished tickets given, or none finished yet).

## The forecast ledger's history

The file starts with the forecast ledger's history (#631): a set of rows for each forecast the team was shown, oldest first, its `when` the instant it was logged and its `release` the release that logged it; then today's figures. A logged forecast holds its case, its result and its cost's own log, so its rows are its finish dates (but one beyond the horizon), its tickets remaining and, where it was costed, its cost at each confidence level as logged, `more_than` where it was. The costing reads that cost out of its log alone (`CostingPort.loggedCosts`), with none of the trials `rerunCost` needs. Spent so far, tickets finished and the per-ticket figures are in no log, so they are today's alone, and a platform builds their history from the day they first arrive. A build or launch without cost gives the history's dates and no cost.

A forecast this version can't read, as one another engine ran, one whose case or result storage can't read (`Ledger.readableForecastLogs` reads each log alone), or one whose cost log another version of the costing wrote, is left out, and a last row, `forecaster.ledger.forecasts_left_out`, says how many were, as of the last forecast. Where storage can't read the ledger at all, there is no history, and that row has no value and the qualifier `ledger_unreadable`. Neither fails the download. The hosted page's ledger is bounded, dropping its oldest forecasts past its limit, so its file holds the forecasts the ledger keeps.

With no forecast today but some logged, the file is the history alone, named for its last forecast.

## Sending

From the installed app alone, an EM sends the figures to the metrics platform the team runs, as OpenTelemetry's OTLP over HTTP with JSON bodies ([ADR 0015](../adr/0015-the-export-pushes-otlp.md)). The export is off until they turn it on, and nothing is sent while it is off. Turning it on takes the endpoint, an `http` or `https` address, kept with the export's settings in the SQLite file (`export_settings`), and its key, kept in the OS keychain as the team's named secret `exportKey`. An endpoint that is no such address, or carries a user or password, is refused, the form shown again with it as typed and the key blank, as no page holds the key. Turning it off deletes the key and forgets the endpoint. `export/` sends (`openSending`), on the settings store, the team's `Secrets` and a `fetch` `app/` hands it; the key goes from `secrets/` to the request and appears in no log, error, page or stored setting.

**Send a test** sends today's figure set, as the Milestone forecast shows it now, as one POST to the endpoint with `/v1/metrics` added to its path, with `Content-Type: application/json` and the key as the `Authorization` header's value, as typed (Grafana Cloud's is `Basic` and its token; none is sent where the key was left blank). The page says what came of it: the platform took the figures (a 2xx, its `partialSuccess` rejecting none); it refused them, with its HTTP status, or refused some; it couldn't be reached; or it didn't answer within 10 seconds, when the request is given up. A redirect is refused, not followed. No message holds the key, or the fetch's own error.

**Each time the Milestone forecast is shown** (#634), with the export on, the installed app sends that forecast's figure set the same way, an unchanged forecast included. Not when a forecast is logged: the ledger skips a forecast identical to the last, so an unchanged forecast would send nothing, and a failed send would never go again. `forecast/` is opened on an optional port, `FiguresShown` (`forecast/figureSet.ts`, types only), and calls it once per showing with the figure set built from the very view the screen shows, so the values sent are the screen's; without a port nothing is called. `export/` implements it (`Sending.sendShown`), and `app/exporting.ts` hands it to the team's handle in the local server build alone; the hosted page has none. The send starts as the forecast is shown and isn't waited on, so the page is never held up; it has the same 10 seconds. A failed or slow send leaves the forecast as it was, and is noted, not sent again: the next showing sends again, and there is no queue. The Send section says when the last send worked and what went wrong at the last that didn't, the test's included, without the key; this is kept in memory, so it starts empty when the app starts, and is forgotten when the export is turned off. A refused form shown again on the Milestone forecast screen is not a showing.

Every figure is a gauge, named as in the table below, its data point at the instant the forecast was made (`timeUnixNano`). A finish date is the Unix seconds of its day's start in UTC (`asInt`, unit `s`); a count is whole (`asInt`, `{ticket}`); an amount is in US dollars to the cent (`asDouble`, `USD`); measured usage is in tokens (`asDouble`, `{token}`). What the file leaves out, the push leaves out. Figures arrive only when someone opens the Milestone forecast, or presses the test, and nothing is sent on a schedule, so a panel built on them should carry the last value forward rather than show a gap between sends. The attributes, `export/`'s one list of them (`src/export/lib/otlp.ts`), which `test/export/figureNames.test.ts` holds this table against:

| Attribute                        | What it is                                       | On       |
| -------------------------------- | ------------------------------------------------ | -------- |
| `service.name`                   | The sender, always forecaster                    | resource |
| `service.version`                | The release that made the forecast               | resource |
| `forecaster.team.name`           | The team’s name                                  | resource |
| `forecaster.milestone.name`      | The milestone’s name                             | resource |
| `forecaster.confidence_level`    | The confidence level, a percent                  | figure   |
| `forecaster.qualifier`           | estimated, or more_than, as the file’s qualifier | figure   |
| `forecaster.ticket.key`          | The finished ticket’s key                        | figure   |
| `forecaster.agent_setup.harness` | The agent setup’s harness                        | figure   |
| `forecaster.agent_setup.model`   | The agent setup’s model                          | figure   |
| `forecaster.agent_setup.effort`  | The agent setup’s effort                         | figure   |
| `gen_ai.token.type`              | The token kind of measured usage                 | figure   |

## Figures

The names are `export/`'s one list (`src/export/lib/figures.ts`); `test/export/figureNames.test.ts` holds this table against it.

| Name                                               | Figure                                                             | Per                                                                                             | Unit      |
| -------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- | --------- |
| `forecaster.milestone.finish_date`                 | Finish date                                                        | milestone, confidence level                                                                     | date      |
| `forecaster.milestone.tickets_remaining`           | Tickets remaining                                                  | milestone                                                                                       | tickets   |
| `forecaster.milestone.tickets_finished`            | Tickets finished                                                   | milestone                                                                                       | tickets   |
| `forecaster.milestone.cost`                        | Cost                                                               | milestone, confidence level                                                                     | USD       |
| `forecaster.milestone.spent_so_far`                | Spent so far, estimated                                            | milestone                                                                                       | USD       |
| `forecaster.milestone.tickets_finished_with_usage` | Finished tickets with usage comments                               | milestone                                                                                       | tickets   |
| `forecaster.ticket.token_usage`                    | Measured usage                                                     | finished ticket’s key, token kind as gen_ai.token.type, agent setup’s harness, model and effort | tokens    |
| `forecaster.ticket.usage_priced`                   | Measured usage priced, at today’s prices                           | finished ticket’s key, agent setup’s harness, model and effort                                  | USD       |
| `forecaster.ledger.forecasts_left_out`             | Forecasts left out of the history, as this version can’t read them | milestone                                                                                       | forecasts |

With each figure: the team's name, the milestone's name, when it was forecast and the release that made it; with a per-ticket figure, the ticket's key and the agent setup's harness, model and effort. Never a ticket's title, a branch, a person, a computer or a session.

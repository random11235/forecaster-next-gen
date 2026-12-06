# Cost forecasting

**Being built: spec [Cost forecasting](https://github.com/random11235/forecaster-next-gen/issues/451).** The module's frame is built (#453): the port with `agentSetupsView`, `openCosting`, the models.dev source, the wiring in both builds, leaving cost out, and its dependency rules. So are agent setups with typed usage and typed prices (#455): the port's `agentSetupsView(context, opening?)` and `submit(context, edit)`, the Agent setups screen's list and its form's four sections, and the cost store (`CostStorage`, migration step 23). So is costing the forecast with a metered setup (#456): the costed setup, the port's `costForecast` and `rerunCost`, the draws over typed ranges, the forecast's headline, date rows and Agent setup section, the ledger's `costLog`, and How it works' section on cost. So is comparing every other setup with the costed one at 85% (#457). The rest is not built yet. This is the design of `cost/`, the module the spec adds, and the screens it gives. The terms are in the [glossary](../../GLOSSARY.md#costing-a-milestone). How `cost/` is tested, Seam D, is in [`architecture-test-seams-cost.md`](architecture-test-seams-cost.md).

## A module of its own

Costing is optional: not every team wants it. So everything that knows about cost lives in `src/cost/`, and the rest of the app reaches it through one port, which `forecast/` defines in its own terms. A build or a launch without `cost/` is the app as it is without cost.

- **What it owns.** Agent setups and the costed setup; prices and the models.dev reader; the usage record format, matching records to setups, measured usage; the cost drawn over each trial and spent so far; the Agent setups and Recording usage views and their edits; its own settings; its part of a logged forecast.
- **Entry points.** `index.ts` (`openCosting({ storage, prices, clock, settings? })`, giving a `Costing` that implements the port); `modelsDev.ts` (the price source, on an injected fetch); `usageRecord.ts` (the record's format, writing and strict parsing, shared with the recorder script); `costStorage.ts` (the `CostStorage` interface, types only).
- **The port, `forecast/costingPort.ts`** (types only):
  - `agentSetupsView(context, opening?)`, `recordingUsageView()`, `submit(context, edit)`: the screens, and each cost edit saved or refused with the screen to show again;
  - `costForecast(input)`: given the engine's kept trials, the case's seed, start date, period length, horizon and percentiles, the milestone's finished tickets since its start date (or none, unconnected) and the context, the figures beside the forecast, what the costed setup needs, its warnings, and a log for the ledger; nothing with no costed setup;
  - `rerunCost(log, trials)`: a logged cost re-run, or refused as another version's.

  The context gives today and, in the local server build, a reader of the tracker's marked comments, which `forecast/` makes through its connection.

- **Wiring.** `openForecasting({ …, costing? })` takes the costing as it takes `connecting`, and `Forecasting.costs` says whether it has one. Only `app/`'s wiring builds one, in `app/costing.ts`, the one file of `app/` that imports `cost/`. The local server leaves it out when launched with `FORECASTER_COST=off`, the web build with `npm run build:web -- --no-cost`, which swaps `app/costing.ts` and the Agent setups screen for files holding no cost code. Without one, the handle offers no cost views, a cost edit throws, the sidebar has no Agent setups, and the forecast has no cost.
- **The engine keeps no cost.** It keeps its trials on request ([`engine.md`](engine.md#kept-trials)), and `cost/` draws over them, so the engine's stored shapes and version don't change.
- **The ledger.** A logged forecast's cost is `cost/`'s own versioned JSON (`costLog`), kept beside the case as text ([`forecast-model-ledger.md`](forecast-model-ledger.md)).

## Drawing cost

The rules come from [How does a trial draw cost?](https://github.com/random11235/forecaster-next-gen/issues/439) and [How is a subscription costed?](https://github.com/random11235/forecaster-next-gen/issues/440). Only the 'when' forecast is costed, and only the one shown, never the runs it is compared with.

- **One usage draw per trial.** Usage per ticket is the milestone's average, so each trial draws it once, not per ticket. A typed range is drawn uniformly, by one `u` shared across the four token kinds and across every setup with typed ranges. Sharing `u` assumes the kinds move together exactly: an approximation, kept because it is simple and makes setups' differences show the setups. Measured tickets are drawn by a Bayesian bootstrap of their average: fresh Dirichlet weights over the setup's tickets each trial, a ticket's four kinds kept together.
- **Its own stream.** Cost draws from its own random stream (`engine/random.ts`), seeded from the case's seed, so it moves no date and is the same for the same case. Every setup in a trial uses that trial's draws.
- **Metered** = the trial's grown remaining work (fractions kept) × drawn usage per kind × price per kind, summed over the kinds. Counted in every trial, those beyond the horizon too, since the engine gives their work. Capacity doesn't change it.
- **Subscription** = seats × fee × months from the start date to the end of the period the trial finishes in, a month being 365.25 / 12 days, part months by their days. A trial beyond the horizon is costed to the horizon's end, marked so: "more than $X".
- **Read at its own percentile.** Each percentile's cost is the cost's own percentile across trials, never the cost of the trials finishing on that percentile's date.
- **Breakdown.** Each kind's share of a trial's metered cost, averaged across trials. The cost per ticket is a typed range's low and high, priced; for measured usage, the 5th to 95th percentile of the trials' drawn averages, priced.
- **Other setups.** Every other setup is costed on the same trials and draws, and given as its 85th percentile less the costed setup's: each its own percentile, so prices a factor apart bill that factor apart. A setup that needs prices or usage is given with what it needs. Only the costed setup's cost is logged.
- **Spent so far**, metered, for the milestone's unmeasured finished tickets = their count × the trial's cost per ticket (its cost ÷ its grown remaining work), read at each percentile. Measured finished tickets are priced from their own records at today's prices.
- **Limits.** At most 20 setups and 20 measured tickets each; usage, prices, seats and fees finite and 0 or more; refused otherwise.

## Setups, prices and measured usage

_Partly built: setups with typed usage and typed prices (#455), and the costed setup (#456). The rest is not built yet: spec [Cost forecasting](https://github.com/random11235/forecaster-next-gen/issues/451)._ The team lists its agent setups (see **Agent setup** in the [glossary](../../GLOSSARY.md)), each a harness, a model and an effort level with a pricing plan and usage per ticket, and picks one, or none, as the costed setup ("Cost the forecast with this setup"; adding a setup costs nothing, and removing the costed one leaves none). With one and a costing, `milestoneForecastView` runs the forecast shown keeping its trials, and passes them with the case to `costForecast`, which draws the cost over them ([Drawing cost](#drawing-cost)); it places what comes back in the view unchanged. Runs the view only compares with (capacity's, each entry's effect, a pace action's) carry no cost.

- **Prices** belong to the model, picked from models.dev's catalogue, and are fetched through the price source given to `openCosting`: when a view is built and the last attempt is more than `priceFetchHours` (24) old (without waiting), and on "Fetch prices again". Only the models the team's metered setups use are saved; the catalogue is kept in memory only. A fetched price is stale `priceStaleDays` (7) after its last successful fetch; a typed one outlasts every fetch and is never stale.
- **Usage per ticket** is typed (four ranges) or measured, its source chosen like pace's. Measured usage is the `measuredUsage.tickets` (20) most recently finished tickets whose usage records match the setup's harness, model and effort exactly, offered once `measuredUsage.offeredFrom` (5) are measured. Below that with Measured chosen, the typed ranges are used, saying so.
- **Spent so far** is shown only with a connected milestone for a metered setup: measured finished tickets priced from their records at today's prices, plus the engine's estimate for the rest. For a subscription it is seats × fee × the months from the start date to today.
- In US dollars only for now.

## Screens

### Cost on the Milestone forecast

_Partly built (#456, #457): the headline, the lede, each date row's bill, and the Agent setup section's split by token kind, cost per ticket and each other setup's difference at 85% (or what it needs), for metered setups with typed usage; or what the costed setup needs. Spent so far, where prices come from, subscriptions and the warnings are not built yet: spec [Cost forecasting](https://github.com/random11235/forecaster-next-gen/issues/451), from the variant B prototype ([Cost on the Milestone forecast screen](https://github.com/random11235/forecaster-next-gen/issues/442))._ With a costed setup, the headline gives the date and the cost as one answer, "Starting 7 Dec 2026: 85% confident of finishing by 22 Mar 2027, for no more than $584", and the lede names the setup and its plan, "AI spend only. In US dollars." Each date row adds "and bills no more than $X" ("more than $X" for a subscription beyond the horizon). A side-column section, **Agent setup**, with Change linking to the Agent setups screen, holds the split by token kind (or the subscription's seats, fee and months to the 85% finish), the cost per ticket ("$X a ticket, typically; low–high"), spent so far (estimated), each other setup's difference at 85% with its plan label, or what it needs, and where prices come from. Stale or delisted prices show in Warnings. With no costed setup, the screen is as above.

### Agent setups

_Partly built (#455, #456): the list, Add a setup (harness, its own effort levels, and the model by provider and id), the four sections with usage and prices typed, saving as they change, Remove, and the costed setup, badged in the list, picked and unpicked at the form's foot. The model picker, subscriptions, measured usage, fetched prices and the notes above the list are not built yet: spec [Cost forecasting](https://github.com/random11235/forecaster-next-gen/issues/451), from the variant B prototype ([Where are agent setups and usage entered?](https://github.com/random11235/forecaster-next-gen/issues/450))._ A screen of its own in the sidebar, between Inputs and How it works. The team's setups are listed on the left, each as harness · model · effort with its plan and usage source, the costed one badged, with Add a setup. The picked setup's form is on the right, in numbered sections saving as they change, as Inputs does:

- **01 Harness and model**: the model picked from models.dev's catalogue, or added by name.
- **02 Pricing plan**: metered, or subscription with seats, fee per seat a month and its as-of date.
- **03 Usage per ticket**: Typed or Measured, with the four ranges, the measured figures and their count, the reads-differently chip, and a link to the Recording usage page.
- **04 Prices**: metered only, read-only behind "Override prices", models.dev's beside the typed.

"Cost the forecast with this setup" and Remove sit at the form's foot. Above the list: when prices were last fetched, "Fetch prices again", when records were last read, "Read records again", and notes on records that match no setup or couldn't be read. Inputs keeps only what drives the date.

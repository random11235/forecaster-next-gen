# Cost forecasting: a module of its own

Part of the design of `cost/`; see [`cost.md`](cost.md), its index.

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
- **Pass-throughs only.** `forecast/`'s cost methods only pass calls on to the costing, adding the context; the Milestone forecast view only runs the engine keeping its trials, gathers the port's input and places what `costForecast` gives, unchanged. No cost logic lives in `forecast/`, so a later module above `forecast/` and `cost/` could call `cost/` directly with the port unchanged (fog on the map [Cost forecasting](https://github.com/random11235/forecaster-next-gen/issues/435): a screens module).
- **The engine keeps no cost.** It keeps its trials on request ([`engine.md`](engine.md#kept-trials)), and `cost/` draws over them, so the engine's stored shapes and version don't change.
- **The ledger.** A logged forecast's cost is `cost/`'s own versioned JSON (`costLog`), kept beside the case as text ([`forecast-model-ledger.md`](forecast-model-ledger.md)).

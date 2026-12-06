# Architecture: Seam D, cost

Part of the test seams; see [`architecture-test-seams.md`](architecture-test-seams.md), whose index is [`architecture.md`](architecture.md).

**Being built: spec [Cost forecasting](https://github.com/random11235/forecaster-next-gen/issues/451).** `test/cost/` and `costingForTest` exist, with `agentSetupsView`, `submit`, `costForecast` and `rerunCost` on hand-written trials (`costForecast.test.ts`), `modelsDev.ts`, and reading usage records through the context's canned marked comments (`usageRecords.test.ts`); the rest of the seam comes with the spec's later tickets. The module is described in [`cost.md`](cost.md).

`test/cost/` tests `cost/` only through its entry points: `openCosting` and the port's methods (`agentSetupsView`, `recordingUsageView`, `submit`, `costForecast`, `rerunCost`), `modelsDev.ts` and `usageRecord.ts`. Each test opens its costing with `costingForTest`, which gives:

- an in-memory cost store: `storage/`'s own (`costStore()`), on an in-memory SQLite file holding the team, so a test arranges only through the module;
- a canned price source the test can change, slow down or fail, counting what it was asked;
- canned marked comments the context's reader answers with, the test changing them between reads;
- a clock the test can move;
- trials written by hand: each trial's remaining work and finish period, so cost is checked without running the engine, and a case's seed, start date, period length, horizon and percentiles.

What a test checks is in the test. The spec lists the cases: the draws for each plan, the same draws for every setup, measured usage and its matching, the breakdown and spent so far, the Agent setups edits and refusals, prices and their fetches, and a logged cost re-run.

`modelsDev.ts` is tested on a recorded `api.json` and a failed fetch; `usageRecord.ts` on records round-tripped and malformed ones refused.

Seam B checks only the wiring: `forecastingForTest` gains a `costing` option, the real `openCosting` on a canned price source, listed in `ALLOWED_BEYOND_SEAM`, and a handle without one shows and logs no cost. `TEST_SEAMS` gains `test/cost/` with `cost/`'s entry points.

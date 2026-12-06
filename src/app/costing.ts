// app/'s wiring of costing, for both builds: the one file of app/ that imports cost/ (docs/design/cost.md). The local
// server leaves it unused when launched with `FORECASTER_COST=off`; the web build built with `--no-cost` swaps this
// file, and the Agent setups screen's, for ones holding no cost code (scripts/buildWeb.ts).
import { openCosting } from '../cost/index.js'
import { modelsDevPrices } from '../cost/modelsDev.js'
import type { CostStorage } from '../cost/costStorage.js'
import type { Clock, CostingPort } from '../forecast/index.js'

/** The team's costing, on what `storage` keeps of cost and models.dev's prices fetched with `fetch`; none in a build without cost. */
export function openAppCosting(storage: CostStorage, fetch: typeof globalThis.fetch, clock: Clock): CostingPort | undefined {
  return openCosting({ storage, prices: modelsDevPrices(fetch), clock })
}

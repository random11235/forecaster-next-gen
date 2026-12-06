// app/'s wiring of costing, for both builds: the one file of app/ that imports cost/ (docs/design/cost.md). The local
// server leaves it unused when launched with `FORECASTER_COST=off`; the web build built with `--no-cost` swaps this
// file, and the Agent setups screen's, for ones holding no cost code (scripts/buildWeb.ts).
import { openCosting } from '../cost/index.js'
import { modelsDevPrices } from '../cost/modelsDev.js'
import type { Clock, CostingPort } from '../forecast/index.js'
import type { CostStoring } from '../storage/storage.js'

/**
 * The team's costing, on `storage`'s cost store, opened here, and models.dev's prices fetched with `fetch`; none in a
 * build without cost, which never opens the cost store.
 */
export function openAppCosting(storage: CostStoring, fetch: typeof globalThis.fetch, clock: Clock): CostingPort | undefined {
  return openCosting({ storage: storage.costStore(), prices: modelsDevPrices(fetch), clock })
}

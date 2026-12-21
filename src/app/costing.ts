// app/'s wiring of costing, for both builds: the one file of app/ that imports cost/ (docs/design/cost.md). The local
// server leaves it unused when launched with `FORECASTER_COST=off`; the web build built with `--no-cost` swaps this
// file, and the Agent setups screen's, for ones holding no cost code (scripts/buildWeb.ts).
import { openCosting } from '../cost/index.js'
import { modelsDevPrices } from '../cost/modelsDev.js'
import { writeUsageRecord, type UsageRecord } from '../cost/usageRecord.js'
import type { Clock, CostContext, CostingPort } from '../forecast/index.js'
import type { CostStoring } from '../storage/storage.js'

/**
 * The team's costing, on `storage`'s cost store, opened here, and models.dev's prices fetched with `fetch`; none in a
 * build without cost, which never opens the cost store. Where this computer records usage, `ledger` reads its ledger
 * through recording/, handed to cost/ through the costing port with each call that counts usage (spec #489, "Counted
 * at once"), so the developer's own runs count as soon as they are recorded; and `exported`, its export log's run ids,
 * the usage comments its lines were posted as, which the tracker's comments then count nowhere beside them (#606).
 */
export function openAppCosting(
  storage: CostStoring,
  fetch: typeof globalThis.fetch,
  clock: Clock,
  ledger?: () => Promise<readonly UsageRecord[]>,
  exported: () => Promise<readonly string[]> = async () => [],
): CostingPort | undefined {
  const costing = openCosting({ storage: storage.costStore(), prices: modelsDevPrices(fetch), clock })
  if (!ledger) return costing
  const lines = async () => (await ledger()).map(writeUsageRecord)
  // only a context that reads the tracker counts usage: the browser build's reads none, and is handed no ledger
  const withLedger = (context: CostContext): CostContext => (context.readMarked ? { ...context, ledger: lines, exported } : context)
  return {
    ...costing,
    agentSetupsView: (context, opening) => costing.agentSetupsView(withLedger(context), opening),
    recordingUsageView: (context) => costing.recordingUsageView(withLedger(context)),
    submit: (context, edit) => costing.submit(withLedger(context), edit),
    readRecords: (context) => costing.readRecords(withLedger(context)),
    costForecast: (input) => costing.costForecast({ ...input, context: withLedger(input.context) }),
  }
}

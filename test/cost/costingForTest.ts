import { openCosting, type CatalogueRead, type CostContext, type Costing, type CostSettings, type PriceSource } from '../../src/cost/index.js'
import { openSqliteStorage } from '../../src/storage/sqliteStorage.js'

// Seam D's one arrangement (docs/design/architecture-test-seams-cost.md): the costing itself, opened as app/'s wiring
// opens it, on storage/'s cost store in an in-memory SQLite file holding the team, a canned price source the test can
// change or fail, and a clock the test can move. Seam D's tests open their costing here, and call it with `context`, as the team's handle does.

/** The instant the clock reads unless given. */
export const NOW = '2026-12-06T09:00:00Z'

/** The team the context names. */
export const TEAM = 'team'

/** A price source answering with what the test sets, counting how often it was read. */
export interface CannedPrices extends PriceSource {
  answer: CatalogueRead
  reads: number
}

/** The costing itself, and what the test arranges and moves it with. */
export interface CostingForTest extends Costing {
  prices: CannedPrices
  /** What the team's handle calls the costing with: the team, and today, the clock's date in UTC, the zone the test's clock is in. */
  readonly context: CostContext
  /** Moves the clock to `now`. */
  at(now: string): void
}

export function costingForTest(options: { now?: string; settings?: CostSettings } = {}): CostingForTest {
  let now = options.now ?? NOW
  // the team its setups belong to, as the team's handle adds it on first launch
  const stored = openSqliteStorage(':memory:')
  stored.saveTeam({ id: TEAM, name: 'My team', source: 'manual', sourceRef: '', installedAt: now })
  const storage = stored.costStore()
  const prices: CannedPrices = {
    answer: { ok: true, models: [] },
    reads: 0,
    async read() {
      prices.reads += 1
      return prices.answer
    },
  }
  const costing = openCosting({ storage, prices, clock: { now: () => now }, ...(options.settings && { settings: options.settings }) })
  return {
    ...costing,
    prices,
    get context() {
      return { teamId: TEAM, today: now.slice(0, 10) }
    },
    at: (later) => void (now = later),
  }
}

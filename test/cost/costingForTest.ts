import {
  openCosting,
  type CatalogueRead,
  type CostContext,
  type Costing,
  type CostSettings,
  type MarkedTicketsRead,
  type PriceSource,
  type TicketByRef,
} from '../../src/cost/index.js'
import { openSqliteStorage } from '../../src/storage/sqliteStorage.js'

// Seam D's one arrangement (docs/design/architecture-test-seams-cost.md): the costing itself, opened as app/'s wiring
// opens it, on storage/'s cost store in an in-memory SQLite file holding the team, a canned price source the test can
// change or fail, canned marked comments the test can change between reads, and a clock the test can move. Seam D's tests open their costing here, and call it with `context`, as the team's handle does.

/** The instant the clock reads unless given. */
export const NOW = '2026-12-06T09:00:00Z'

/** The team the context names. */
export const TEAM = 'team'

/** A price source answering with what the test sets, counting how often it was read; held, it answers only once released. */
export interface CannedPrices extends PriceSource {
  answer: CatalogueRead
  reads: number
  /** Holds every read until the function it gives is called, when each answers with `answer` as it is then. */
  hold(): () => void
}

/** The costing itself, and what the test arranges and moves it with. */
export interface CostingForTest extends Costing {
  prices: CannedPrices
  /**
   * What the team's handle calls the costing with in the local server build: the team, today, the clock's date in UTC,
   * the zone the test's clock is in, and a reader of the tracker's marked comments answering with `marked`,
   * this computer's ledger, and a read of tickets by ref answering from `byRef`.
   */
  readonly context: CostContext
  /** What the browser build's handle calls it with: the team and today, reading no tracker. */
  readonly browserContext: CostContext
  /** What the context's reader answers with, as it is when read: no tickets unless set. */
  marked: MarkedTicketsRead
  /** The markers the reader was asked for, in order. */
  markers: string[]
  /** This computer's ledger, its lines as written, which the local build's context hands over as it is when read; handed none unless set. */
  ledger?: string[]
  /** The run ids in this computer's export log, handed beside the ledger: none unless set. */
  exported?: string[]
  /** The tickets the context's read by ref finds among, each by the ref its url ends with: none unless set. */
  byRef: TicketByRef[]
  /** The refs each read by ref asked for, in order. */
  refsAsked: string[][]
  /** Set, each read by ref fails so. */
  byRefFails?: 'unavailable' | 'unauthorised'
  /** Moves the clock to `now`. */
  at(now: string): void
}

export function costingForTest(options: { now?: string; settings?: CostSettings } = {}): CostingForTest {
  let now = options.now ?? NOW
  // the team its setups belong to, as the team's handle adds it on first launch
  const stored = openSqliteStorage(':memory:')
  stored.saveTeam({ id: TEAM, name: 'My team', source: 'manual', sourceRef: '', installedAt: now })
  const storage = stored.costStore()
  let held: Promise<void> | undefined
  const prices: CannedPrices = {
    answer: { ok: true, models: [] },
    reads: 0,
    async read() {
      prices.reads += 1
      await held
      return prices.answer
    },
    hold() {
      let release = () => {}
      held = new Promise((resolve) => (release = resolve))
      return () => {
        held = undefined
        release()
      }
    },
  }
  const costing = openCosting({ storage, prices, clock: { now: () => now }, ...(options.settings && { settings: options.settings }) })
  const test: CostingForTest = {
    ...costing,
    prices,
    marked: { ok: true, tickets: [], incomplete: false },
    markers: [],
    byRef: [],
    refsAsked: [],
    get context() {
      return {
        ...test.browserContext,
        readMarked: async (marker: string) => (test.markers.push(marker), structuredClone(test.marked)),
        ...(test.ledger && { ledger: async () => [...(test.ledger ?? [])] }),
        ...(test.exported && { exported: async () => [...(test.exported ?? [])] }),
        readTickets: async (refs: readonly string[]) => {
          test.refsAsked.push([...refs])
          if (test.byRefFails) return { ok: false as const, failure: test.byRefFails }
          return { ok: true as const, tickets: refs.flatMap((ref) => test.byRef.filter(({ url }) => url.endsWith(`/${ref}`))) }
        },
      }
    },
    get browserContext() {
      return { teamId: TEAM, today: now.slice(0, 10) }
    },
    at: (later) => void (now = later),
  }
  return test
}

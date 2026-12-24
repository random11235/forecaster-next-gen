// cost/'s one entry point for the app (docs/design/cost.md, Seam D): `openCosting`, giving a `Costing` that implements
// the port forecast/ defines (forecast/costingPort.ts), and what it is opened on. Only app/'s wiring opens one. Its
// other entry points are the models.dev price source (modelsDev.ts) and what storage/ implements (costStorage.ts).
import type {
  AgentSetupsView,
  CostContext,
  CostEdit,
  CostForecastInput,
  CostingPort,
  CostTrial,
  FinishedTicket,
  MarkedTicket,
  MarkedTicketsRead,
  TicketByRef,
  TicketsByRefRead,
} from '../forecast/costingPort.js'
import type { CostStorage } from './costStorage.js'
import { agentSetupsView, submitCostEdit, type Kept } from './lib/agentSetups.js'
import { ledgerUsage } from './lib/ledgerUsage.js'
import { costForecast, loggedCosts, rerunCost } from './lib/costForecast.js'
import { openPriceBook } from './lib/priceBook.js'
import { recordingUsageView } from './lib/recordingUsage.js'
import { readRecords } from './lib/usageRecords.js'
import type { PriceSource } from './lib/prices.js'
import { DEFAULT_COST_SETTINGS, type CostSettings } from './lib/settings.js'

export type {
  AgentSetupsView,
  CostContext,
  CostEdit,
  CostForecastInput,
  CostTrial,
  FinishedTicket,
  MarkedTicket,
  MarkedTicketsRead,
  TicketByRef,
  TicketsByRefRead,
}
export type { CatalogueModel, CatalogueRead, PriceSource, TokenKind } from './lib/prices.js'
export { DEFAULT_COST_SETTINGS, type CostSettings }

/** The time, as the EM's computer tells it: the UTC instant now. */
export interface CostClock {
  now(): string
}

/** What a costing is opened on: where it stores, where prices come from, the clock, and its settings (`DEFAULT_COST_SETTINGS` unless given). */
export interface CostingOptions {
  storage: CostStorage
  prices: PriceSource
  clock: CostClock
  settings?: CostSettings
}

/** The team's costing, which the team's handle passes its cost calls on to. */
export type Costing = CostingPort

/**
 * The team's costing: its agent setups, the one it costs with, and its models' prices, kept in `storage`, those
 * fetched read from `prices` (models.dev's catalogue, held in memory only); and the forecast's cost drawn over its
 * trials. The Agent setups screen waits for a fetch that is due, since its model picker needs the catalogue; the
 * forecast only starts one, and costs at the prices last saved. Usage records are read through the context's reader of
 * the tracker's marked comments, with the milestone's reads and on "Read records again", keeping only their fields.
 */
export function openCosting({ storage, prices, clock, settings = DEFAULT_COST_SETTINGS }: CostingOptions): Costing {
  const book = openPriceBook(storage, prices, () => clock.now(), settings)
  const now = () => clock.now()
  const kept = { storage, book, now, settings }
  // this computer's ledger, read again on each call that counts usage, so a line counts as soon as it is written
  // and its export log, whose usage comments its lines already count
  const keptFor = async ({ ledger, exported }: CostContext): Promise<Kept> =>
    ledger ? { ...kept, ledger: ledgerUsage(await ledger(), exported ? await exported() : []) } : kept
  return {
    async agentSetupsView(context, opening) {
      await book.fetchForPicker(context.teamId)
      return agentSetupsView(await keptFor(context), context, opening)
    },
    recordingUsageView: async (context) => recordingUsageView(storage, context),
    submit: async (context, edit) => submitCostEdit(await keptFor(context), context, edit),
    readRecords: async (context) => readRecords(storage, context, now()),
    async costForecast(input) {
      book.startIfDue(input.context.teamId)
      return costForecast(await keptFor(input.context), input)
    },
    rerunCost: async (log, trials) => rerunCost(log, trials),
    loggedCosts: async (log) => loggedCosts(log),
  }
}

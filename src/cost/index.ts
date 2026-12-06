// cost/'s one entry point for the app (docs/design/cost.md, Seam D): `openCosting`, giving a `Costing` that implements
// the port forecast/ defines (forecast/costingPort.ts), and what it is opened on. Only app/'s wiring opens one. Its
// other entry points are the models.dev price source (modelsDev.ts) and what storage/ implements (costStorage.ts).
import type { AgentSetupsView, CostContext, CostEdit, CostingPort } from '../forecast/costingPort.js'
import type { CostStorage } from './costStorage.js'
import { agentSetupsView, submitCostEdit } from './lib/agentSetups.js'
import type { PriceSource } from './lib/prices.js'
import { DEFAULT_COST_SETTINGS, type CostSettings } from './lib/settings.js'

export type { AgentSetupsView, CostContext, CostEdit }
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
 * The team's costing: its agent setups, and its models' typed prices, kept in `storage`. It reads neither its prices'
 * source nor the clock yet: nothing is fetched or costed until later tickets of spec #451.
 */
export function openCosting({ storage }: CostingOptions): Costing {
  return {
    agentSetupsView: async (context, opening) => agentSetupsView(storage, context, opening),
    submit: async (context, edit) => submitCostEdit(storage, context, edit),
  }
}

// cost/'s one entry point for the app (docs/design/cost.md, Seam D): `openCosting`, giving a `Costing` that implements
// the port forecast/ defines (forecast/costingPort.ts), and what it is opened on. Only app/'s wiring opens one. Its
// other entry points are the models.dev price source (modelsDev.ts) and what storage/ implements (costStorage.ts).
import type { AgentSetupsView, CostContext, CostingPort } from '../forecast/costingPort.js'
import type { CostStorage } from './costStorage.js'
import type { PriceSource } from './lib/prices.js'
import { DEFAULT_COST_SETTINGS, type CostSettings } from './lib/settings.js'

export type { AgentSetupsView, CostContext }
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
 * The team's costing. It holds nothing yet: the Agent setups screen lists no setups, until the EM can add one (spec
 * #451), and it reads neither its storage, its prices nor the clock.
 */
export function openCosting(_options: CostingOptions): Costing {
  return {
    agentSetupsView: async () => ({ setups: [] }),
  }
}

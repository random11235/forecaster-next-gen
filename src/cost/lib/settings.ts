/** cost/'s own settings; the single source of the defaults docs/design/cost.md names. Not yet editable. */
export interface CostSettings {
  /** How many measured tickets a setup needs before Measured is offered, and how many of the latest it uses. */
  measuredUsage: { offeredFrom: number; tickets: number }
  /** How many days after its last successful fetch a fetched price is stale. */
  priceStaleDays: number
  /** How many hours after the last fetch prices are fetched again. */
  priceFetchHours: number
}

export const DEFAULT_COST_SETTINGS: CostSettings = {
  measuredUsage: { offeredFrom: 5, tickets: 20 },
  priceStaleDays: 7,
  priceFetchHours: 24,
}

// Costing's terms the port's types are built from (forecast/costingPort.ts): types only.

/** The four kinds of token a model bills, each at its own price. */
export type TokenKind = 'input' | 'output' | 'cacheWrite' | 'cacheRead'

/**
 * What a setup needs before it can be costed: metered, usage per ticket, all four ranges, and its model's four prices;
 * a subscription, its seats and its fee per seat a month.
 */
export type SetupNeed = 'usage' | 'prices' | 'seatsAndFee'

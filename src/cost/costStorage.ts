// Where cost/ keeps what it stores, which storage/ implements: types only, so storage/ imports it with `import type`
// and nothing else of cost/ (docs/design/cost.md). It keeps the team's agent setups, the costed setup and its models'
// prices, each fetched from models.dev or typed, the last fetch of them, and each setup's plan (spec #451).
import type { TokenKind } from '../forecast/costingPort.js'

export type { TokenKind }

/** The harnesses a setup is built with: Claude Code or Codex. */
export type Harness = 'claudeCode' | 'codex'

/** The effort levels the harnesses have between them; each harness has its own (cost/lib/harnesses.ts). */
export type Effort = 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max'

/** How a setup is paid for: per token, at its model's prices; or by subscription, seats × a fee per seat a month. */
export type PricingPlan = 'metered' | 'subscription'

/** A model, by its provider's id and its own, as models.dev names them: `anthropic`, `claude-opus-5-5`. */
export interface ModelRef {
  provider: string
  id: string
}

/** A range of tokens, each end a whole number 0 or more, or not typed yet. */
export interface StoredTokenRange {
  low: number | undefined
  high: number | undefined
}

/** One of the team's agent setups, numbered from 1 in the order added: a number is never given again, once removed. */
export interface StoredAgentSetup {
  id: number
  harness: Harness
  model: ModelRef
  effort: Effort
  plan: PricingPlan
  /** Usage per ticket, typed: a range per kind of token. */
  usage: Record<TokenKind, StoredTokenRange>
  /** A subscription's seats, a whole number 0 or more, and its fee per seat a month in US dollars, as of `feeAsOf` (`YYYY-MM-DD`); each none until typed, and kept while metered. */
  subscription: StoredSubscription
}

export interface StoredSubscription {
  seats: number | undefined
  fee: number | undefined
  feeAsOf: string | undefined
}

/** A model's price per million tokens of each kind, in US dollars; none yet where undefined. */
export type ModelPrices = Record<TokenKind, number | undefined>

/** One kind's price for a model, per million tokens in US dollars: as typed and when (the instant), and as last fetched; each none until then. */
export interface StoredPrice {
  typed: number | undefined
  typedAt: string | undefined
  fetched: number | undefined
}

/**
 * A model's prices, kind by kind, and when they were last fetched successfully (the instant), none until fetched; and
 * whether the last catalogue fetched after them no longer listed the model.
 */
export interface StoredModelPrices {
  prices: Record<TokenKind, StoredPrice>
  fetchedAt: string | undefined
  delisted: boolean
}

/** The team's last fetch of prices: when it was tried, when one last succeeded, and why the last one failed, if it did. */
export interface StoredPriceFetch {
  attemptedAt: string
  succeededAt: string | undefined
  failure: string | undefined
}

/** What cost/ stores, by team. */
export interface CostStorage {
  /** The team's agent setups, in the order added. */
  agentSetups(teamId: string): StoredAgentSetup[]
  /** Adds the setup, numbered after every setup the team has added, removed or not, and gives it back numbered. */
  addAgentSetup(teamId: string, setup: Omit<StoredAgentSetup, 'id'>): StoredAgentSetup
  /** Replaces the team's setup with the same id; one it hasn't, removed, stays removed. */
  saveAgentSetup(teamId: string, setup: StoredAgentSetup): void
  /** Removes the team's setup `id`, if it has it. */
  removeAgentSetup(teamId: string, id: number): void
  /** The model's prices, typed and fetched, for the team: none of either until saved. */
  modelPrices(teamId: string, model: ModelRef): StoredModelPrices
  /** Replaces the model's prices, for the team. */
  saveModelPrices(teamId: string, model: ModelRef, prices: StoredModelPrices): void
  /** The team's last fetch of prices; none until it first fetches. */
  priceFetch(teamId: string): StoredPriceFetch | undefined
  /** Replaces the team's last fetch of prices. */
  savePriceFetch(teamId: string, fetch: StoredPriceFetch): void
  /** The number of the setup the team costs its forecast with, as last saved: none until it picks one. */
  costedSetup(teamId: string): number | undefined
  /** Saves the setup the team costs its forecast with, or none. */
  saveCostedSetup(teamId: string, id: number | undefined): void
}

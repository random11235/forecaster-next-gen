// Where cost/ keeps what it stores, which storage/ implements: types only, so storage/ imports it with `import type`
// and nothing else of cost/ (docs/design/cost.md). It keeps the team's agent setups, the costed setup and its models'
// typed prices, and each setup's plan; fetched prices join it with the ticket that fetches them (spec #451).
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

/** A model's price per million tokens of each kind, in US dollars, typed; not typed yet where undefined. */
export type ModelPrices = Record<TokenKind, number | undefined>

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
  /** The model's prices, as the team typed them: none typed until it types one. */
  modelPrices(teamId: string, model: ModelRef): ModelPrices
  /** Replaces the model's prices, for the team. */
  saveModelPrices(teamId: string, model: ModelRef, prices: ModelPrices): void
  /** The number of the setup the team costs its forecast with, as last saved: none until it picks one. */
  costedSetup(teamId: string): number | undefined
  /** Saves the setup the team costs its forecast with, or none. */
  saveCostedSetup(teamId: string, id: number | undefined): void
}

// Where cost/ keeps what it stores, which storage/ implements: types only, so storage/ imports it with `import type`
// and nothing else of cost/ (docs/design/cost.md). It keeps the team's agent setups, the costed setup and its models'
// prices, each fetched from models.dev or typed, the last fetch of them, each setup's plan, and the usage records last
// read from the tracker (spec #451).
import type { TokenKind, UsageSource } from '../forecast/costingPort.js'

export type { TokenKind, UsageSource }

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
  /** Usage per ticket, typed: a range per kind of token, kept while measured usage is used. */
  usage: Record<TokenKind, StoredTokenRange>
  /** Where usage per ticket comes from: the typed ranges, or the setup's measured tickets once it has enough. */
  usageSource: UsageSource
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

/** One model a run used, by its provider and id as models.dev names them, and the tokens of each kind it used. */
export interface UsageCommentModel {
  provider: string
  id: string
  tokens: Record<TokenKind, number>
}

/** What a run used: its tokens by kind per model, which harness (and its version) at which effort, the run's id and when it ran. */
export interface UsageComment {
  version: 1
  /** The run's id, Claude Code's `session_id`: two records with the same one are the same run. */
  runId: string
  /** When the run was recorded, a UTC instant. */
  timestamp: string
  harness: Harness
  harnessVersion: string
  effort: Effort
  /** At least one, each model once, in order of provider, then id. */
  models: UsageCommentModel[]
}

/**
 * A finished ticket with usage records, as last read: its id, where the tracker shows it, when it finished, the records
 * its marked comments hold, and how many of them couldn't be read. Only the records' fields, never a comment's text or author.
 */
export interface StoredRecordedTicket {
  id: string
  url: string
  finishedAt: string
  records: UsageComment[]
  unreadable: number
}

/**
 * The team's usage records as last read from the tracker, when (the instant; none before a read succeeds), and why the
 * last read failed, if one failed since.
 */
export interface StoredUsageRecords {
  readAt: string | undefined
  tickets: StoredRecordedTicket[]
  failed: { at: string; reason: string } | undefined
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
  /** The team's usage records as last read; none until it first reads them. */
  usageRecords(teamId: string): StoredUsageRecords | undefined
  /** Replaces the team's usage records, as read. */
  saveUsageRecords(teamId: string, records: StoredUsageRecords): void
}

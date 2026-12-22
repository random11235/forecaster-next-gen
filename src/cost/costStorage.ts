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

/**
 * A usage comment: what a run used, or one session's part of it on one ticket, as its ticket's comment holds it. Its
 * tokens by kind per model, which harness (and its version) at which effort, its run id and when it ran. The
 * command-line recorder's are version 1; those exported from a ledger's usage records version 2, naming their ticket,
 * their effort none where the records named none.
 */
export type UsageComment = UsageCommentV1 | UsageCommentV2

/** A usage comment the command-line recorder writes, for a whole run. */
export interface UsageCommentV1 {
  version: 1
  /** The run's id, Claude Code's `session_id`, with no `/`: two comments with the same one are the same run. */
  runId: string
  /** When the run was recorded, a UTC instant. */
  timestamp: string
  harness: Harness
  harnessVersion: string
  effort: Effort
  /** At least one, each model once, in order of provider, then id. */
  models: UsageCommentModel[]
}

/** A usage comment exported from a ledger: one session's lines on one ticket, summed per model. */
export interface UsageCommentV2 {
  version: 2
  /** The sha256 hex of the session's id, a `/` and a uuid given when the comment was made. */
  runId: string
  /** The ticket it was exported for: read from another, it is unreadable. */
  ticket: UsageTicket
  /** When its latest response happened, a UTC instant. */
  timestamp: string
  harness: Harness
  harnessVersion: string
  /** None where its records named none: then it matches no agent setup, though its tokens count toward its ticket. */
  effort: Effort | null
  /** At least one, each model once, in order of provider, then id. */
  models: UsageCommentModel[]
  /** `ci` where the CI step posted it, from lines it recorded on a runner, so the page can say when CI last recorded; none otherwise. */
  recorder?: 'ci'
}

/** A ticket a usage record names: a GitHub repo's issue by its number, or a Jira site's issue by its key. */
export type UsageTicket =
  | { tracker: 'github'; /** `<owner>/<repo>` */ project: string; /** The issue's number. */ ref: string }
  | {
      tracker: 'jira'
      /** The site's host, `acme.atlassian.net`. */ site: string
      /** The project's key. */ project: string
      /** The issue's key. */ ref: string
    }

/**
 * A finished ticket with usage records, or a parent finished or not, as last read: its id, where the tracker shows it,
 * when it finished, the records its marked comments hold, and how many of them couldn't be read; a parent's leaves.
 * Only the records' fields, never a comment's text or author.
 */
export interface StoredRecordedTicket {
  id: string
  url: string
  /** None for a parent not finished. */
  finishedAt?: string
  records: UsageComment[]
  unreadable: number
  /**
   * A parent's leaves beneath it, through any sub-parents, finished or not, as last read; none on a ticket with no
   * children. A parent's records are shared usage (ADR 0012), spread over its finished leaves when they are used.
   */
  leaves?: StoredLeaf[]
}

/** A leaf beneath a parent: its id, and when it finished, none while it is open. */
export interface StoredLeaf {
  id: string
  finishedAt?: string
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

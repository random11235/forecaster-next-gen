// The cost of a forecast, as the costing gives it through the port (forecast/costingPort.ts): types only.
import type { SetupNeed, TokenKind } from './costTerms.js'

/** One trial of the forecast, as the engine keeps it: its grown remaining work, fractions kept, and the period it finished in, none beyond the horizon. */
export interface CostTrial {
  remaining: number
  finishPeriod: number | null
}

/** One of the milestone's finished tickets, as its query's read gives it: its id, as the tracker's marked comments give it too, and when it finished. */
export interface FinishedTicket {
  id: string
  /** The UTC instant of its last finish. */
  finishedAt: string
}

/**
 * What the costed setup bills, at one confidence level: no more than `dollars` in `percent`% of the trials; or, where
 * the level lands on a trial beyond the horizon, a subscription costed to the horizon, more than `dollars`.
 */
export interface CostAtPercent {
  percent: number
  dollars: number
  moreThan?: true
}

/** One kind of token's share of the cost, from 0 to 1, by the name the screen gives it. */
export interface KindShare {
  kind: TokenKind
  name: string
  share: number
}

/** The costed setup, by its number and name, with its pricing plan as the forecast says it: `metered`, or `subscription · 4 seats × $100/mo, prorated`. */
export interface CostedSetup {
  id: number
  name: string
  plan: string
}

/**
 * Another of the team's setups, beside the costed one: how much more (or, negative, less) it would bill than the costed
 * setup at the level they are compared at, each read as its own percentile over the same trials and draws; or what it
 * needs first.
 */
export type OtherSetupCost =
  /** `toHorizon`: a subscription, this or the costed one, billed only to the horizon, as the level lands beyond it. */
  { kind: 'differs'; setup: CostedSetup; dollars: number; toHorizon?: true } | { kind: 'needs'; setup: CostedSetup; needs: readonly SetupNeed[] }

/** What a metered costed setup's cost comes from: split by token kind, and per ticket. */
export interface MeteredBreakdown {
  billing: 'metered'
  /** Each kind's share of the cost, averaged across the trials; they sum to 1, or are all 0 when nothing bills. */
  split: KindShare[]
  /**
   * In US dollars: the middle trial's; and the typed ranges' low and high, priced, or, measured, the 5th to 95th
   * percentile of the trials' averages.
   */
  perTicket: { typical: number; low: number; high: number }
  /** Usage per ticket measured: from how many tickets; none where typed. */
  measured?: { tickets: number }
  /** What the milestone's finished tickets have cost so far, estimated; none where the forecast is given no finished tickets, or none are finished yet. */
  spent?: MeteredSpent
}

/**
 * A metered setup's spent so far, estimated: the `finished` tickets, the `measured` ones among them, whose records are
 * the setup's, at their own tokens at today's prices, and the rest at their count × each trial's cost per ticket, read
 * at each confidence level as the cost's own percentile.
 */
export interface MeteredSpent {
  costs: CostAtPercent[]
  finished: number
  measured: number
  /**
   * Shared usage not yet spread (ADR 0012), priced in `costs` too: how many of the milestone's tickets, finished or
   * open, take a share of a parent's records whose leaves haven't finished, and those shares at today's prices; none
   * where none does.
   */
  shared?: { tickets: number; dollars: number }
}

/** What a subscription's cost comes from: seats × fee per seat a month × the months to the finish at `months.percent`%, prorated. */
export interface SubscriptionBreakdown {
  billing: 'subscription'
  seats: number
  /** Per seat a month, in US dollars, as of `feeAsOf` (`YYYY-MM-DD`, none if not typed). */
  fee: number
  feeAsOf?: string
  /** The months from the start date to the end of the period the trial at `percent`% finishes in; to the horizon, and `moreThan`, beyond it. */
  months: { percent: number; months: number; moreThan?: true }
  /** What the team has paid so far, estimated: seats × fee × the months from the start date to today. */
  spent: number
}

/** An agent setup as the export names it: its harness, its model by its id, and its effort. */
export interface SetupNames {
  harness: string
  model: string
  effort: string
}

/**
 * One of the milestone's finished tickets measured for a metered setup of the team's (ticket #630): its key as the
 * tracker shows it (`#12`, `ABC-12`), the setup it counts toward, its tokens of each kind, its shares of a parent's
 * included, and, where the setup's model has every price, what they price to at today's prices, in US dollars, as spent
 * so far prices them.
 */
export interface MeasuredTicket {
  ticket: string
  setup: SetupNames
  tokens: Record<TokenKind, number>
  dollars?: number
}

/** The cost beside the forecast: what the costed setup bills at each level, and what that comes from; or what it needs first. */
export type CostShown =
  | ({
      kind: 'costed'
      setup: CostedSetup
      costs: CostAtPercent[]
      /** Every other setup of the team's, in the list's order, against the costed one at `percent`%: 85%. */
      others: { percent: number; setups: OtherSetupCost[] }
      /**
       * The milestone's finished tickets measured for a metered setup, in the list's order of setups, each's newest
       * finished first; none where the forecast is given no finished tickets, or none is measured.
       */
      measuredTickets?: MeasuredTicket[]
    } & (MeteredBreakdown | SubscriptionBreakdown))
  | { kind: 'needs'; setup: CostedSetup; needs: readonly SetupNeed[] }

/**
 * What the forecast warns of about the prices it is costed at, as of when they were last fetched (the instant): a
 * model's prices stale, a model models.dev no longer lists, and a failed fetch while any is stale.
 */
export type CostWarning = { kind: 'stale' | 'delisted'; model: string; asOf: string } | { kind: 'fetchFailed'; reason: string }

/** What a costing gives for the forecast shown: the cost to show, what to warn of, and, costed, its log for the ledger, cost/'s own versioned JSON. */
export interface CostForecast {
  shown: CostShown
  warnings?: CostWarning[]
  log?: string
}

/** A logged cost re-run on the same trials: what it comes to now, and whether that is what was logged; or a log of a version this costing can't read. */
export type CostRerun = { kind: 'rerun'; costs: CostAtPercent[]; same: boolean } | CostLogOfOtherVersion

/** A cost log of a version this costing can't read: the version it gives (`unknown` where it gives none), and this costing's. */
export interface CostLogOfOtherVersion {
  kind: 'otherVersion'
  loggedWith: string
  running: string
}

/** A logged cost's cost at each confidence level, as logged; or a log of a version this costing can't read. */
export type LoggedCosts = { kind: 'read'; costs: CostAtPercent[] } | CostLogOfOtherVersion

// The port the rest of the app reaches costing through (Seam D, docs/design/cost.md): types only, in forecast/'s terms,
// so forecast/ never imports cost/. cost/'s `Costing` implements it, and app/'s wiring alone builds one and hands it to
// `openForecasting`. A build or a launch without cost hands none, and the handle offers no cost at all.

import type { Failure } from '../model/failure.js'
import type { MarkedTicket, TicketByRef } from '../model/markedTicket.js'
import type { SetupNeed, TokenKind } from './lib/costTerms.js'
import type {
  CostAtPercent,
  CostedSetup,
  CostForecast,
  CostLogOfOtherVersion,
  CostRerun,
  CostShown,
  CostTrial,
  CostWarning,
  FinishedTicket,
  KindShare,
  LoggedCosts,
  MeasuredTicket,
  MeteredBreakdown,
  MeteredSpent,
  OtherSetupCost,
  SetupNames,
  SubscriptionBreakdown,
} from './lib/costShown.js'

export type { MarkedTicket, TicketByRef }
export type { SetupNeed, TokenKind }
export type {
  CostAtPercent,
  CostedSetup,
  CostForecast,
  CostLogOfOtherVersion,
  CostRerun,
  CostShown,
  CostTrial,
  CostWarning,
  FinishedTicket,
  KindShare,
  LoggedCosts,
  MeasuredTicket,
  MeteredBreakdown,
  MeteredSpent,
  OtherSetupCost,
  SetupNames,
  SubscriptionBreakdown,
}

/**
 * The tracker's finished tickets with marked comments, newest finished first, as the team's connection reads them; or
 * why they couldn't be: the tracker's failure, the keychain failing to give the token, no connection, or a tracker
 * whose connector reads no marked comments yet (`notRead`).
 */
export type MarkedTicketsRead =
  | { ok: true; tickets: readonly MarkedTicket[]; incomplete: boolean }
  | { ok: false; failure: Failure['failure'] | 'keychainFailed' | 'notConnected' | 'notRead' }

/** The tickets read by ref, as the team's connection reads them; or why they couldn't be, as for marked tickets. */
export type TicketsByRefRead = { ok: true; tickets: readonly TicketByRef[] } | Extract<MarkedTicketsRead, { ok: false }>

/**
 * What each call of the costing is made with, which the team's handle adds: the team, today, the EM's date, and, in
 * the local server build alone, a reader of the tracker's marked comments, through the team's connection, with the
 * marker the costing names.
 */
export interface CostContext {
  /** The team whose setups and prices are meant. */
  teamId: string
  /** Today, as `YYYY-MM-DD`, in the EM's time zone. */
  today: string
  /** Reads the connection's finished tickets with comments opening with `marker`; none in the browser build, which reads no tracker. */
  readMarked?: (marker: string) => Promise<MarkedTicketsRead>
  /**
   * Reads the connection's tickets by ref (a GitHub issue's number, a Jira issue's key), whatever their comments, so a
   * ticket whose only usage is in this computer's ledger counts; none in the browser build.
   */
  readTickets?: (refs: readonly string[]) => Promise<TicketsByRefRead>
  /**
   * This computer's ledger (spec #489, "Counted at once"): each usage record's line as written, read through
   * recording/ by app/'s wiring, which cost/ reads, groups by ticket and counts with the tracker's usage comments;
   * none where nothing is recorded here, as in the browser build.
   */
  ledger?: () => Promise<readonly string[]>
  /**
   * The run ids in this computer's export log (#606): the usage comments its ledger's lines were exported as, which
   * cost/ counts nowhere beside the lines, as they already count; none where nothing is recorded here.
   */
  exported?: () => Promise<readonly string[]>
}

/** How a setup is paid for: per token, at its model's prices; or by subscription, seats × a fee per seat a month. */
export type PlanChoice = 'metered' | 'subscription'

/** How the Agent setups screen opens: at the form of the setup `setup`, the first unless given; or adding one (`adding`). */
export interface AgentSetupsOpening {
  setup?: number
  adding?: boolean
}

/** One of the team's agent setups, as the list names it: harness · model · effort, its plan, and what it needs. */
export interface AgentSetupRow {
  id: number
  name: string
  /** The pricing plan, as the list says it: `metered`, or `subscription · 4 seats × $100/mo, prorated`. */
  plan: string
  /** Whether all four of its usage ranges are typed. */
  usageTyped: boolean
  /** Where its usage per ticket comes from now: measured only when chosen and it has enough measured tickets. */
  usageSource: UsageSource
  /** Whether its form is the one shown. */
  picked: boolean
  /** Whether it is the costed setup, the one the forecast is costed with. */
  costed: boolean
  needs: readonly SetupNeed[]
}

/** A harness the EM can pick, by its value and name, with its own effort levels. */
export interface HarnessChoice {
  harness: string
  name: string
  efforts: readonly string[]
  /** The provider its usage records name its models by, as models.dev names it: a setup on another doesn't match them. */
  provider: string
}

/** Where a setup's usage per ticket comes from: the ranges typed, or the records of its measured tickets. */
export type UsageSource = 'typed' | 'measured'

/**
 * A setup's measured usage, as its form shows it beside the typed ranges: its measured tickets (finished, with
 * records matching its harness, model and effort), up to the most it uses, the newest finished; how many Measured is
 * offered from; their average per ticket; and whether the typed ranges read differently.
 */
export interface MeasuredUsageShown {
  /** How many of its finished tickets are measured, up to the most used (20). */
  tickets: number
  /** How many measured tickets Measured is offered from (5); below that, a note such as "3 of 5 tickets measured". */
  offeredFrom: number
  /** The average tokens per ticket of each kind, over the tickets used; none with none measured. */
  average?: Record<TokenKind, number>
  /** Measured is chosen but has too few tickets: the typed ranges are used instead. */
  fallsBack: boolean
  /** Measured is chosen and has enough tickets: the forecast uses it, not the typed ranges, which the form then hides, kept as saved. */
  inUse: boolean
  /** Measured is offered and its average for some kind falls outside that kind's typed range: the form offers to follow the records. */
  readsDifferently: boolean
}

/** A usage range as its fields show it: as saved, or as typed when refused; blank where nothing is typed. */
export interface TypedTokenRange {
  low: string
  high: string
}

/** The picked setup's form, its fields as saved, or as typed where a change to them was refused, saying why. */
export interface AgentSetupForm {
  id: number
  name: string
  harness: string
  model: { provider: string; id: string }
  effort: string
  plan: PlanChoice
  /** A subscription's seats, fee per seat a month in US dollars, and the date the fee is as of, kept while metered too. */
  subscription: SubscriptionForm
  /** Usage per ticket, a range per kind of token. */
  usage: Record<TokenKind, TypedTokenRange>
  /** The source chosen for usage per ticket; the typed ranges are kept while measured is used, and the reverse. */
  usageSource: UsageSource
  /** Its measured usage; none in the browser build, which reads no tracker and offers no Measured. */
  measured?: MeasuredUsageShown
  /** The model's price per million tokens of each kind, in US dollars, shared by every setup on the model, as typed to override models.dev's: blank where it follows models.dev. */
  prices: Record<TokenKind, string>
  /** The model's prices in use, each kind's source, and when they were fetched. */
  pricesShown: PricesShown
  /** The other setups on the same model, which share its prices, by name. */
  sharingPrices: readonly string[]
  /** Whether it is the costed setup: its form offers to stop costing with it, or else to cost with it. */
  costed: boolean
  needs: readonly SetupNeed[]
  refused?: { section: 'plan' | 'usage' | 'prices'; error: string }
}

/** One kind's price in use, per million tokens in US dollars: typed, as models.dev lists it, or none yet. */
export interface PriceShown {
  dollars?: number
  source: 'typed' | 'modelsDev' | 'none'
  /** Typed: when, the instant. */
  typedAt?: string
  /** models.dev's price, as last fetched. */
  fetched?: number
  /** Typed, and models.dev's price differs: the form offers to follow models.dev again. */
  readsDifferently: boolean
  /** As models.dev lists it, and its last successful fetch is too old to trust; a typed price is never stale. */
  stale: boolean
}

/** A model's prices as the form shows them: kind by kind, when they were last fetched, and whether models.dev no longer lists the model. */
export interface PricesShown {
  kinds: Record<TokenKind, PriceShown>
  fetchedAt?: string
  delisted?: true
}

/** The team's last fetch of prices from models.dev: when tried, when one last succeeded, and why the last failed, if it did. */
export interface PriceFetchShown {
  attemptedAt: string
  succeededAt?: string
  failure?: string
}

/** A model models.dev's catalogue lists, for the model picker: its provider's id, its own id and name. */
export interface CatalogueChoice {
  provider: string
  id: string
  name: string
}

/** A subscription's fields, as saved or as typed when refused, blank where nothing is typed; and its provider's plan page, if known. */
export interface SubscriptionForm {
  seats: string
  fee: string
  /** `YYYY-MM-DD`: the fee is typed, never fetched, so it is never stale; it shows the date it is as of. */
  feeAsOf: string
  planPage?: string
}

/** Add a setup's form, as typed when refused, saying why. */
export interface AddSetupForm {
  harness: string
  effort: string
  provider: string
  model: string
  /** The model picked from the catalogue, `provider/id`; blank where it is added by name. */
  pick?: string
  /** The plan it is added on: metered unless chosen. */
  plan?: string
  error?: string
}

/**
 * The Agent setups screen, whole: the team's setups, the picked one's form, and Add a setup's form while adding, or
 * with no setups yet.
 */
export interface AgentSetupsView {
  setups: readonly AgentSetupRow[]
  form?: AgentSetupForm
  adding?: AddSetupForm
  harnesses: readonly HarnessChoice[]
  /**
   * models.dev's catalogue for the model picker, by provider (the harnesses' own first, then the models' makers, then
   * the rest) then name; empty with none fetched, when only adding by name is offered.
   */
  catalogue: readonly CatalogueChoice[]
  /** The team's last fetch of prices; none before the first. */
  priceFetch?: PriceFetchShown
  /** The usage records last read from the tracker; none in the browser build, which reads no tracker. */
  records?: RecordsShown
}

/** A ticket a screen links to: where the tracker shows it, and its name there (`#12`, `ABC-12`). */
export interface TicketLink {
  url: string
  name: string
}

/**
 * The usage records last read from the tracker, as Agent setups says them: when they were read, none before the
 * first; why a read since failed; how many runs' records match no setup; how many tickets were worked with mixed
 * setups; how many runs are left unspread; and the records that couldn't be read, with the tickets they are on.
 */
export interface RecordsShown {
  readAt?: string
  failed?: { at: string; reason: string }
  /** Runs, each counted once by its run id, whose harness, model and effort match no setup's. */
  unmatched: number
  /** Those runs grouped by harness, model and effort, each offered as a new setup, the most runs first. */
  unmatchedSetups: readonly UnmatchedSetup[]
  /** Finished tickets whose comments span more than one harness, main model or effort: measured for no setup. */
  mixed: number
  /** Runs on a parent, such as a spec, with no finished leaf to spread them over (ADR 0012): in no setup's measured usage yet. */
  unspread: number
  /** This computer's ledger lines naming no ticket: in no ticket's measured usage or spent so far; none with no ledger handed. */
  noTicket?: number
  unreadable: { count: number; tickets: readonly TicketLink[] }
}

/**
 * Runs' records that match no setup, sharing a harness, model and effort: offered as a setup, by the fields Add a
 * setup posts, and how many runs they are. A record of several models is grouped under the one it used most tokens of.
 */
export interface UnmatchedSetup {
  name: string
  harness: string
  effort: string
  provider: string
  model: string
  runs: number
}

/**
 * A change on the Agent setups screen, as typed: a setup added by its harness, effort and model (picked, or by provider
 * and id); its usage per ticket, its four ranges, or where it comes from (typed or measured); its model's four prices, typed, or one kind following models.dev
 * again; prices fetched again; usage records read again; or the setup removed.
 */
export type CostEdit =
  | { kind: 'addSetup'; harness: string; effort: string; provider: string; model: string; pick?: string; plan?: string }
  | { kind: 'setUsage'; setup: number; usage: Record<TokenKind, TypedTokenRange> }
  | { kind: 'setUsageSource'; setup: number; source: string }
  | { kind: 'setPrices'; setup: number; prices: Record<TokenKind, string> }
  | { kind: 'setPlan'; setup: number; plan: string; seats: string; fee: string; feeAsOf: string }
  | { kind: 'followModelsDev'; setup: number; tokenKind: TokenKind }
  | { kind: 'fetchPrices'; setup?: number }
  | { kind: 'readRecords'; setup?: number }
  | { kind: 'removeSetup'; setup: number }
  | { kind: 'costWith'; setup: number }
  | { kind: 'stopCosting'; setup: number }

/** A cost edit saved, and how the Agent setups screen opens next; or refused, with that screen to show again, as typed. */
export type CostSubmitted = { saved: true; opening: AgentSetupsOpening } | { saved: false; view: AgentSetupsView }

/** The forecast shown, to cost: its trials, the case they come from, and the milestone's finished tickets. */
export interface CostForecastInput {
  context: CostContext
  trials: readonly CostTrial[]
  /** The case's seed, which cost's own random stream is seeded from. */
  seed: number
  startDate: string
  periodDays: number
  /** The most periods the forecast reaches: its horizon. */
  maxPeriods: number
  /** The confidence levels the forecast gives, each read as the cost's own percentile. */
  percentiles: readonly number[]
  /**
   * The milestone's tickets finished since its start date, as its query's last read gives them, for a metered setup's
   * spent so far; none where the milestone isn't connected, or its read is incomplete or doesn't reach the start date.
   */
  finished?: readonly FinishedTicket[]
  /**
   * The ids of the milestone's open tickets, as the same read gives them, given with `finished`: spent so far prices
   * their shares of shared usage not yet spread (ADR 0012), as it does its finished tickets'.
   */
  open?: readonly string[]
}

/** The Recording usage page: how a headless Claude Code run records its usage on its ticket, for measured usage. */
export interface RecordingUsageView {
  /** The line every record opens with, which the tracker is searched for. */
  marker: string
  /** The harness the recorder records, by the value `--harness` takes, with the effort levels `--effort` takes. */
  harness: HarnessChoice
  /** A record as the recorder posts it, a comment on the ticket. */
  example: string
  /**
   * When the CI step last recorded: the latest usage comment stamped `ci` among the records read from the tracker; none
   * where none is, or the context reads no tracker.
   */
  ciLast?: string
}

/** What the team's handle asks of a costing: each a call passed on to it, with the context added. */
export interface CostingPort {
  /** The Agent setups screen, as `opening` asks. */
  agentSetupsView(context: CostContext, opening?: AgentSetupsOpening): Promise<AgentSetupsView>
  /** The Recording usage page: the recorder, the same for every team, and when the team's CI step last recorded. */
  recordingUsageView(context: CostContext): Promise<RecordingUsageView>
  /** A change on the Agent setups screen, saved as it is made, or refused. */
  submit(context: CostContext, edit: CostEdit): Promise<CostSubmitted>
  /** Reads the usage records through the context's reader, with the milestone's reads; nothing without one. */
  readRecords(context: CostContext): Promise<void>
  /** The cost of the forecast shown, over its trials; none with no costed setup. */
  costForecast(input: CostForecastInput): Promise<CostForecast | undefined>
  /** A logged cost (`CostForecast.log`) re-run on the trials of its case re-run. */
  rerunCost(log: string, trials: readonly CostTrial[]): Promise<CostRerun>
  /** A logged cost's cost at each confidence level, read out of the log alone, with no trials; or that it is another version's. */
  loggedCosts(log: string): Promise<LoggedCosts>
}

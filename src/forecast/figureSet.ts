// The figure set (spec #627): the milestone's figures as the forecast shown gives them, which forecast/ gathers and
// export/ gives out. Types only, so export/ reaches it with `import type` and runs nothing of forecast/.
import type { TokenKind } from './lib/costTerms.js'
import type { SetupNames } from './lib/costShown.js'

export type { SetupNames, TokenKind }

/**
 * One figure of the forecast: a finish date at one confidence level, the tickets remaining, the tickets finished, and,
 * with a costed setup, the cost, spent so far and the finished tickets with usage comments, as the costing gives them.
 */
export type Figure =
  /** `date` an ISO calendar date; a level whose date is beyond the horizon has none. */
  | { figure: 'finishDate'; percent: number; date: string }
  | { figure: 'ticketsRemaining'; count: number }
  /** The milestone's tickets finished since its start date, where the tracker gives them. */
  | { figure: 'ticketsFinished'; count: number }
  /** What the costed setup bills at one confidence level, in US dollars; `moreThan` a subscription's beyond the horizon. */
  | { figure: 'cost'; percent: number; dollars: number; moreThan?: true }
  /** What the costed setup has cost so far, estimated, in US dollars: a metered one's at the level the screen states it at, a subscription's at none. */
  | { figure: 'spentSoFar'; percent?: number; dollars: number }
  /** How many of the tickets finished have usage comments of the costed setup, as spent so far counts them. */
  | { figure: 'ticketsFinishedWithUsage'; count: number }
  /** One finished ticket's measured tokens of one kind, under its key (`#12`, `ABC-12`) and the metered setup it counts toward (#630). */
  | { figure: 'ticketUsage'; ticket: string; setup: SetupNames; tokenKind: TokenKind; tokens: number }
  /** What that ticket's measured tokens price to at today's prices, in US dollars, as spent so far prices them. */
  | { figure: 'ticketUsagePriced'; ticket: string; setup: SetupNames; dollars: number }

/** Which figure it is. */
export type FigureKind = Figure['figure']

/** The milestone's figures as the forecast shown gives them, with the names that tell them apart. */
export interface FigureSet {
  /** ISO instant the forecast was made at. */
  at: string
  /** ISO calendar date it was made on, in the EM's time zone. */
  day: string
  team: string
  milestone: string
  /** The release that made the forecast, package.json's version. */
  release: string
  figures: readonly Figure[]
}

/**
 * The forecast ledger's history (#631): a figure set per forecast it holds that this version can read, oldest first,
 * each made at the instant it was logged, with its finish dates, tickets remaining and, where it was costed and a
 * costing reads its log, its cost at each level as logged; spent so far and the per-ticket figures are in no log. How
 * many forecasts were left out, as another engine's case or another version's cost log; and whether the ledger itself
 * couldn't be read, when it gives none.
 */
export interface FigureHistory {
  sets: readonly FigureSet[]
  leftOut: number
  ledgerUnreadable?: true
}

/**
 * The port the export is handed the figures through (#634): forecast/'s own, types only, which export/ implements and
 * app/'s wiring hands to `openForecasting`. The handle calls `shown` once each time the Milestone forecast is shown,
 * with that forecast's figure set, and doesn't wait on it: a send starts as the forecast is shown and never holds up
 * the page. Without one handed in, nothing is called.
 */
export interface FiguresShown {
  shown(set: FigureSet): void
}

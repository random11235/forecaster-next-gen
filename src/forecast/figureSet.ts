// The figure set (spec #627): the milestone's figures as the forecast shown gives them, which forecast/ gathers and
// export/ gives out. Types only, so export/ reaches it with `import type` and runs nothing of forecast/.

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
  figures: readonly Figure[]
}

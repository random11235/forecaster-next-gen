// The figure set (spec #627): the milestone's figures as the forecast shown gives them, which forecast/ gathers and
// export/ gives out. Types only, so export/ reaches it with `import type` and runs nothing of forecast/.

/** One figure of the forecast: a finish date at one confidence level, the tickets remaining, or the tickets finished. */
export type Figure =
  /** `date` an ISO calendar date; a level whose date is beyond the horizon has none. */
  | { figure: 'finishDate'; percent: number; date: string }
  | { figure: 'ticketsRemaining'; count: number }
  /** The milestone's tickets finished since its start date, where the tracker gives them. */
  | { figure: 'ticketsFinished'; count: number }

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

import type { ForecastSettings } from './settings.js'
import { cadenceOverLimit, inUseOf, notesOf, type ChosenPace, type PaceInUse, type PaceNote, type PaceWarning } from './paceInUse.js'
import { readingOf, type PaceReading } from './paceReading.js'
import { inUseSides, inUseWindow, type TrackerWindow } from './paceWindow.js'
import {
  latestIncomplete,
  type DatedCounts,
  type PaceCalendar,
  type PaceClock,
  type ReadCalendar,
  type SavedPaceReads,
  type SideBySide,
} from './periodCounts.js'

export { actionSaid, withAction, type PaceCounts, type PaceInUse } from './paceInUse.js'
export { sameCounts, type PaceReading, type WasPace } from './paceReading.js'
export { milestoneOwnWindow, readWindow, type ReadWindow, type TrackerWindow } from './paceWindow.js'
export {
  calendarDayIn,
  paceCalendar,
  savedPaceReads,
  type DatedCounts,
  type PaceClock,
  type PaceFrom,
  type ReadCalendar,
  type ReadClock,
  type SavedPaceReads,
} from './periodCounts.js'

// Pace, worked out in one place (#243): `paceOf` is the way in, and this file the only import pace's callers use.
// Behind it, its sibling files: the reads counted per period side by side (periodCounts.ts), the pace window of each
// basis (paceWindow.ts) and what it says (paceWindowLines.ts), the tracker's reading (paceReading.ts), and the pace in use and its notes (paceInUse.ts). Reading a query
// is not pace: it has its own entry point, `forecast/queryRead.ts`.

/**
 * The reads pace is counted from: the team's saved reads, with the connected `tracker` that the reading's lines name
 * (none, as in the Comparable work step, which shows no reading). A candidate's or a pick's is its own window
 * (`readWindow`).
 */
export interface PaceReads {
  saved: SavedPaceReads
  tracker?: string
}

/** The `reads` counted, on the clock's calendar days; or none, with no tracker connected, and then no time zone. */
type Counted<Reads> = { reads: Reads } & PaceClock
type NoneCounted = { reads?: undefined; timeZone?: undefined }

/** A source `chosen`, with the `settings` its notes are judged against; or neither. */
type Chosen = { chosen: ChosenPace; settings: Pick<ForecastSettings, 'typedCounts'> }
type NoneChosen = { chosen?: undefined; settings?: undefined }

/** What `paceOf` is asked: the milestone's calendar; the `reads` pace is counted from, if any; and the source `chosen`, if any. */
export type PaceQuestion = PaceCalendar & (Counted<PaceReads> | NoneCounted) & (Chosen | NoneChosen)

/** Pace, as `paceOf` measures it with a source chosen: with the pace in use. */
export type ChosenSourcePace = Pace & { inUse: PaceInUse }

/**
 * What is said about pace beside its counts, wherever it is shown: with comparable work finishing nothing, that pace
 * fell back to the milestone's own (#521); with quiet periods left out, from the first finished ticket; ended at
 * finished comparable work, to its last; the current period, left out until it ends; and a cadence saved over the limit
 * (#516). Each none when it doesn't apply, or, but the cadence, without a reading.
 */
export interface PaceSaid {
  fellBack: string | undefined
  firstFinished: string | undefined
  lastFinished: string | undefined
  current: string | undefined
  overLimit?: string
}

/** Pace, as `paceOf` measures it. */
export interface Pace {
  /**
   * The finished tickets per period pace is measured from: of the saved reads, those pace comes from, the milestone's
   * own over the periods since its start date. None before the milestone has a start date, nor without a complete read
   * to take pace from.
   */
  counts: DatedCounts | undefined
  /**
   * The pace window of the basis `counts` come from, which every pace shown of it is over: the Inputs screen's and the
   * forecast's (through `reading`), and the Comparable work step's. None without `counts`.
   */
  window: TrackerWindow | undefined
  /** The saved reads side by side; none whenever `counts` is none. */
  sideBySide: SideBySide | undefined
  /** The connected tracker's reading of pace, from the saved reads; none without `counts`, nor without a tracker. */
  reading: PaceReading | undefined
  /** With no reading, because a read it would be taken from is incomplete. */
  incomplete: boolean
  /** The pace in use, from the source chosen; none with none chosen. */
  inUse: PaceInUse | undefined
  /** Everything said about pace beside its counts, wherever it is shown. */
  said: PaceSaid
  /** What stops a forecast from the pace in use; then the warnings about it. */
  problems: PaceNote[]
  warnings: PaceWarning[]
}

/**
 * The way into pace for the views and the Comparable work step, behind Seam B: pace counted from
 * `reads` and, with a source `chosen`, the pace in use. Once a comparable-work query is added and its read finished
 * something, pace comes from comparable work's finished tickets alone; with no query, or one matching nothing finished
 * in the periods counted, from the milestone's own, over the periods since its start date. Each read's tickets count
 * once by id, on its calendar day in the EM's time zone. A read that is incomplete isn't counted: the milestone
 * query's leaves its own counts unknown, but not a pace from comparable work.
 */
export function paceOf(of: PaceQuestion & Chosen): ChosenSourcePace
export function paceOf(of: PaceQuestion): Pace
export function paceOf(of: PaceQuestion): Pace {
  const tracker = of.reads?.tracker
  const measured = of.reads !== undefined ? measuredFrom(of.reads.saved, tracker, of) : NOT_MEASURED
  const said = paceSaid(measured.reading, of.cadence)
  if (!of.chosen) return { ...NO_PACE, ...measured, said }
  const { reading, incomplete } = measured
  const inUse = inUseOf(of.chosen, tracker !== undefined ? { tracker, reading, incomplete } : undefined, of)
  return { ...measured, inUse, said, ...notesOf(inUse, of, of.settings, said.overLimit) }
}

/** What is said about pace (`PaceSaid`), from its reading, if any, and the milestone's cadence. */
function paceSaid(reading: PaceReading | undefined, cadence: number): PaceSaid {
  const overLimit = cadenceOverLimit(cadence)
  return {
    fellBack: reading?.fellBack,
    firstFinished: reading?.said.firstFinished,
    lastFinished: reading?.said.lastFinished,
    current: reading?.current,
    ...(overLimit !== undefined && { overLimit }),
  }
}

type CountedPace = Pick<Pace, 'counts' | 'window' | 'sideBySide' | 'reading' | 'incomplete'>

const NOT_MEASURED: CountedPace = { counts: undefined, window: undefined, sideBySide: undefined, reading: undefined, incomplete: false }

/** Pace as the saved reads measure it, with the connected `tracker`'s reading (none without a tracker). */
function measuredFrom(saved: SavedPaceReads, tracker: string | undefined, of: ReadCalendar): CountedPace {
  const sides = inUseSides(saved, of)
  const window = sides && inUseWindow(sides.counts, sides.sides, of.paceWindow.skippedPeriods)
  const reading = sides && window && tracker !== undefined ? readingOf(saved, { ...sides, window }, tracker, of) : undefined
  return { counts: sides?.counts, window, sideBySide: sides?.sides, reading, incomplete: !reading && latestIncomplete(saved) }
}

const NO_PACE: Pace = {
  counts: undefined,
  window: undefined,
  sideBySide: undefined,
  reading: undefined,
  incomplete: false,
  inUse: undefined,
  said: { fellBack: undefined, firstFinished: undefined, lastFinished: undefined, current: undefined },
  problems: [],
  warnings: [],
}

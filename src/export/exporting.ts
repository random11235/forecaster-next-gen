// export/'s entry point (spec #627): the Export page's view of a figure set, which forecast/ gathers and app/'s wiring
// (app/exporting.ts) hands in; and the one list of the figures' names. export/ reads no ledger, costing or tracker:
// its one input is the figure set.
import type { FigureHistory, FigureSet } from '../forecast/figureSet.js'
import { EXPORTED_FIGURES, FORECASTS_LEFT_OUT, TRAVELLING_NAMES, type ExportedFigure } from './lib/figures.js'
import { figureFile, type FigureFile } from './lib/figureFile.js'

export type { Figure, FigureHistory, FigureSet } from '../forecast/figureSet.js'
export type { ExportedFigure } from './lib/figures.js'
export type { FigureFile } from './lib/figureFile.js'

/** What the Export page shows: each figure the file can hold, the names that travel with them, and the file. */
export interface ExportView {
  figures: readonly ExportedFigure[]
  names: readonly string[]
  /** None without a forecast to export, today's or logged. */
  file: FigureFile | undefined
}

/** Every figure the export gives out, in the file's order: the list the design doc's table is held against. */
export const FIGURES: readonly ExportedFigure[] = [...Object.values(EXPORTED_FIGURES), FORECASTS_LEFT_OUT]

/** The Export page's view of today's figure set and the forecast ledger's history: no file where there is neither. */
export function exportView(set: FigureSet | undefined, history: FigureHistory = { sets: [], leftOut: 0 }): ExportView {
  return { figures: FIGURES, names: TRAVELLING_NAMES, file: figureFile(set, history) }
}

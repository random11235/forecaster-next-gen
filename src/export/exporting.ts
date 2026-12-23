// export/'s entry point (spec #627): the Export page's view of a figure set, which forecast/ gathers and app/'s wiring
// (app/exporting.ts) hands in; the one list of the figures' names; and sending them to a metrics endpoint (#633), on
// the settings store, the team's secrets and the `fetch` app/ opens it on. export/ reads no ledger, costing or
// tracker: its one input is the figure set.
import type { FigureHistory, FigureSet } from '../forecast/figureSet.js'
import { EXPORTED_FIGURES, FORECASTS_LEFT_OUT, TRAVELLING_NAMES, type ExportedFigure } from './lib/figures.js'
import { figureFile, type FigureFile } from './lib/figureFile.js'
import { SENT_ATTRIBUTES, type SentAttribute } from './lib/otlp.js'

export type { Figure, FigureHistory, FigureSet } from '../forecast/figureSet.js'
export type { ExportedFigure } from './lib/figures.js'
export type { FigureFile } from './lib/figureFile.js'
export type { SentAttribute } from './lib/otlp.js'
export { openSending } from './lib/sending.js'
export type {
  ExportSettingsStore,
  ExportSwitch,
  SendFailure,
  Sending,
  SendingOptions,
  SendNoted,
  SendStatus,
  Tested,
  TurnedOff,
  TurnedOn,
} from './lib/sending.js'

/** What the Export page shows: each figure the file can hold, the names that travel with them, and the file. */
export interface ExportView {
  figures: readonly ExportedFigure[]
  names: readonly string[]
  /** None without a forecast to export, today's or logged. */
  file: FigureFile | undefined
}

/** Every figure the export gives out, in the file's order: the list the design doc's table is held against. */
export const FIGURES: readonly ExportedFigure[] = [...Object.values(EXPORTED_FIGURES), FORECASTS_LEFT_OUT]

/** Every attribute the push sends with the figures, on the resource or on a figure: the list the design doc's table of them is held against. */
export const ATTRIBUTES: readonly SentAttribute[] = Object.values(SENT_ATTRIBUTES)

/** The Export page's view of today's figure set and the forecast ledger's history: no file where there is neither. */
export function exportView(set: FigureSet | undefined, history: FigureHistory): ExportView {
  return { figures: FIGURES, names: TRAVELLING_NAMES, file: figureFile(set, history) }
}

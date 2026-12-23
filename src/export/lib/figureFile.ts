import type { Figure, FigureSet } from '../../forecast/figureSet.js'
import { EXPORTED_FIGURES } from './figures.js'

/** The file a figure set downloads as: its name, and its CSV. */
export interface FigureFile {
  name: string
  csv: string
}

const HEADER = ['when', 'team', 'milestone', 'figure', 'confidence_level', 'value', 'unit']

/**
 * The figure set as a long-form CSV (RFC 4180, CRLF line ends): one figure per row, so a spreadsheet pivots it; named
 * for the milestone and the day it was forecast, in the EM's time zone.
 */
export function figureFile(set: FigureSet): FigureFile {
  const rows = set.figures.map((figure) => {
    const { name, unit } = EXPORTED_FIGURES[figure.figure]
    return [set.at, text(set.team), text(set.milestone), name, levelOf(figure), valueOf(figure), unit]
  })
  const csv = [HEADER, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')
  return { name: `${slug(set.milestone)}-${set.day}.csv`, csv: `${csv}\r\n` }
}

const levelOf = (figure: Figure): string => (figure.figure === 'finishDate' ? String(figure.percent) : '')

const valueOf = (figure: Figure): string => (figure.figure === 'finishDate' ? figure.date : String(figure.count))

/** A name from the tracker, which a spreadsheet would run as a formula if it starts as one: kept as text. */
const text = (name: string): string => (/^[=+\-@\t\r]/.test(name) ? `'${name}` : name)

/** A cell, quoted where it holds a comma, a quote or a line end. */
const cell = (value: string): string => (/[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value)

/** The milestone's name as a file name's: lower case, its runs of anything but letters and digits one hyphen. */
function slug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-|-$/g, '') || 'milestone'
  )
}

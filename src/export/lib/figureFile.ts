import type { Figure, FigureHistory, FigureSet, TokenKind } from '../../forecast/figureSet.js'
import { EXPORTED_FIGURES, FORECASTS_LEFT_OUT } from './figures.js'

/** The file a figure set downloads as: its name, and its CSV. */
export interface FigureFile {
  name: string
  csv: string
}

const HEADER = [
  'when',
  'team',
  'milestone',
  'figure',
  'confidence_level',
  'value',
  'unit',
  'qualifier',
  'ticket',
  'harness',
  'model',
  'effort',
  'gen_ai.token.type',
  'release',
]

/** Each token kind as OpenTelemetry's `gen_ai.token.type` names it, the cache kinds as the usage ledger's names say them. */
const TOKEN_TYPES: Record<TokenKind, string> = { input: 'input', output: 'output', cacheWrite: 'cache_write', cacheRead: 'cache_read' }

/**
 * The forecast ledger's history, oldest first, then today's figure set, as a long-form CSV (RFC 4180, CRLF line ends):
 * one figure per row, so a spreadsheet pivots it; then how many forecasts the history left out, where it left any out
 * or couldn't read the ledger. Each forecast is given once: the history's set of the log today's set names is today's
 * forecast as logged, so it is left to today's, which holds every figure. Named for the milestone and the day of the
 * last forecast, in the EM's time zone; none with no forecast at all.
 */
export function figureFile(today: FigureSet | undefined, history: FigureHistory): FigureFile | undefined {
  const earlier = today?.logId === undefined ? history.sets : history.sets.filter(({ logId }) => logId !== today.logId)
  const sets = today ? [...earlier, today] : earlier
  const last = sets.at(-1)
  if (!last) return undefined
  const rows = [...sets.flatMap(rowsOf), ...leftOutRows(last, history)]
  const csv = [HEADER, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')
  return { name: `${slug(last.milestone)}-${last.day}.csv`, csv: `${csv}\r\n` }
}

/** A figure set's rows, one per figure. */
function rowsOf(set: FigureSet): string[][] {
  return set.figures.map((figure) => {
    const { name, unit } = EXPORTED_FIGURES[figure.figure]
    const { level, value, qualifier } = cellsOf(figure)
    return [set.at, text(set.team), text(set.milestone), name, level, value, unit, qualifier, ...ticketCells(figure), text(set.release)]
  })
}

/** How many forecasts the history left out, as of the last forecast, or `ledger_unreadable` with no count; none where it left none out. */
function leftOutRows(last: FigureSet, { leftOut, ledgerUnreadable }: FigureHistory): string[][] {
  if (leftOut === 0 && !ledgerUnreadable) return []
  const { name, unit } = FORECASTS_LEFT_OUT
  const [value, qualifier] = ledgerUnreadable ? ['', 'ledger_unreadable'] : [String(leftOut), '']
  return [[last.at, text(last.team), text(last.milestone), name, '', value, unit, qualifier, '', '', '', '', '', text(last.release)]]
}

/**
 * A figure's confidence level, value and qualifier cells: a finish date an ISO date; an amount in dollars to the cent;
 * spent so far `estimated`, and a subscription's cost beyond the horizon `more_than`, as the screen says them.
 */
function cellsOf(figure: Figure): { level: string; value: string; qualifier: string } {
  switch (figure.figure) {
    case 'finishDate':
      return { level: String(figure.percent), value: figure.date, qualifier: '' }
    case 'cost':
      return { level: String(figure.percent), value: figure.dollars.toFixed(2), qualifier: figure.moreThan ? 'more_than' : '' }
    case 'spentSoFar':
      return { level: figure.percent === undefined ? '' : String(figure.percent), value: figure.dollars.toFixed(2), qualifier: 'estimated' }
    case 'ticketUsage':
      return { level: '', value: tokensSaid(figure.tokens), qualifier: '' }
    case 'ticketUsagePriced':
      return { level: '', value: figure.dollars.toFixed(2), qualifier: '' }
    default:
      return { level: '', value: String(figure.count), qualifier: '' }
  }
}

/** A per-ticket figure's ticket key, setup's harness, model and effort, and token kind cells; empty for a milestone's figure. */
function ticketCells(figure: Figure): string[] {
  if (figure.figure !== 'ticketUsage' && figure.figure !== 'ticketUsagePriced') return ['', '', '', '', '']
  const { ticket, setup } = figure
  return [text(ticket), text(setup.harness), text(setup.model), text(setup.effort), figure.figure === 'ticketUsage' ? TOKEN_TYPES[figure.tokenKind] : '']
}

/** Tokens, whole, or to two places where a ticket's share of a parent's usage leaves a fraction. */
const tokensSaid = (tokens: number): string => String(Math.round(tokens * 100) / 100)

/** A name from the tracker or a typed setup, which a spreadsheet would run as a formula if it starts as one: kept as text. */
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

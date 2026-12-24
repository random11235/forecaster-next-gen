import { describe, expect, test } from 'vitest'
import { exportView, type FigureHistory, type FigureSet } from '../../src/export/exporting.js'

// The export/ seam (spec #627): the Export page's view, driven with hand-written figure sets: what the file holds, and
// its rows, one figure per row.

const SET: FigureSet = {
  at: '2026-12-23T09:00:00Z',
  // the EM's day, east of UTC
  day: '2026-12-24',
  team: 'Shop',
  milestone: 'Checkout v2',
  release: '6.1.0',
  figures: [
    { figure: 'finishDate', percent: 50, date: '2027-01-12' },
    { figure: 'finishDate', percent: 85, date: '2027-02-02' },
    { figure: 'ticketsRemaining', count: 30 },
    { figure: 'ticketsFinished', count: 12 },
  ],
}

/** The file's rows, split into cells: none of these hold a comma or a quote. */
const NO_HISTORY: FigureHistory = { sets: [], leftOut: 0 }

const rowsOf = (set: FigureSet | undefined, history = NO_HISTORY) =>
  exportView(set, history)
    .file?.csv.trimEnd()
    .split('\r\n')
    .map((row) => row.split(','))

describe('the figure file', () => {
  test('is long form: a header, then one row per figure with when, team, milestone, figure, level, value, unit and qualifier', () => {
    expect(rowsOf(SET)).toEqual([
      [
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
      ],
      ['2026-12-23T09:00:00Z', 'Shop', 'Checkout v2', 'forecaster.milestone.finish_date', '50', '2027-01-12', 'date', '', '', '', '', '', '', '6.1.0'],
      ['2026-12-23T09:00:00Z', 'Shop', 'Checkout v2', 'forecaster.milestone.finish_date', '85', '2027-02-02', 'date', '', '', '', '', '', '', '6.1.0'],
      ['2026-12-23T09:00:00Z', 'Shop', 'Checkout v2', 'forecaster.milestone.tickets_remaining', '', '30', 'tickets', '', '', '', '', '', '', '6.1.0'],
      ['2026-12-23T09:00:00Z', 'Shop', 'Checkout v2', 'forecaster.milestone.tickets_finished', '', '12', 'tickets', '', '', '', '', '', '', '6.1.0'],
    ])
  })

  test('is named for the milestone and the EM’s day it was forecast on; a name with no letter or digit, as milestone', () => {
    expect(exportView(SET, NO_HISTORY).file?.name).toBe('checkout-v2-2026-12-24.csv')
    expect(exportView({ ...SET, milestone: '—' }, NO_HISTORY).file?.name).toBe('milestone-2026-12-24.csv')
  })

  test('quotes a name holding a comma or a quote, and keeps a spreadsheet from reading one as a formula', () => {
    const csv = exportView({ ...SET, team: 'Shop, "core"', milestone: '=SUM(A1)', figures: [{ figure: 'ticketsRemaining', count: 3 }] }, NO_HISTORY).file?.csv

    expect(csv?.split('\r\n')[1]).toBe(`2026-12-23T09:00:00Z,"Shop, ""core""",'=SUM(A1),forecaster.milestone.tickets_remaining,,3,tickets,,,,,,,6.1.0`)
  })

  test('gives the cost at each level and spent so far in US dollars to the cent, spent so far marked estimated', () => {
    const rows = rowsOf({
      ...SET,
      figures: [
        { figure: 'ticketsFinished', count: 12 },
        { figure: 'ticketsFinishedWithUsage', count: 5 },
        { figure: 'cost', percent: 50, dollars: 412.5 },
        { figure: 'cost', percent: 85, dollars: 1584.004 },
        { figure: 'spentSoFar', percent: 85, dollars: 0.1 },
      ],
    })

    expect(rows?.slice(1).map((row) => row.slice(3, 8))).toEqual([
      ['forecaster.milestone.tickets_finished', '', '12', 'tickets', ''],
      ['forecaster.milestone.tickets_finished_with_usage', '', '5', 'tickets', ''],
      ['forecaster.milestone.cost', '50', '412.50', 'USD', ''],
      ['forecaster.milestone.cost', '85', '1584.00', 'USD', ''],
      ['forecaster.milestone.spent_so_far', '85', '0.10', 'USD', 'estimated'],
    ])
  })

  test('marks a subscription’s cost beyond the horizon more than, and gives its spent so far at no level', () => {
    const rows = rowsOf({
      ...SET,
      figures: [
        { figure: 'cost', percent: 95, dollars: 3000, moreThan: true },
        { figure: 'spentSoFar', dollars: 1200 },
      ],
    })

    expect(rows?.slice(1).map((row) => row.slice(3, 8))).toEqual([
      ['forecaster.milestone.cost', '95', '3000.00', 'USD', 'more_than'],
      ['forecaster.milestone.spent_so_far', '', '1200.00', 'USD', 'estimated'],
    ])
  })

  test('gives each ticket’s usage by gen_ai.token.type and its price, under its key and setup', () => {
    const setup = { harness: 'claudeCode', model: 'claude-opus-5-5', effort: 'medium' }
    const rows = rowsOf({
      ...SET,
      figures: [
        { figure: 'ticketUsage', ticket: '#12', setup, tokenKind: 'input', tokens: 1_200_000 },
        { figure: 'ticketUsage', ticket: '#12', setup, tokenKind: 'cacheRead', tokens: 333_333.3333 },
        { figure: 'ticketUsage', ticket: '#12', setup, tokenKind: 'cacheWrite', tokens: 0 },
        { figure: 'ticketUsagePriced', ticket: '#12', setup, dollars: 6.004 },
        { figure: 'ticketUsagePriced', ticket: '=ABC-1', setup, dollars: 1 },
      ],
    })

    expect(rows?.slice(1).map((row) => row.slice(3, -1))).toEqual([
      ['forecaster.ticket.token_usage', '', '1200000', 'tokens', '', '#12', 'claudeCode', 'claude-opus-5-5', 'medium', 'input'],
      ['forecaster.ticket.token_usage', '', '333333.33', 'tokens', '', '#12', 'claudeCode', 'claude-opus-5-5', 'medium', 'cache_read'],
      ['forecaster.ticket.token_usage', '', '0', 'tokens', '', '#12', 'claudeCode', 'claude-opus-5-5', 'medium', 'cache_write'],
      ['forecaster.ticket.usage_priced', '', '6.00', 'USD', '', '#12', 'claudeCode', 'claude-opus-5-5', 'medium', ''],
      ['forecaster.ticket.usage_priced', '', '1.00', 'USD', '', "'=ABC-1", 'claudeCode', 'claude-opus-5-5', 'medium', ''],
    ])
  })

  test('is none without a forecast', () => {
    expect(exportView(undefined, NO_HISTORY).file).toBeUndefined()
  })
})

describe('the forecast ledger’s history in the file', () => {
  const logged = (at: string, release: string, count: number): FigureSet => ({
    ...SET,
    at,
    day: at.slice(0, 10),
    release,
    figures: [{ figure: 'ticketsRemaining', count }],
  })
  const HISTORY: FigureHistory = { sets: [logged('2026-12-01T10:00:00Z', '6.0.0', 40), logged('2026-12-08T10:00:00Z', '6.1.0', 35)], leftOut: 0 }

  test('comes before today’s figures, oldest first, each forecast with the instant it was logged and its release', () => {
    const rows = rowsOf({ ...SET, figures: [{ figure: 'ticketsRemaining', count: 30 }] }, HISTORY)

    expect(rows?.slice(1).map((row) => [row[0], row[5], row.at(-1)])).toEqual([
      ['2026-12-01T10:00:00Z', '40', '6.0.0'],
      ['2026-12-08T10:00:00Z', '35', '6.1.0'],
      ['2026-12-23T09:00:00Z', '30', '6.1.0'],
    ])
  })

  test('gives the forecast that is today’s once, as today’s figures, after the earlier ones', () => {
    const [first, last] = [logged('2026-12-01T10:00:00Z', '6.0.0', 40), logged('2026-12-08T10:00:00Z', '6.1.0', 30)]
    const history: FigureHistory = {
      sets: [
        { ...first, logId: 1 },
        { ...last, logId: 2 },
      ],
      leftOut: 0,
    }
    const rows = rowsOf({ ...SET, logId: 2, figures: [{ figure: 'ticketsRemaining', count: 30 }] }, history)

    expect(rows?.slice(1).map((row) => [row[0], row[5]])).toEqual([
      ['2026-12-01T10:00:00Z', '40'],
      ['2026-12-23T09:00:00Z', '30'],
    ])
  })

  test('keeps an earlier forecast with today’s figures, as it is another forecast', () => {
    const history: FigureHistory = {
      sets: [
        { ...logged('2026-12-01T10:00:00Z', '6.1.0', 30), logId: 1 },
        { ...logged('2026-12-08T10:00:00Z', '6.1.0', 35), logId: 2 },
        { ...logged('2026-12-15T10:00:00Z', '6.1.0', 30), logId: 3 },
      ],
      leftOut: 0,
    }
    const rows = rowsOf({ ...SET, logId: 3, figures: [{ figure: 'ticketsRemaining', count: 30 }] }, history)

    expect(rows?.slice(1).map((row) => [row[0], row[5]])).toEqual([
      ['2026-12-01T10:00:00Z', '30'],
      ['2026-12-08T10:00:00Z', '35'],
      ['2026-12-23T09:00:00Z', '30'],
    ])
  })

  test('keeps the ledger’s last forecast where today’s isn’t it, as where the ledger didn’t log today’s', () => {
    const history: FigureHistory = { sets: [{ ...logged('2026-12-08T10:00:00Z', '6.1.0', 30), logId: 2 }], leftOut: 0 }
    const rows = rowsOf({ ...SET, figures: [{ figure: 'ticketsRemaining', count: 30 }] }, history)

    expect(rows?.slice(1).map((row) => row[0])).toEqual(['2026-12-08T10:00:00Z', '2026-12-23T09:00:00Z'])
  })

  test('says how many forecasts it left out, as of today’s forecast, after its figures', () => {
    const rows = rowsOf({ ...SET, figures: [] }, { ...HISTORY, leftOut: 2 })

    expect(rows?.at(-1)).toEqual([
      '2026-12-23T09:00:00Z',
      'Shop',
      'Checkout v2',
      'forecaster.ledger.forecasts_left_out',
      '',
      '2',
      'forecasts',
      '',
      '',
      '',
      '',
      '',
      '',
      '6.1.0',
    ])
  })

  test('says so where the ledger couldn’t be read, with no count', () => {
    const rows = rowsOf(SET, { sets: [], leftOut: 0, ledgerUnreadable: true })

    expect(rows?.at(-1)?.slice(3, 8)).toEqual(['forecaster.ledger.forecasts_left_out', '', '', 'forecasts', 'ledger_unreadable'])
  })

  test('with no forecast today, is the file alone, named for its last forecast', () => {
    const view = exportView(undefined, HISTORY)

    expect(view.file?.name).toBe('checkout-v2-2026-12-08.csv')
    expect(
      rowsOf(undefined, HISTORY)
        ?.slice(1)
        .map((row) => row[0]),
    ).toEqual(['2026-12-01T10:00:00Z', '2026-12-08T10:00:00Z'])
  })

  test('none left out and nothing logged, adds no row', () => {
    expect(rowsOf(SET, { sets: [], leftOut: 0 })?.length).toBe(1 + SET.figures.length)
  })
})

describe('what the page lists', () => {
  test('each figure the file can hold, by its name, and the names that travel with them', () => {
    const { figures, names } = exportView(SET, NO_HISTORY)

    expect(figures.map(({ name }) => name)).toEqual([
      'forecaster.milestone.finish_date',
      'forecaster.milestone.tickets_remaining',
      'forecaster.milestone.tickets_finished',
      'forecaster.milestone.cost',
      'forecaster.milestone.spent_so_far',
      'forecaster.milestone.tickets_finished_with_usage',
      'forecaster.ticket.token_usage',
      'forecaster.ticket.usage_priced',
      'forecaster.ledger.forecasts_left_out',
    ])
    expect(names).toEqual(['the team’s name', 'the milestone’s name', 'the release that made the forecast'])
  })
})

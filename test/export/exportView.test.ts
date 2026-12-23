import { describe, expect, test } from 'vitest'
import { exportView, type FigureSet } from '../../src/export/exporting.js'

// The export/ seam (spec #627): the Export page's view, driven with hand-written figure sets: what the file holds, and
// its rows, one figure per row.

const SET: FigureSet = {
  at: '2026-12-23T09:00:00Z',
  // the EM's day, east of UTC
  day: '2026-12-24',
  team: 'Shop',
  milestone: 'Checkout v2',
  figures: [
    { figure: 'finishDate', percent: 50, date: '2027-01-12' },
    { figure: 'finishDate', percent: 85, date: '2027-02-02' },
    { figure: 'ticketsRemaining', count: 30 },
    { figure: 'ticketsFinished', count: 12 },
  ],
}

/** The file's rows, split into cells: none of these hold a comma or a quote. */
const rowsOf = (set: FigureSet) =>
  exportView(set)
    .file?.csv.trimEnd()
    .split('\r\n')
    .map((row) => row.split(','))

describe('the figure file', () => {
  test('is long form: a header, then one row per figure with when, team, milestone, figure, level, value, unit and qualifier', () => {
    expect(rowsOf(SET)).toEqual([
      ['when', 'team', 'milestone', 'figure', 'confidence_level', 'value', 'unit', 'qualifier', 'ticket', 'harness', 'model', 'effort', 'gen_ai.token.type'],
      ['2026-12-23T09:00:00Z', 'Shop', 'Checkout v2', 'forecaster.milestone.finish_date', '50', '2027-01-12', 'date', '', '', '', '', '', ''],
      ['2026-12-23T09:00:00Z', 'Shop', 'Checkout v2', 'forecaster.milestone.finish_date', '85', '2027-02-02', 'date', '', '', '', '', '', ''],
      ['2026-12-23T09:00:00Z', 'Shop', 'Checkout v2', 'forecaster.milestone.tickets_remaining', '', '30', 'tickets', '', '', '', '', '', ''],
      ['2026-12-23T09:00:00Z', 'Shop', 'Checkout v2', 'forecaster.milestone.tickets_finished', '', '12', 'tickets', '', '', '', '', '', ''],
    ])
  })

  test('is named for the milestone and the EM’s day it was forecast on; a name with no letter or digit, as milestone', () => {
    expect(exportView(SET).file?.name).toBe('checkout-v2-2026-12-24.csv')
    expect(exportView({ ...SET, milestone: '—' }).file?.name).toBe('milestone-2026-12-24.csv')
  })

  test('quotes a name holding a comma or a quote, and keeps a spreadsheet from reading one as a formula', () => {
    const csv = exportView({ ...SET, team: 'Shop, "core"', milestone: '=SUM(A1)', figures: [{ figure: 'ticketsRemaining', count: 3 }] }).file?.csv

    expect(csv?.split('\r\n')[1]).toBe(`2026-12-23T09:00:00Z,"Shop, ""core""",'=SUM(A1),forecaster.milestone.tickets_remaining,,3,tickets,,,,,,`)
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

  test('gives each ticket’s usage by token kind and its price under its key and setup, the kind as gen_ai.token.type', () => {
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

    expect(rows?.slice(1).map((row) => row.slice(3))).toEqual([
      ['forecaster.ticket.token_usage', '', '1200000', 'tokens', '', '#12', 'claudeCode', 'claude-opus-5-5', 'medium', 'input'],
      ['forecaster.ticket.token_usage', '', '333333.33', 'tokens', '', '#12', 'claudeCode', 'claude-opus-5-5', 'medium', 'cache_read'],
      ['forecaster.ticket.token_usage', '', '0', 'tokens', '', '#12', 'claudeCode', 'claude-opus-5-5', 'medium', 'cache_write'],
      ['forecaster.ticket.usage_priced', '', '6.00', 'USD', '', '#12', 'claudeCode', 'claude-opus-5-5', 'medium', ''],
      ['forecaster.ticket.usage_priced', '', '1.00', 'USD', '', "'=ABC-1", 'claudeCode', 'claude-opus-5-5', 'medium', ''],
    ])
  })

  test('is none without a forecast', () => {
    expect(exportView(undefined).file).toBeUndefined()
  })
})

describe('what the page lists', () => {
  test('each figure the file can hold, by its name, and the names that travel with them', () => {
    const { figures, names } = exportView(SET)

    expect(figures.map(({ name }) => name)).toEqual([
      'forecaster.milestone.finish_date',
      'forecaster.milestone.tickets_remaining',
      'forecaster.milestone.tickets_finished',
      'forecaster.milestone.cost',
      'forecaster.milestone.spent_so_far',
      'forecaster.milestone.tickets_finished_with_usage',
      'forecaster.ticket.token_usage',
      'forecaster.ticket.usage_priced',
    ])
    expect(names).toEqual(['the team’s name', 'the milestone’s name'])
  })
})

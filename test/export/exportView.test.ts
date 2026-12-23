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
  test('is long form: a header, then one row per figure with when, team, milestone, figure, level, value and unit', () => {
    expect(rowsOf(SET)).toEqual([
      ['when', 'team', 'milestone', 'figure', 'confidence_level', 'value', 'unit'],
      ['2026-12-23T09:00:00Z', 'Shop', 'Checkout v2', 'forecaster.milestone.finish_date', '50', '2027-01-12', 'date'],
      ['2026-12-23T09:00:00Z', 'Shop', 'Checkout v2', 'forecaster.milestone.finish_date', '85', '2027-02-02', 'date'],
      ['2026-12-23T09:00:00Z', 'Shop', 'Checkout v2', 'forecaster.milestone.tickets_remaining', '', '30', 'tickets'],
      ['2026-12-23T09:00:00Z', 'Shop', 'Checkout v2', 'forecaster.milestone.tickets_finished', '', '12', 'tickets'],
    ])
  })

  test('is named for the milestone and the EM’s day it was forecast on; a name with no letter or digit, as milestone', () => {
    expect(exportView(SET).file?.name).toBe('checkout-v2-2026-12-24.csv')
    expect(exportView({ ...SET, milestone: '—' }).file?.name).toBe('milestone-2026-12-24.csv')
  })

  test('quotes a name holding a comma or a quote, and keeps a spreadsheet from reading one as a formula', () => {
    const csv = exportView({ ...SET, team: 'Shop, "core"', milestone: '=SUM(A1)', figures: [{ figure: 'ticketsRemaining', count: 3 }] }).file?.csv

    expect(csv?.split('\r\n')[1]).toBe(`2026-12-23T09:00:00Z,"Shop, ""core""",'=SUM(A1),forecaster.milestone.tickets_remaining,,3,tickets`)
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
    ])
    expect(names).toEqual(['the team’s name', 'the milestone’s name'])
  })
})

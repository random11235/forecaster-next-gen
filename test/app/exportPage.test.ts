import { describe, expect, test } from 'vitest'
import { openAppExporting } from '../../src/app/exporting.js'
import { route } from '../../src/app/routes.js'
import { openWebApp } from '../../src/app/webApp.js'
import pkg from '../../package.json' with { type: 'json' }
import { openForecasting } from '../../src/forecast/index.js'
import { openWebStorage } from '../../src/storage/webStorage.js'
import { forecastingForTest, NOW } from '../forecast/forecastingForTest.js'
import { enter } from '../forecast/forecastViewScenario.js'
import { render } from './dom.js'

// The Export page (spec #627, ticket #628): reached from the Milestone forecast screen, in the local server build and
// on the hosted page, it lists what the file holds and downloads it; the shared HTML file has none. With a costed setup
// the file carries the cost and spent so far (ticket #629); a build without cost, as the hosted page here, has none.

const clock = { now: () => '2026-08-24T09:00:00Z', timeZone: 'UTC' }
const SIGNED_IN = { signedIn: false }

/** The export, as both builds open it. */
function exporting() {
  const opened = openAppExporting()
  if (!opened) throw new Error('This build opens no export.')
  return opened
}

/** The web build's app on browser storage, with a milestone forecast entered; hosted, with its backend's answer and the export. */
async function webApp(hosted: boolean) {
  const storage = openWebStorage(undefined)
  const app = openWebApp({ storage, clock, ...(hosted && { signIn: SIGNED_IN, exporting: exporting() }) })
  await app.show({
    method: 'POST',
    path: '/inputs/milestone',
    form: new URLSearchParams({ name: 'Checkout, v2', startDate: '2026-09-01', ticketsRemaining: '10' }),
  })
  await app.show({ method: 'POST', path: '/inputs/pace', form: new URLSearchParams({ low: '0', high: '0' }) })
  return app
}

/** The page's download link's file name, and its rows as the data URL holds them. */
function download(html: string) {
  const link = render(html).querySelector('a[download$=".csv"]')
  const href = link?.getAttribute('href') ?? ''
  return {
    name: link?.getAttribute('download'),
    rows: decodeURIComponent(href.replace(/^data:text\/csv;charset=utf-8,/, ''))
      .trimEnd()
      .split('\r\n'),
  }
}

describe('on the hosted page', () => {
  test('the Milestone forecast screen links the Export page', async () => {
    const page = await (await webApp(true)).show({ method: 'GET', path: '/' })

    expect(render(page.html).querySelector('a[href="/export"]')?.textContent).toBe('Export these figures')
  })

  test('the Export page lists each figure and name the file holds', async () => {
    const page = await (await webApp(true)).show({ method: 'GET', path: '/export' })
    const text = render(page.html).querySelector('main')?.textContent ?? ''

    expect(page.status).toBe(200)
    for (const name of [
      'forecaster.milestone.finish_date',
      'forecaster.milestone.tickets_remaining',
      'forecaster.milestone.tickets_finished',
      'forecaster.milestone.cost',
      'forecaster.milestone.spent_so_far',
      'forecaster.milestone.tickets_finished_with_usage',
    ])
      expect(text).toContain(name)
    expect(text).toContain('the milestone’s name')
  })

  test('downloads the CSV: no date beyond the horizon, no tickets finished without a tracker, no cost without cost', async () => {
    const page = await (await webApp(true)).show({ method: 'GET', path: '/export' })
    const { name, rows } = download(page.html)

    expect({ name, header: rows[0], today: rows.at(-1) }).toEqual({
      name: 'checkout-v2-2026-08-24.csv',
      header: 'when,team,milestone,figure,confidence_level,value,unit,qualifier,ticket,harness,model,effort,gen_ai.token.type,release',
      today: `2026-08-24T09:00:00Z,My team,"Checkout, v2",forecaster.milestone.tickets_remaining,,10,tickets,,,,,,,${pkg.version}`,
    })
  })

  test('the file starts with the history its bounded ledger keeps, each forecast as logged', async () => {
    const app = await webApp(true)
    await app.show({ method: 'GET', path: '/' })
    await app.show({
      method: 'POST',
      path: '/inputs/milestone',
      form: new URLSearchParams({ name: 'Checkout, v2', startDate: '2026-09-01', ticketsRemaining: '20' }),
    })
    const { rows } = download((await app.show({ method: 'GET', path: '/export' })).html)

    expect(rows.slice(1).map((row) => /tickets_remaining,,(\d+),/.exec(row)?.[1])).toEqual(['10', '20', '20'])
    expect(rows.slice(1, 3).every((row) => /^\d{4}-\d{2}-\d{2}T[\d:.]+Z,/.test(row) && !row.startsWith('2026-08-24T09:00:00Z'))).toBe(true)
  })
})

describe('the Grafana dashboard (#635)', () => {
  test('the Export page downloads the dashboard that ships with the app, and says how to import it', async () => {
    const page = await (await webApp(true)).show({ method: 'GET', path: '/export' })
    const section = render(page.html).querySelector('section[aria-label="Grafana dashboard"]')
    const link = section?.querySelector('a[download="forecaster-grafana-dashboard.json"]')

    const dashboard = JSON.parse(decodeURIComponent(link?.getAttribute('href')?.replace(/^data:application\/json;charset=utf-8,/, '') ?? '')) as {
      title: string
      templating: { list: { name: string }[] }
    }
    expect(dashboard.title).toBe("Forecaster: a milestone's figures")
    expect(dashboard.templating.list.map(({ name }) => name)).toContain('milestone')
    expect(section?.textContent).toContain('Dashboards → New → Import')
    expect(section?.textContent).toContain('forecaster.team.name')
  })
})

describe('the shared HTML file', () => {
  test('has no Export page, and the Milestone forecast screen links none', async () => {
    const app = await webApp(false)

    expect((await app.show({ method: 'GET', path: '/export' })).status).toBe(404)
    expect((await app.show({ method: 'GET', path: '/' })).html).not.toContain('/export')
  })
})

describe('in the local server build', () => {
  test('the Export page offers the download, saying there is nothing to export before a forecast', async () => {
    const storage = openWebStorage(undefined)
    const forecasting = openForecasting({ storage, clock })

    const reply = await route({ method: 'GET', path: '/export' }, forecasting, undefined, undefined, exporting())

    expect(reply).toMatchObject({ kind: 'html', status: 200 })
    const html = reply.kind === 'html' ? reply.html : ''
    expect(render(html).querySelector('a[download$=".csv"]')).toBeNull()
    expect(html).toContain('No forecast to export yet')
    expect(render(html).querySelector('a[download="forecaster-grafana-dashboard.json"]')).not.toBeNull()
  })
})

describe('with a costed setup', () => {
  test('the file carries the cost at each level and spent so far', async () => {
    const forecasting = await forecastingForTest({ costing: true })
    await enter(forecasting, { startDate: '2026-09-01', ticketsRemaining: '100' }, { low: '4', high: '8' })
    for (const edit of [
      { kind: 'addSetup', harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5' },
      { kind: 'setPlan', setup: 1, plan: 'subscription', seats: '2', fee: '100', feeAsOf: '2026-08-01' },
      { kind: 'costWith', setup: 1 },
    ] as const)
      await forecasting.submit({ form: 'cost', edit })

    const reply = await route({ method: 'GET', path: '/export' }, forecasting, undefined, undefined, exporting())
    const rows = download(reply.kind === 'html' ? reply.html : '')
      .rows.filter((row) => row.startsWith(NOW))
      .map((row) => row.split(',').slice(3, 5))

    expect(rows.filter(([figure]) => figure?.startsWith('forecaster.milestone.cost') || figure === 'forecaster.milestone.spent_so_far')).toEqual([
      ['forecaster.milestone.cost', '50'],
      ['forecaster.milestone.cost', '70'],
      ['forecaster.milestone.cost', '85'],
      ['forecaster.milestone.cost', '95'],
      ['forecaster.milestone.spent_so_far', ''],
    ])
  })
})

import { afterEach, describe, expect, test } from 'vitest'
import { startAppAndOpenBrowser, type RunningApp } from '../../src/app/launch.js'
import { post } from './forms.js'
import { cannedConnector, type CannedFixture } from '../../src/connectors/canned.js'
import type { Choice, Connector } from '../../src/connectors/connector.js'
import type { Connecting } from '../../src/forecast/index.js'
import { openMemorySecrets } from '../../src/secrets/memorySecrets.js'
import { openSqliteStorage } from '../../src/storage/sqliteStorage.js'
import type { TeamStorage } from '../trackerScenario.js'
import { all, render } from './dom.js'
import { found } from './found.js'

// Candidates for comparable work on the Inputs screen (#205), through the local server, on the canned connector: the
// query parameter opening one, and the openings the server keeps for the step's script to ask in. Which are read,
// and how they are grouped, are Seam B's (test/forecast/candidates.test.ts); how they are drawn, the component
// test's (test/app/components/candidatesSection.test.ts).

const checkout: Choice = { kind: 'milestone', name: 'Checkout v2', query: 'milestone:"Checkout v2"' }
const payments: Choice = { kind: 'label', name: 'payments', query: 'label:"payments"' }
const bug: Choice = { kind: 'label', name: 'bug', query: 'label:"bug"' }
const broken: Choice = { kind: 'label', name: 'broken', query: 'label:"broken"' }

/** A ticket finished on each day in `days`. */
const finishedOn = (prefix: string, days: string[]) => days.map((day, n) => ({ id: `${prefix}${n}`, finishedAt: `${day}T10:00:00Z` }))

const FIXTURE: CannedFixture = {
  milestoneChoices: [
    { kind: 'milestone', choices: [checkout], pastLimit: false },
    { kind: 'label', choices: [payments, bug, broken], pastLimit: false },
  ],
  reads: {
    // 2 a week, every week from its start on 1 Oct; the reads reach whole from the week of 17 Sep, two weeks before
    [checkout.query]: {
      tickets: [
        { id: 'm-open' },
        ...finishedOn('m', [
          '2026-10-02',
          '2026-10-03',
          '2026-10-09',
          '2026-10-10',
          '2026-10-16',
          '2026-10-17',
          '2026-10-23',
          '2026-10-24',
          '2026-10-30',
          '2026-10-31',
          '2026-11-06',
          '2026-11-07',
        ]),
      ],
      incomplete: false,
    },
    [payments.query]: { tickets: [{ id: 'p-open' }, ...finishedOn('p', ['2026-10-02', '2026-10-30'])], incomplete: false },
    [broken.query]: { failure: 'unavailable' },
  },
}

let app: RunningApp | undefined
let storage: TeamStorage | undefined
let reads: string[] = []

afterEach(async () => {
  await app?.close()
  app = undefined
  storage?.close()
  storage = undefined
})

async function startConnected(): Promise<RunningApp> {
  storage = openSqliteStorage(':memory:')
  const counted = (connector: Connector): Connector => ({ ...connector, read: (query, since) => (reads.push(query), connector.read(query, since)) })
  const connecting: Connecting = {
    connections: storage,
    queries: storage,
    setup: storage,
    secrets: openMemorySecrets(),
    connector: () => counted(cannedConnector(FIXTURE)),
  }
  app = await startAppAndOpenBrowser({
    port: 0,
    openBrowser: () => {},
    storage,
    connecting,
    clock: { now: () => '2026-11-12T09:00:00Z', timeZone: 'UTC' },
  })
  await post(app, '/inputs/connect', { tracker: 'github', repo: 'shop-team/shop', token: 'token' })
  await post(app, '/inputs/milestone', { name: 'Checkout v2', startDate: '2026-10-01', ticketsRemaining: '30' })
  await post(app, '/inputs/milestone-query/add', { ...checkout })
  reads = []
  return app
}

const page = async (running: RunningApp, path = '/inputs?step=comparableWork'): Promise<string> => (await fetch(new URL(path, running.url))).text()

/** The Comparable work step. */
function stepOf(html: string): string {
  const start = html.indexOf('id="comparable-work"')
  expect(start).toBeGreaterThan(-1)
  return html.slice(start, html.indexOf('</section>', start))
}

/** The candidates block's opening, as the page names it. */
const openingOf = (html: string): string => found(stepOf(html), /data-opening="([^"]+)"/, 1)

/** The candidates `html` shows, each by its query, sorted. */
const shown = (html: string): (string | null)[] =>
  all(render(html), 'li[data-query]')
    .map((candidate) => candidate.getAttribute('data-query'))
    .sort()

/** What the step's script asks for once `choices` are opened, in `opening`. */
function candidatesPath(opening: string, choices: Choice[]): string {
  const params = new URLSearchParams({ opening })
  for (const choice of choices) for (const [field, value] of Object.entries(choice)) params.append(field, value)
  return `/inputs/comparable-work-candidates?${params}`
}

describe('candidates for comparable work', () => {
  test('comparableOpen, in the step’s URL, opens one: reads it alone, and shows it', async () => {
    const running = await startConnected()

    const step = stepOf(await page(running, `/inputs?step=comparableWork&comparableOpen=${encodeURIComponent(payments.query)}`))

    expect(reads).toEqual([payments.query])
    expect(shown(step)).toEqual([payments.query])
  })

  test('the step’s script asks for the candidates opened, each read once in the opening', async () => {
    const running = await startConnected()
    const opening = openingOf(await page(running))

    await page(running, candidatesPath(opening, [payments]))
    const html = await page(running, candidatesPath(opening, [payments, bug]))

    // bug matches nothing, so its one read is made over its whole history too
    expect(reads).toEqual([payments.query, bug.query, bug.query])
    expect(shown(html)).toEqual([bug.query, payments.query].sort())
  })

  test('in an opening the server no longer keeps, the candidates are read in a fresh one', async () => {
    const running = await startConnected()

    const html = await page(running, candidatesPath('gone', [payments]))

    expect(reads).toEqual([payments.query])
    expect(shown(html)).toEqual([payments.query])
  })

  test('the server keeps the latest 32 openings: in one older, a candidate already read is read afresh', async () => {
    const running = await startConnected()
    const opening = openingOf(await page(running))
    await page(running, candidatesPath(opening, [payments]))

    for (let later = 0; later < 32; later += 1) await page(running, candidatesPath(`later-${later}`, []))
    await page(running, candidatesPath(opening, [payments]))

    expect(reads).toEqual([payments.query, payments.query])
  })

  test('asked for a candidate it can’t read, or for a page or form the server doesn’t serve, it answers not found', async () => {
    const running = await startConnected()

    expect((await fetch(new URL('/inputs/comparable-work-candidates?opening=x&kind=nope&name=n&query=q', running.url))).status).toBe(404)
    expect((await fetch(new URL('/inputs/comparable-work-candidates?opening=x&kind=label&name=n', running.url))).status).toBe(404)
    expect((await fetch(new URL('/inputs/nope', running.url))).status).toBe(404)
    expect((await post(running, '/inputs/nope', {})).status).toBe(404)
  })
})

import { describe, expect, test } from 'vitest'
import { route } from '../../src/app/routes.js'
import type { MarkedTicket } from '../../src/forecast/index.js'
import { checkoutFixture, forecastingForTest, type ForecastingForTest } from '../forecast/forecastingForTest.js'
import { allByRole, byRole, hasRole, postsTo, render, text } from './dom.js'

// Agent setups' usage records (ticket #461), through the routes: above the list, when records were last read, "Read
// records again", and the records matching no setup or that couldn't be read, linking their tickets; none in the web build.

const MARKER = 'Forecaster usage record v1'
const fields = (runId: string, effort = 'medium') => ({
  version: 1,
  runId,
  timestamp: '2026-11-10T09:00:00Z',
  harness: 'claudeCode',
  harnessVersion: '2.1.0',
  effort,
  models: [{ provider: 'anthropic', id: 'claude-opus-5-5', tokens: { input: 1, output: 2, cacheWrite: 3, cacheRead: 4 } }],
})
const record = (runId: string, effort?: string) => `${MARKER}\n\n\`\`\`json\n${JSON.stringify(fields(runId, effort), null, 2)}\n\`\`\`\n`
const ticket = (number: number, comments: string[]): MarkedTicket => ({
  id: `I_${number}`,
  url: `https://github.com/shop-team/shop/issues/${number}`,
  finishedAt: '2026-11-10T10:00:00Z',
  comments,
})

async function screenOf(team: ForecastingForTest): Promise<ReturnType<typeof render>> {
  const reply = await route({ method: 'GET', path: '/agent-setups' }, team)
  if (reply.kind !== 'html') throw new Error(`/agent-setups answers with no screen: ${reply.kind}`)
  return render(reply.html)
}

describe('the local server build, connected to a tracker', () => {
  const team = () =>
    forecastingForTest({
      costing: true,
      connected: true,
      fixture: { ...checkoutFixture(), commented: [ticket(3, [record('run-1'), record('run-2')]), ticket(12, [`${MARKER}\n\nnot a record`])] },
    })

  test('before a read, says records haven’t been read, offering “Read records again”', async () => {
    const screen = await screenOf(await team())

    expect(text(screen)).toContain('Usage records haven’t been read from the tracker yet.')
    expect(postsTo(byRole(screen, 'button', { name: 'Read records again' }))).toBe('/agent-setups/read-records')
  })

  test('“Read records again” reads them, back to Agent setups, which says when, those matching no setup and those it couldn’t read, linking their tickets', async () => {
    const forecasting = await team()

    expect(await route({ method: 'POST', path: '/agent-setups/read-records', form: new URLSearchParams() }, forecasting)).toEqual({
      kind: 'redirect',
      location: '/agent-setups',
    })

    const screen = await screenOf(forecasting)
    expect(text(screen)).toContain('Usage records last read from the tracker on 12 Nov 2026.')
    expect(text(screen)).toContain('2 records match no setup.')
    expect(text(screen)).toContain('1 record couldn’t be read: #12.')
    expect(allByRole(screen, 'link', { name: '#12' }).map((link) => link.getAttribute('href'))).toEqual(['https://github.com/shop-team/shop/issues/12'])
  })
})

test('Agent setups says how many tickets were worked with mixed setups and not counted for any', async () => {
  const mixed = [ticket(3, [record('run-1'), record('run-2', 'high')]), ticket(4, [record('run-3', 'low'), record('run-4')])]
  const forecasting = await forecastingForTest({ costing: true, connected: true, fixture: { ...checkoutFixture(), commented: mixed } })

  await route({ method: 'POST', path: '/agent-setups/read-records', form: new URLSearchParams() }, forecasting)

  expect(text(await screenOf(forecasting))).toContain('2 tickets were worked with mixed setups, so they aren’t counted for any setup.')
})

test('Agent setups says how many runs are left unspread, on a parent with no finished leaf', async () => {
  const parent = (number: number, comments: string[]) => {
    const { finishedAt: _, ...open } = ticket(number, comments)
    return { ...open, leaves: [{ id: `I_${number}1` }] }
  }
  const said = async (commented: MarkedTicket[]) => {
    const forecasting = await forecastingForTest({ costing: true, connected: true, fixture: { ...checkoutFixture(), commented } })
    await route({ method: 'POST', path: '/agent-setups/read-records', form: new URLSearchParams() }, forecasting)
    return text(await screenOf(forecasting))
  }

  expect(await said([parent(5, [record('run-1'), record('run-2')])])).toContain(
    '2 runs on a parent ticket, such as a spec, won’t count for any setup until one of its tickets finishes.',
  )
  expect(await said([ticket(3, [record('run-1')])])).not.toContain('on a parent ticket')
})

test('the web build, which reads no tracker, says nothing of records', async () => {
  const team = await forecastingForTest({ costing: true, browser: true })

  const screen = await screenOf(team)

  expect(hasRole(screen, 'button', { name: 'Read records again' })).toBe(false)
  expect(text(screen)).not.toContain('Usage records')
})

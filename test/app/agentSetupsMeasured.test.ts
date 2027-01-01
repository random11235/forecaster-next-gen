import { describe, expect, test } from 'vitest'
import { route } from '../../src/app/routes.js'
import type { MarkedTicket } from '../../src/forecast/index.js'
import { checkoutFixture, forecastingForTest, type ForecastingForTest } from '../forecast/forecastingForTest.js'
import { around, byRole, hasRole, one, postsTo, render, text } from './dom.js'

// Measured usage on Agent setups (ticket #463), through the routes: usage's Source, Typed or Measured, once the setup
// has 5 measured tickets; the note below that; and records matching no setup offered as setups. None in the web build.

const MARKER = 'Forecaster usage record v1'
const record = (runId: string, model = 'claude-opus-5-5') =>
  `${MARKER}\n\n\`\`\`json\n${JSON.stringify(
    {
      version: 1,
      runId,
      timestamp: '2026-11-10T09:00:00Z',
      harness: 'claudeCode',
      harnessVersion: '2.1.0',
      effort: 'medium',
      models: [{ provider: 'anthropic', id: model, tokens: { input: 1000, output: 2000, cacheWrite: 3000, cacheRead: 4000 } }],
    },
    null,
    2,
  )}\n\`\`\`\n`
/** `count` finished tickets, each with one run on `model`. */
const tickets = (count: number, model?: string): MarkedTicket[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `I_${index + 1}`,
    url: `https://github.com/shop-team/shop/issues/${index + 1}`,
    finishedAt: `2026-11-${String(index + 1).padStart(2, '0')}T10:00:00Z`,
    comments: [record(`run-${index + 1}`, model)],
  }))

const post = (forecasting: ForecastingForTest, path: string, fields: Record<string, string>) =>
  route({ method: 'POST', path, form: new URLSearchParams(fields) }, forecasting)

async function screenOf(team: ForecastingForTest): Promise<ReturnType<typeof render>> {
  const reply = await route({ method: 'GET', path: '/agent-setups' }, team)
  if (reply.kind !== 'html') throw new Error(`/agent-setups answers with no screen: ${reply.kind}`)
  return render(reply.html)
}

/** Where a button posts: the form it names (`form="…"`), else the one it is in. */
const buttonPosts = (page: ReturnType<typeof render>, button: ReturnType<typeof one>): string | null => {
  const owner = button.getAttribute('form')
  return owner === null ? postsTo(button) : one(page, `form#${owner}`).getAttribute('action')
}

const OPUS = { harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5' }

/** The local server build, connected, its tracker holding `commented`, with Claude Code · claude-opus-5-5 · medium added and records read. */
async function team(commented: MarkedTicket[]) {
  const forecasting = await forecastingForTest({ costing: true, connected: true, fixture: { ...checkoutFixture(), commented } })
  await post(forecasting, '/agent-setups/add', OPUS)
  await post(forecasting, '/agent-setups/read-records', {})
  return forecasting
}

describe('the local server build', () => {
  test('below 5 measured tickets, says how many are measured, offering no Source', async () => {
    const usage = byRole(await screenOf(await team(tickets(3))), 'region', { name: 'Usage per ticket' })

    expect(text(usage)).toContain('3 of 5 tickets measured: Measured is offered from 5.')
    expect(text(usage)).not.toContain('On average')
    expect(hasRole(usage, 'radio', { name: 'Measured' })).toBe(false)
  })

  test('from 5, offers Measured, which saves, and the list says usage is measured', async () => {
    const forecasting = await team(tickets(5))
    const usage = byRole(await screenOf(forecasting), 'region', { name: 'Usage per ticket' })
    const measured = byRole(usage, 'radio', { name: 'Measured' })
    expect(postsTo(around(measured, 'form'))).toBe('/agent-setups/usage-source')

    expect(await post(forecasting, '/agent-setups/usage-source', { setup: '1', source: 'measured' })).toEqual({
      kind: 'redirect',
      location: '/agent-setups?setup=1',
    })

    const screen = await screenOf(forecasting)
    expect(text(byRole(screen, 'region', { name: 'Agent setups' }))).toContain('metered · usage measured')
  })

  test('with Typed chosen, says nothing of the measured tickets, which the forecast does not use (ticket #589)', async () => {
    const usage = byRole(await screenOf(await team(tickets(5))), 'region', { name: 'Usage per ticket' })

    expect(byRole(usage, 'radio', { name: 'Typed' }).hasAttribute('checked')).toBe(true)
    expect(text(usage)).not.toContain('Measured from')
    expect(text(usage)).not.toContain('On average a ticket took')
    expect(usage.querySelector('p.hint.measured')).toBeNull()
  })

  test('typed ranges the records read differently carry the chip, which follows the records', async () => {
    const forecasting = await team(tickets(5))
    const typed = { setup: '1', 'input-low': '0', 'input-high': '10', 'output-low': '0', 'output-high': '0' }
    await post(forecasting, '/agent-setups/usage', { ...typed, 'cacheWrite-low': '0', 'cacheWrite-high': '0', 'cacheRead-low': '0', 'cacheRead-high': '0' })

    const screen = await screenOf(forecasting)
    const usage = byRole(screen, 'region', { name: 'Usage per ticket' })

    expect(text(usage)).toContain('The records read differently')
    const follow = one(usage, 'details.reads-differently button')
    expect(text(follow)).toBe('Follow the records')
    expect(buttonPosts(screen, follow)).toBe('/agent-setups/usage-source')
    expect(one(screen, 'form#follow-records input[name=source]').getAttribute('value')).toBe('measured')
  })

  describe('the typed ranges (ticket #570)', () => {
    const TYPED = {
      setup: '1',
      'input-low': '100',
      'input-high': '200',
      'output-low': '300',
      'output-high': '400',
      'cacheWrite-low': '500',
      'cacheWrite-high': '600',
      'cacheRead-low': '700',
      'cacheRead-high': '800',
    }
    const rangesShown = (usage: ReturnType<typeof byRole>): boolean => hasRole(usage, 'button', { name: 'Save usage' }) || hasRole(usage, 'table')

    test('Measured in use hides them and Save usage, keeping the Source, the measured average and the Recording usage hint', async () => {
      const forecasting = await team(tickets(5))
      await post(forecasting, '/agent-setups/usage-source', { setup: '1', source: 'measured' })

      const usage = byRole(await screenOf(forecasting), 'region', { name: 'Usage per ticket' })

      expect(rangesShown(usage)).toBe(false)
      expect(byRole(usage, 'radio', { name: 'Measured' }).hasAttribute('checked')).toBe(true)
      expect(text(usage)).toContain('Measured from the 5 tickets finished most recently. On average a ticket took Input 1,000')
      expect(text(usage)).toContain('Recording usage')
    })

    test('Measured in use, a refused source still says why', async () => {
      const forecasting = await team(tickets(5))
      await post(forecasting, '/agent-setups/usage-source', { setup: '1', source: 'measured' })

      const reply = await post(forecasting, '/agent-setups/usage-source', { setup: '1', source: 'guessed' })
      if (reply.kind !== 'html') throw new Error(`a refused source answers with no screen: ${reply.kind}`)

      expect(text(byRole(render(reply.html), 'region', { name: 'Usage per ticket' }))).toContain('Pick where usage comes from: typed or measured.')
    })

    test('Measured falling back shows them, with the warning', async () => {
      const forecasting = await team(tickets(5))
      await post(forecasting, '/agent-setups/usage', TYPED)
      await post(forecasting, '/agent-setups/usage-source', { setup: '1', source: 'measured' })
      forecasting.fixture.commented = tickets(4)
      await post(forecasting, '/agent-setups/read-records', {})

      const usage = byRole(await screenOf(forecasting), 'region', { name: 'Usage per ticket' })

      expect(rangesShown(usage)).toBe(true)
      expect(text(usage)).toContain('so the typed ranges are used')
    })

    test('switching from Measured back to Typed shows them as saved', async () => {
      const forecasting = await team(tickets(5))
      await post(forecasting, '/agent-setups/usage', TYPED)
      await post(forecasting, '/agent-setups/usage-source', { setup: '1', source: 'measured' })
      await post(forecasting, '/agent-setups/usage-source', { setup: '1', source: 'typed' })

      const usage = byRole(await screenOf(forecasting), 'region', { name: 'Usage per ticket' })

      expect(rangesShown(usage)).toBe(true)
      expect(byRole(usage, 'spinbutton', { name: 'Input, low' })).toHaveProperty('value', '100')
      expect(byRole(usage, 'spinbutton', { name: 'Cache read, high' })).toHaveProperty('value', '800')
    })
  })

  test('records matching no setup are offered as a setup, which adds it', async () => {
    const forecasting = await team(tickets(2, 'claude-sonnet-5-5'))
    const screen = await screenOf(forecasting)

    expect(text(screen)).toContain('2 records match no setup. Claude Code · claude-sonnet-5-5 · medium, 2 runs')
    const add = byRole(screen, 'button', { name: 'Add this setup' })
    expect(buttonPosts(screen, add)).toBe('/agent-setups/add')

    await post(forecasting, '/agent-setups/add', { ...OPUS, model: 'claude-sonnet-5-5' })
    expect(text(await screenOf(forecasting))).not.toContain('match no setup')
  })
})

test('the web build, which reads no tracker, offers no Measured source', async () => {
  const forecasting = await forecastingForTest({ costing: true, browser: true })
  await post(forecasting, '/agent-setups/add', OPUS)

  const usage = byRole(await screenOf(forecasting), 'region', { name: 'Usage per ticket' })

  expect(hasRole(usage, 'radio', { name: 'Measured' })).toBe(false)
  expect(text(usage)).not.toContain('measured')
})

import { describe, expect, test } from 'vitest'
import { openAppCosting } from '../../src/app/costing.js'
import { route } from '../../src/app/routes.js'
import { openWebApp } from '../../src/app/webApp.js'
import { openWebStorage } from '../../src/storage/webStorage.js'
import { forecastingForTest } from '../forecast/forecastingForTest.js'
import { memoryStore } from '../memoryStore.js'
import { allByRole, byRole, hasRole, one, render, text } from './dom.js'

// The routes' Agent setups screen, at /agent-setups, and the sidebar linking it on every screen, only where the
// team's handle costs (spec #451): the local server launched without cost, and the web build without it, have neither.

/** The sidebar's links on the screen `path` answers with. */
async function sidebarOf(costing: boolean, path: string, form?: Record<string, string>): Promise<string[]> {
  const team = await forecastingForTest({ costing })
  const reply = await route(form ? { method: 'POST', path, form: new URLSearchParams(form) } : { method: 'GET', path }, team)
  if (reply.kind !== 'html') throw new Error(`${path} answers with no screen: ${reply.kind}`)
  return allByRole(byRole(render(reply.html), 'navigation'), 'link').map(text)
}

describe('where the handle costs', () => {
  test('/agent-setups answers with the Agent setups screen, empty', async () => {
    const reply = await route({ method: 'GET', path: '/agent-setups' }, await forecastingForTest({ costing: true }))

    expect(reply.kind === 'html' && reply.status).toBe(200)
    expect(reply.kind === 'html' && text(one(render(reply.html), 'h1'))).toBe('No agent setups yet.')
  })

  test.each([
    ['the Milestone forecast', '/', undefined],
    ['Inputs', '/inputs', undefined],
    ['How it works', '/how-it-works', undefined],
    ['Inputs, a form refused', '/inputs/pace', { low: '9', high: '2' }],
  ])('%s links Agent setups in its sidebar, between Inputs and How it works', async (_, path, form) => {
    expect(await sidebarOf(true, path, form)).toEqual(['Milestone forecast', 'Inputs', 'Agent setups', 'How it works'])
  })
})

const ADD = { harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5' }
const post = (path: string, fields: Record<string, string>, saveInPlace = false) => ({ method: 'POST', path, form: new URLSearchParams(fields), saveInPlace })

describe('the local server’s Agent setups forms', () => {
  test('adding a setup goes to its form, listed by name', async () => {
    const team = await forecastingForTest({ costing: true })

    expect(await route(post('/agent-setups/add', ADD), team)).toEqual({ kind: 'redirect', location: '/agent-setups?setup=1' })
    const reply = await route({ method: 'GET', path: '/agent-setups?setup=1' }, team)
    const list = byRole(render(reply.kind === 'html' ? reply.html : ''), 'region', { name: 'Agent setups' })

    expect(allByRole(list, 'link').map(text)).toEqual(['Claude Code · claude-opus-5-5 · medium', 'Add a setup'])
  })

  test('a range saved in place answers with the screen; one refused, with it again, 400, saying why', async () => {
    const team = await forecastingForTest({ costing: true })
    await route(post('/agent-setups/add', ADD), team)

    const saved = await route(post('/agent-setups/usage', { setup: '1', 'input-low': '10', 'input-high': '20' }, true), team)
    const refused = await route(post('/agent-setups/usage', { setup: '1', 'input-low': '30', 'input-high': '20' }, true), team)

    expect(saved).toMatchObject({ kind: 'html', status: 200, path: '/agent-setups?setup=1' })
    expect(refused).toMatchObject({ kind: 'html', status: 400, path: '/agent-setups?setup=1' })
    expect(text(byRole(render(refused.kind === 'html' ? refused.html : ''), 'alert'))).toBe('Input’s low is above its high.')
  })

  test('removing a setup goes back to the list', async () => {
    const team = await forecastingForTest({ costing: true })
    await route(post('/agent-setups/add', ADD), team)

    expect(await route(post('/agent-setups/remove', { setup: '1' }), team)).toEqual({ kind: 'redirect', location: '/agent-setups' })
    expect((await team.agentSetupsView()).setups).toEqual([])
  })
})

describe('the Pricing plan form (ticket #458)', () => {
  test('a subscription posted saves its seats, fee and as-of date; seats refused answer 400, saying why', async () => {
    const team = await forecastingForTest({ costing: true })
    await route(post('/agent-setups/add', ADD), team)

    const saved = await route(post('/agent-setups/plan', { setup: '1', plan: 'subscription', seats: '4', fee: '100', feeAsOf: '2026-12-01' }, true), team)
    const refused = await route(post('/agent-setups/plan', { setup: '1', plan: 'subscription', seats: '-1', fee: '100', feeAsOf: '' }, true), team)

    expect(saved).toMatchObject({ kind: 'html', status: 200, path: '/agent-setups?setup=1' })
    expect((await team.agentSetupsView()).setups[0]?.plan).toBe('subscription · 4 seats × $100/mo, prorated')
    expect(refused).toMatchObject({ kind: 'html', status: 400 })
    expect(text(byRole(render(refused.kind === 'html' ? refused.html : ''), 'alert'))).toBe('Seats must be a whole number, 0 or more.')
  })

  test('a setup added on a subscription sits beside its metered twin', async () => {
    const team = await forecastingForTest({ costing: true })
    await route(post('/agent-setups/add', ADD), team)

    expect(await route(post('/agent-setups/add', { ...ADD, plan: 'subscription' }), team)).toEqual({ kind: 'redirect', location: '/agent-setups?setup=2' })
    expect((await team.agentSetupsView()).setups.map(({ plan }) => plan)).toEqual(['metered', 'subscription'])
  })
})

describe('costing the forecast with a setup (ticket #456)', () => {
  test('“Cost the forecast with this setup” badges it in the list, and its form then offers to stop costing with it', async () => {
    const team = await forecastingForTest({ costing: true })
    await route(post('/agent-setups/add', ADD), team)
    const formOf = async () => {
      const reply = await route({ method: 'GET', path: '/agent-setups?setup=1' }, team)
      return render(reply.kind === 'html' ? reply.html : '')
    }
    expect(byRole(await formOf(), 'button', { name: 'Cost the forecast with this setup' })).toBeDefined()

    expect(await route(post('/agent-setups/cost-with', { setup: '1' }), team)).toEqual({ kind: 'redirect', location: '/agent-setups?setup=1' })
    const costed = await formOf()
    expect(text(byRole(costed, 'region', { name: 'Agent setups' }))).toContain('Costs the forecast')

    await route(post('/agent-setups/stop-costing', { setup: '1' }), team)
    expect(text(byRole(await formOf(), 'region', { name: 'Agent setups' }))).not.toContain('Costs the forecast')
  })

  test('How it works explains how cost is drawn only where the handle costs', async () => {
    const shown = async (costing: boolean) => {
      const reply = await route({ method: 'GET', path: '/how-it-works' }, await forecastingForTest({ costing }))
      return hasRole(render(reply.kind === 'html' ? reply.html : ''), 'region', { name: 'How cost is drawn' })
    }

    expect(await shown(true)).toBe(true)
    expect(await shown(false)).toBe(false)
  })
})

describe('the web build’s Agent setups', () => {
  test('a setup added, and its model’s prices, are kept in the browser through a reload', async () => {
    const items = memoryStore()
    const open = () => {
      const storage = openWebStorage(items)
      const costing = openAppCosting(storage, () => Promise.reject(new Error('Nothing is fetched.')), { now: () => '2026-12-06T09:00:00Z', timeZone: 'UTC' })
      return openWebApp({ storage, ...(costing && { costing }) })
    }
    await open().show(post('/agent-setups/add', ADD))
    await open().show(post('/agent-setups/prices', { setup: '1', input: '5', output: '25', cacheWrite: '6.25', cacheRead: '0.5' }))

    const page = render((await open().show({ method: 'GET', path: '/agent-setups' })).html)

    expect(text(byRole(page, 'region', { name: 'Agent setups' }))).toContain('Claude Code · claude-opus-5-5 · medium metered · Needs usage per ticket')
    expect(text(byRole(page, 'region', { name: 'Agent setups' }))).not.toContain('Needs prices')
  })
})

describe('where it costs nothing', () => {
  test('/agent-setups is not found, and no sidebar links it', async () => {
    const team = await forecastingForTest()

    expect(await route({ method: 'GET', path: '/agent-setups' }, team)).toEqual({ kind: 'notFound' })
    expect(await sidebarOf(false, '/inputs')).toEqual(['Milestone forecast', 'Inputs', 'How it works'])
    expect(await route(post('/agent-setups/add', ADD), team)).toEqual({ kind: 'notFound' })
  })
})

describe('prices following models.dev (ticket #459)', () => {
  const OPUS = { provider: 'anthropic', id: 'claude-opus-5-5', name: 'Claude Opus 5.5', prices: { input: 5, output: 25, cacheWrite: 6.25, cacheRead: 0.5 } }

  test('a model picked from the catalogue is added; a typed price follows models.dev again; “Fetch prices again” goes to the setup', async () => {
    let models = [OPUS]
    const team = await forecastingForTest({ costing: { read: async () => ({ ok: true, models }) } })
    await route({ method: 'GET', path: '/agent-setups' }, team)

    expect(await route(post('/agent-setups/add', { harness: 'claudeCode', effort: 'medium', pick: 'anthropic/claude-opus-5-5' }), team)).toEqual({
      kind: 'redirect',
      location: '/agent-setups?setup=1',
    })
    await route(post('/agent-setups/prices', { setup: '1', input: '4' }), team)
    expect(await route(post('/agent-setups/follow-models-dev', { setup: '1', kind: 'input' }), team)).toEqual({
      kind: 'redirect',
      location: '/agent-setups?setup=1',
    })
    models = [{ ...OPUS, prices: { ...OPUS.prices, input: 6 } }]
    expect(await route(post('/agent-setups/fetch-prices', { setup: '1' }), team)).toEqual({ kind: 'redirect', location: '/agent-setups?setup=1' })

    expect((await team.agentSetupsView({ setup: 1 })).form?.pricesShown.kinds.input).toMatchObject({ dollars: 6, source: 'modelsDev' })
  })
})

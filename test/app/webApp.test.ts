import { describe, expect, test } from 'vitest'
import { APP_VERSION } from '../../src/forecast/index.js'
import { openAppCosting } from '../../src/app/costing.js'
import { openWebApp } from '../../src/app/webApp.js'
import { openWebStorage } from '../../src/storage/webStorage.js'
import { defaultTeam } from './defaultTeam.js'
import { all, byRole, capacitySection, hasRole, one, render, text } from './dom.js'

// The web build's screens, as its page asks for them (#114): no server, so the app answers each request itself and
// follows a redirect to the screen it names.

const TODAY = '2026-10-30'

/** A web app on empty browser storage, as a viewer opening the shared page for the first time sees it. */
function firstOpen() {
  const storage = openWebStorage(undefined)
  return { storage, app: openWebApp({ storage, clock: { now: () => `${TODAY}T09:00:00Z`, timeZone: 'UTC' } }) }
}

const TEAM = defaultTeam('').id

const post = (path: string, fields: Record<string, string>) => ({ method: 'POST', path, form: new URLSearchParams(fields) })

describe('web app', () => {
  test('on first open, shows the empty state with no sample data, under the default team', async () => {
    const { storage, app } = firstOpen()

    const page = await app.show({ method: 'GET', path: '/' })

    expect(page).toMatchObject({ path: '/', status: 200 })
    expect(page.html).toContain('No milestone defined yet')
    expect(page.html).not.toContain('Checkout v2')
    expect(storage.teams()).toEqual([{ ...defaultTeam(''), installedAt: expect.any(String) }])
  })

  test('opened again on the same storage, adds no other team', () => {
    const { storage } = firstOpen()

    openWebApp({ storage, clock: { now: () => `${TODAY}T09:00:00Z`, timeZone: 'UTC' } })

    expect(storage.teams()).toHaveLength(1)
  })

  test('the EM can enter a milestone and its pace and is shown it forecast', async () => {
    const { app } = firstOpen()

    await app.show(post('/inputs/milestone', { name: 'Launch', startDate: '2026-11-02', ticketsRemaining: '30' }))
    const page = await app.show(post('/inputs/pace', { low: '5', high: '10' }))

    expect(page).toMatchObject({ path: '/', status: 200 })
    expect(hasRole(render(page.html), 'region', { name: 'Forecast' })).toBe(true)
  })

  test('costed, the forecast gives the date alone in its headline and rows, and all of Cost below', async () => {
    const storage = openWebStorage(undefined)
    const clock = { now: () => `${TODAY}T09:00:00Z`, timeZone: 'UTC' }
    const costing = openAppCosting(storage, () => Promise.reject(new Error('Nothing is fetched.')), clock)
    const app = openWebApp({ storage, clock, ...(costing && { costing }) })
    const usage = Object.fromEntries(
      ['input', 'output', 'cacheWrite', 'cacheRead'].flatMap((kind) => [
        [`${kind}-low`, '1000000'],
        [`${kind}-high`, '1000000'],
      ]),
    )
    for (const [path, fields] of [
      ['/inputs/milestone', { name: 'Launch', startDate: '2026-11-02', ticketsRemaining: '30' }],
      ['/inputs/pace', { low: '5', high: '10' }],
      ['/agent-setups/add', { harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5' }],
      ['/agent-setups/usage', { setup: '1', ...usage }],
      ['/agent-setups/prices', { setup: '1', input: '5', output: '25', cacheWrite: '6.25', cacheRead: '0.5' }],
      ['/agent-setups/cost-with', { setup: '1' }],
    ] as const)
      await app.show(post(path, fields))

    const page = render((await app.show({ method: 'GET', path: '/' })).html)

    expect(text(one(page, 'h1'))).not.toContain('$')
    expect(
      all(byRole(page, 'region', { name: 'Forecast' }), 'li')
        .map(text)
        .join(),
    ).not.toContain('$')
    expect(text(one(byRole(page, 'region', { name: 'Cost' }), 'h2'))).toMatch(/^Cost: likely \$[\d,]+, up to \$[\d,]+$/)
    expect(hasRole(byRole(page, 'region', { name: 'Cost' }), 'img', { name: /^Cost by token kind: / })).toBe(true)
  })

  test('with a costing and no costed setup, the forecast’s Cost section says Cost needs an agent setup, linking to Agent setups', async () => {
    const storage = openWebStorage(undefined)
    const clock = { now: () => `${TODAY}T09:00:00Z`, timeZone: 'UTC' }
    const costing = openAppCosting(storage, () => Promise.reject(new Error('Nothing is fetched.')), clock)
    const app = openWebApp({ storage, clock, ...(costing && { costing }) })
    await app.show(post('/inputs/milestone', { name: 'Launch', startDate: '2026-11-02', ticketsRemaining: '30' }))
    await app.show(post('/inputs/pace', { low: '5', high: '10' }))

    const section = byRole(render((await app.show({ method: 'GET', path: '/' })).html), 'region', { name: 'Cost' })

    expect(text(section)).toBe('Cost Cost needs an agent setup: add one, and cost the forecast with it, on Agent setups.')
    expect(byRole(section, 'link', { name: 'Agent setups' }).getAttribute('href')).toBe('/agent-setups')
  })

  test('without a costing, the forecast has no Cost section', async () => {
    const { app } = firstOpen()
    await app.show(post('/inputs/milestone', { name: 'Launch', startDate: '2026-11-02', ticketsRemaining: '30' }))

    const page = render((await app.show(post('/inputs/pace', { low: '5', high: '10' }))).html)

    expect(hasRole(page, 'region', { name: 'Cost' })).toBe(false)
  })

  test('a save in place answers with the Inputs screen', async () => {
    const { app } = firstOpen()

    const page = await app.show({ ...post('/inputs/milestone', { name: 'Launch', startDate: '2026-11-02', ticketsRemaining: '30' }), saveInPlace: true })

    expect(page).toMatchObject({ path: '/inputs', status: 200 })
    expect(page.html).toContain('value="Launch"')
  })

  test('on browser storage holding data it cannot read, fails each screen as the server does, naming the key, and keeps the data', async () => {
    // a later build's data, written straight into the store: this build can't write it
    const later = JSON.stringify({ teams: [{ ...defaultTeam(''), source: 'trello' }] })
    const items = new Map([['forecaster', later]])
    const storage = openWebStorage({ getItem: (key) => items.get(key) ?? null, setItem: (key, value) => void items.set(key, value) })
    const app = openWebApp({ storage, clock: { now: () => `${TODAY}T09:00:00Z`, timeZone: 'UTC' } })

    const shown = await app.show({ method: 'GET', path: '/' })
    // a failed post names no screen, so the URL stays as it was
    const posted = await app.show(post('/inputs/milestone', { name: 'Launch', startDate: '2026-11-02', ticketsRemaining: '30' }))

    expect(shown).toMatchObject({ path: '/', status: 500 })
    expect(posted).toStrictEqual({ status: 500, html: shown.html })
    expect(shown.html).toContain('Forecaster error: Error: browser storage&#39;s &#34;forecaster&#34; holds JSON of a shape')
    expect(items.get('forecaster')).toBe(later)
  })

  test('a refused form shows the Inputs screen again, refused', async () => {
    const { app } = firstOpen()

    const page = await app.show(post('/inputs/pace', { low: '10', high: '5' }))

    expect(page).toMatchObject({ path: '/inputs', status: 400 })
  })

  test('typed capacity comes back to the forecast; refused, the forecast is shown again, saying why', async () => {
    const { storage, app } = firstOpen()
    await app.show(post('/inputs/milestone', { name: 'Launch', startDate: '2026-11-02', ticketsRemaining: '30' }))
    await app.show(post('/inputs/pace', { low: '5', high: '10' }))

    expect(await app.show(post('/capacity/add', { percent: '0', from: '2026-11-02', to: '2026-11-06', note: 'Offsite' }))).toMatchObject({
      path: '/',
      status: 200,
    })
    const refused = await app.show(post('/capacity/add', { percent: 'half', from: '2026-11-09', to: '' }))

    expect(refused).toMatchObject({ path: '/', status: 400 })
    expect(capacitySection(refused.html).refused).toBe(true)
    expect(storage.capacityEntries(TEAM)).toHaveLength(1)
  })

  test('capacity switched off comes back to the forecast, its entries kept', async () => {
    const { storage, app } = firstOpen()
    await app.show(post('/inputs/milestone', { name: 'Launch', startDate: '2026-11-02', ticketsRemaining: '30' }))
    await app.show(post('/inputs/pace', { low: '5', high: '10' }))
    await app.show(post('/capacity/add', { percent: '0', from: '2026-11-02', to: '2026-11-06', note: 'Offsite' }))

    const off = await app.show(post('/capacity/switch', { on: 'false' }))

    expect(off).toMatchObject({ path: '/', status: 200 })
    expect(storage.capacityOn(TEAM)).toBe(false)
    expect(storage.capacityEntries(TEAM)).toHaveLength(1)
  })

  test('the Capacity section opens at its own URL, and stays open across saves', async () => {
    const { app } = firstOpen()
    await app.show(post('/inputs/milestone', { name: 'Launch', startDate: '2026-11-02', ticketsRemaining: '30' }))
    await app.show(post('/inputs/pace', { low: '5', high: '10' }))
    await app.show(post('/capacity/add', { percent: '0', from: '2026-11-02', to: '2026-11-06', note: 'Offsite' }))

    const opened = await app.show({ method: 'GET', path: '/?capacity=open' })
    expect(opened).toMatchObject({ path: '/?capacity=open', status: 200 })
    expect(capacitySection(opened.html).open).toBe(true)

    const saved = await app.show(post('/capacity/add?capacity=open', { percent: '0', from: '2026-11-30', to: '', note: 'Holiday' }))
    expect(saved).toMatchObject({ path: '/?capacity=open', status: 200 })
    expect(capacitySection(saved.html).open).toBe(true)
  })

  test('an edited capacity entry comes back to the forecast, changed', async () => {
    const { app } = firstOpen()
    await app.show(post('/inputs/milestone', { name: 'Launch', startDate: '2026-11-02', ticketsRemaining: '30' }))
    await app.show(post('/inputs/pace', { low: '5', high: '10' }))
    await app.show(post('/capacity/add', { percent: '0', from: '2026-11-02', to: '2026-11-06', note: 'Offsite' }))

    const page = await app.show(post('/capacity/edit', { id: '1', percent: '50', from: '2026-11-02', to: '2026-11-06', note: 'Half offsite' }))

    expect(page).toMatchObject({ path: '/', status: 200 })
    expect(page.html).toContain('Half offsite')
  })

  test('a lasting change proposed as the new usual, once made so, comes back to the section open, made the new usual', async () => {
    const { storage, app } = firstOpen()
    await app.show(post('/inputs/milestone', { name: 'Launch', startDate: '2026-11-02', ticketsRemaining: '30' }))
    // the weeks from 28 Sep to 19 Oct, the last whole one before 30 Oct's
    await app.show(post('/inputs/pace-counts', { counts: '4, 6, 5, 7' }))
    await app.show(post('/inputs/pace-mode', { paceMode: 'counts' }))
    await app.show(post('/capacity/add?capacity=open', { percent: '80', from: '2026-09-28', to: '', onward: 'on', note: 'Two left' }))

    const page = await app.show(post('/capacity/new-usual?capacity=open', { id: '1' }))

    expect(page).toMatchObject({ path: '/?capacity=open', status: 200 })
    expect(storage.capacityEntries(TEAM)).toMatchObject([{ id: 1, to: TODAY, newUsualOn: TODAY }])
  })

  test('a pace pattern’s action applied comes back to the forecast; refused, the forecast is shown again, saying why', async () => {
    const { storage, app } = firstOpen()
    await app.show(post('/inputs/milestone', { name: 'Launch', startDate: '2026-11-02', ticketsRemaining: '30' }))
    await app.show(post('/inputs/pace-counts', { counts: '4, 3, 5, 4, 4, 3, 4, 5, 3, 4, 8, 9, 7, 8' }))
    await app.show(post('/inputs/pace-mode', { paceMode: 'counts' }))

    const applied = await app.show(post('/pace-action/apply', { action: 'startFrom', date: '2026-09-28' }))

    expect(applied).toMatchObject({ path: '/', status: 200 })
    expect(storage.milestoneInputs(TEAM)?.paceWindow.action).toEqual({ kind: 'startFrom', date: '2026-09-28' })
    const refused = await app.show(post('/pace-action/apply', { action: 'startFrom', date: 'soon' }))
    expect(refused).toMatchObject({ path: '/', status: 400 })
    expect(hasRole(render(refused.html), 'alert')).toBe(true)
    expect(storage.milestoneInputs(TEAM)?.paceWindow.action).toEqual({ kind: 'startFrom', date: '2026-09-28' })
  })

  test('shows not found for anything but the screens', async () => {
    const { app } = firstOpen()

    const page = await app.show({ method: 'GET', path: '/nope' })

    expect(page).toMatchObject({ path: '/nope', status: 404 })
    expect(page.html).toContain('Not found')
  })

  test.each(['/', '/inputs', '/how-it-works'])('%s shows the version in its footer, with no live reload: there is no server', async (path) => {
    const { app } = firstOpen()

    const page = await app.show({ method: 'GET', path })

    expect(page.html).toContain(`<footer class="version">Forecaster ${APP_VERSION}</footer>`)
    expect(page.html).not.toContain('EventSource')
  })
})

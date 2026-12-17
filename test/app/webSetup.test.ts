import { describe, expect, test } from 'vitest'
import { cannedConnector, type CannedFixture } from '../../src/connectors/canned.js'
import { signInConnecting, type Connecting } from '../../src/forecast/index.js'
import { openWebApp, type WebApp } from '../../src/app/webApp.js'
import { openWebStorage, type KeyValueStore } from '../../src/storage/webStorage.js'
import { CHECKOUT, finishedOn, open, TODAY } from '../trackerScenario.js'
import { byRole, hasRole, render, text } from './dom.js'

type Page = ReturnType<typeof render>

// The web build's setup steps (#545), signed in with GitHub: the app as its page asks it, on the browser's storage,
// connecting with no token (the backend holds it) through the canned connector in place of the proxy. The routes and
// what each step shows are the local build's (setupSteps.test.ts, Seam B); here, that the web build runs them end to
// end, keeping all it reads in the browser's storage, and that GitHub refusing the sign-in says to sign in again.

const SIGN_IN_AGAIN =
  'GitHub refused the Forecaster’s sign-in: it has ended, or its access was taken back. Sign in with GitHub again; your setup and reads are kept.'

const OTHER_REPO = 'repo:other/shop label:x'
const PAYMENTS = { kind: 'label', name: 'payments', query: 'label:"payments"' } as const

/** A browser's storage, kept across a reload of the page. */
function browserStore(): KeyValueStore {
  const kept = new Map<string, string>()
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value) }
}

interface WebSetup {
  fixture: CannedFixture
  /** How many times the tracker has been asked to list the query steps' choices. */
  listings(): number
  /** The page as it is now: reloading opens the app afresh on the same browser storage. */
  app(): WebApp
  reload(): void
  readAt(instant: string): void
  show(path: string): Promise<Page>
  post(path: string, fields?: Record<string, string>): Promise<Page>
}

/** The web build signed in, reading at 09:00 on the canned connector until moved, its milestone typed as 30 tickets. */
async function signedIn(): Promise<WebSetup> {
  const fixture: CannedFixture = {
    milestoneChoices: [
      { kind: 'milestone', choices: [CHECKOUT], pastLimit: false },
      { kind: 'label', choices: [PAYMENTS], pastLimit: false },
    ],
    reads: {
      [CHECKOUT.query]: { tickets: [...open(7), ...finishedOn('f', '2026-11-03', 6)], incomplete: false },
      [OTHER_REPO]: { failure: 'outOfScope' },
    },
  }
  const store = browserStore()
  let listings = 0
  const counting = () => {
    const canned = cannedConnector(fixture)
    return { ...canned, milestoneChoices: () => ((listings += 1), canned.milestoneChoices()) }
  }
  let instant = `${TODAY}T09:00:00Z`
  const opened = (): WebApp => {
    const storage = openWebStorage(store)
    const connecting: Connecting = signInConnecting({ connections: storage, queries: storage, setup: storage, connector: counting })
    return openWebApp({ storage, connecting, signIn: { signedIn: true }, clock: { now: () => instant, timeZone: 'UTC' } })
  }
  let app = opened()
  const page = async (request: Parameters<WebApp['show']>[0]): Promise<Page> => render((await app.show(request)).html)
  const setup: WebSetup = {
    fixture,
    listings: () => listings,
    app: () => app,
    reload: () => void (app = opened()),
    readAt: (later) => void (instant = later),
    show: (path) => page({ method: 'GET', path }),
    post: (path, fields = {}) => page({ method: 'POST', path, form: new URLSearchParams(fields) }),
  }
  await setup.post('/inputs/milestone', { name: 'Checkout v2', startDate: '2026-09-01', ticketsRemaining: '30' })
  return setup
}

const setupBox = (page: Page): string => text(page.querySelector('#setup-summary') ?? page.body)
const step = (page: Page, id: string): string => text(page.querySelector(`#${id}`)?.closest('section') ?? page.body)

describe('the web build’s Connect step, signed in', () => {
  test('names the repo alone: no token field, no tracker to choose, and Skip', async () => {
    const page = await (await signedIn()).show('/inputs')

    const connect = page.querySelector('form.connect')
    expect(connect?.querySelector('input[name="repo"]')).not.toBeNull()
    expect(connect?.querySelector('input[name="token"]')).toBeNull()
    expect(connect?.querySelector('input[name="tracker"]')?.getAttribute('value')).toBe('github')
    expect(text(page)).not.toContain('keychain')
    expect(hasRole(page, 'button', { name: 'Skip: type the inputs instead' })).toBe(true)
    expect(setupBox(page)).toContain('Signed in with GitHub.')
  })

  test('signed out, offers Sign in with GitHub in place of the form, and Skip', async () => {
    const storage = openWebStorage(browserStore())
    const connecting: Connecting = signInConnecting({
      connections: storage,
      queries: storage,
      setup: storage,
      connector: () => cannedConnector({ milestoneChoices: [], reads: {} }),
    })
    const app = openWebApp({ storage, connecting, signIn: { signedIn: false } })

    const page = render((await app.show({ method: 'GET', path: '/inputs' })).html)

    expect(byRole(page, 'link', { name: 'Sign in with GitHub' }).getAttribute('href')).toBe('/api/auth/start')
    expect(page.querySelector('input[name="repo"]')).toBeNull()
    expect(hasRole(page, 'button', { name: 'Skip: type the inputs instead' })).toBe(true)
  })
})

describe('the web build’s setup steps, end to end', () => {
  test('connect, pick, edit, Check, Use these: the reads kept in the browser’s storage, and found again on a reload', async () => {
    const web = await signedIn()

    const milestone = await web.post('/inputs/connect', { tracker: 'github', repo: 'shop-team/shop' })
    expect(step(milestone, 'milestone-tickets')).toContain('Checkout v2')
    await web.post('/inputs/milestone-query/add', { ...CHECKOUT })
    const refused = await web.post('/inputs/milestone-query/edit', { query: OTHER_REPO })
    expect(text(refused)).toContain('This query reaches outside shop-team/shop, the connected repo.')
    await web.post('/inputs/milestone-query/edit', { query: CHECKOUT.query })
    await web.post('/inputs/setup/source', { value: 'ticketsRemaining', source: 'tracker' })
    await web.post('/inputs/setup/use-these')
    web.reload()

    const inputs = await web.show('/inputs')
    expect(setupBox(inputs)).toContain('Checkout v2')
    expect(setupBox(inputs)).toContain('GitHub · shop-team/shop read 12 Nov 09:00')
    expect(setupBox(inputs)).toContain('Checkout v2 (milestone) 7 open · 6 finished')
  })

  test('Cancel throws away a first setup, its connection too', async () => {
    const web = await signedIn()
    await web.post('/inputs/connect', { tracker: 'github', repo: 'shop-team/shop' })
    await web.post('/inputs/milestone-query/add', { ...CHECKOUT })

    await web.post('/inputs/setup/cancel')

    expect(text(await web.show('/inputs'))).not.toContain('shop-team/shop')
  })

  test('Read again reads the tracker again; a read cut short is marked incomplete', async () => {
    const web = await signedIn()
    await web.post('/inputs/connect', { tracker: 'github', repo: 'shop-team/shop' })
    await web.post('/inputs/milestone-query/add', { ...CHECKOUT })
    await web.post('/inputs/setup/use-these')
    web.fixture.reads[CHECKOUT.query] = { tickets: open(3), incomplete: true }
    web.readAt(`${TODAY}T14:30:00Z`)

    const read = await web.post('/inputs/setup/read-again')

    expect(setupBox(read)).toMatch(/incomplete|narrow/i)
    expect(setupBox(read)).toContain('12 Nov 14:30')
  })

  test('a Read again that fails keeps the saved reads, and GitHub refusing the sign-in says to sign in again, offering it', async () => {
    const web = await signedIn()
    await web.post('/inputs/connect', { tracker: 'github', repo: 'shop-team/shop' })
    await web.post('/inputs/milestone-query/add', { ...CHECKOUT })
    await web.post('/inputs/setup/use-these')
    web.fixture.reads[CHECKOUT.query] = { failure: 'unauthorised' }
    web.readAt(`${TODAY}T14:30:00Z`)

    const read = await web.post('/inputs/setup/read-again')

    expect(setupBox(read)).toContain(SIGN_IN_AGAIN)
    expect(byRole(read, 'link', { name: 'Sign in with GitHub' }).getAttribute('href')).toBe('/api/auth/start')
    expect(setupBox(read)).toContain('12 Nov 09:00')
  })

  test('one Enter in the Comparable work query lists the choices once, in its submit, not again in the editing view it opens (#571)', async () => {
    const web = await signedIn()
    await web.post('/inputs/connect', { tracker: 'github', repo: 'shop-team/shop' })
    await web.post('/inputs/milestone-query/add', { ...CHECKOUT })
    const before = web.listings()

    const editing = await web.post('/inputs/comparable-work/edit', { query: PAYMENTS.query })

    expect(web.listings() - before).toBe(1)
    expect((editing.querySelector('#comparable-work-query') as HTMLInputElement | null)?.value).toBe(PAYMENTS.query)
  })
})

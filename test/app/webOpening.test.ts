import { describe, expect, test } from 'vitest'
import { Event, HTMLDetailsElement, HTMLElement, HTMLInputElement } from 'happy-dom'
import { cannedConnector } from '../../src/connectors/canned.js'
import { signInConnecting, type Connecting } from '../../src/forecast/index.js'
import { openWebApp } from '../../src/app/webApp.js'
import { openWebStorage } from '../../src/storage/webStorage.js'
import { CHECKOUT, finishedOn, open, TODAY } from '../trackerScenario.js'
import { SETUP_STEP_PATHS } from '../../src/app/setupSection.js'
import { text } from './dom.js'
import { SAVE_IN_PLACE } from './forms.js'
import { webPages, type SessionAnswer, type WebPage } from './webPage.js'

// The web build's page opening before its backend answers (spec #399, story 23): the Milestone forecast screen opens
// at once from the saved reads in the browser's storage, asking nothing of the backend but whether the EM is signed
// in, and keeps them when the backend can't say; the Inputs screen's Connect step follows the answer when it comes.

const pages = webPages()

/** The forecast's context once the milestone's tickets remaining follow the tracker's read: its 7 open, not the 30 typed. */
const FROM_THE_READS = 'Checkout v2 · 7 tickets remaining'

/**
 * What the browser's storage holds once the EM connected, picked the milestone and followed its tickets remaining; or,
 * `stillOpen`, before pressing Use these, setup's steps still open.
 */
async function connectedAndRead(stillOpen = false): Promise<Map<string, string>> {
  const items = new Map<string, string>()
  const storage = openWebStorage({ getItem: (key) => items.get(key) ?? null, setItem: (key, value) => void items.set(key, value) })
  const fixture = {
    milestoneChoices: [{ kind: 'milestone' as const, choices: [CHECKOUT], pastLimit: false }],
    reads: { [CHECKOUT.query]: { tickets: [...open(7), ...finishedOn('f', '2026-11-03', 6)], incomplete: false } },
  }
  const connecting: Connecting = signInConnecting({ connections: storage, queries: storage, setup: storage, connector: () => cannedConnector(fixture) })
  const app = openWebApp({ storage, connecting, signIn: { signedIn: true }, clock: { now: () => `${TODAY}T09:00:00Z`, timeZone: 'UTC' } })
  const post = (path: string, fields: Record<string, string> = {}) => app.show({ method: 'POST', path, form: new URLSearchParams(fields) })
  await post('/inputs/milestone', { name: 'Checkout v2', startDate: '2026-09-01', ticketsRemaining: '30' })
  await post('/inputs/pace', { low: '5', high: '10' })
  await post('/inputs/connect', { tracker: 'github', repo: 'shop-team/shop' })
  await post('/inputs/milestone-query/add', { ...CHECKOUT })
  await post('/inputs/setup/source', { value: 'ticketsRemaining', source: 'tracker' })
  if (!stillOpen) await post('/inputs/setup/use-these')
  return items
}

/** What the browser's storage holds once the EM, with nothing connected, typed counts and chose them as the pace. */
async function countsTyped(): Promise<Map<string, string>> {
  const items = new Map<string, string>()
  const storage = openWebStorage({ getItem: (key) => items.get(key) ?? null, setItem: (key, value) => void items.set(key, value) })
  const app = openWebApp({ storage, clock: { now: () => `${TODAY}T09:00:00Z`, timeZone: 'UTC' } })
  const post = (path: string, fields: Record<string, string>) => app.show({ method: 'POST', path, form: new URLSearchParams(fields) })
  await post('/inputs/milestone', { name: 'Checkout v2', startDate: '2026-09-01', ticketsRemaining: '30' })
  await post('/inputs/pace-counts', { counts: '6, 4, 9' })
  await post('/inputs/pace-mode', { paceMode: 'counts' })
  return items
}

const said = (page: WebPage): string => text(page.window.document)

/** The page opened on the reads kept, its backend answering the session as `session` says. */
async function openedOnTheReads(session: SessionAnswer, hash = '', stillOpen = false): Promise<WebPage> {
  return pages.open({ hash, stored: await connectedAndRead(stillOpen), backend: { signedIn: true, session } })
}

describe('opening before the backend answers', () => {
  test.each<[string, SessionAnswer]>([
    ['held', { heldUntil: new Promise(() => {}) }],
    ['at capacity', 'atCapacity'],
    ['offline', 'offline'],
  ])('with the session %s, the Milestone forecast opens from the saved reads, reading nothing from GitHub', async (_, session) => {
    const page = await openedOnTheReads(session)
    await page.until('the forecast from the reads', () => said(page).includes(FROM_THE_READS))

    expect(page.askedBackend.filter((asked) => !asked.endsWith('/api/auth/session'))).toEqual([])
  })
})

describe('the Connect step, opened before the backend answers', () => {
  const UNANSWERED = 'The Forecaster’s server hasn’t said whether you’re signed in with GitHub'
  const CONNECT = `#${SETUP_STEP_PATHS.connect}`

  test('says the backend hasn’t answered, then shows the EM signed in once it does', async () => {
    let answer = (): void => {}
    const page = await openedOnTheReads({ heldUntil: new Promise((resolve) => (answer = resolve)) }, CONNECT, true)
    expect(said(page)).toContain(UNANSWERED)

    answer()
    await page.until('the EM signed in', () => said(page).includes('Signed in with GitHub.'))
    expect(said(page)).not.toContain(UNANSWERED)
  })

  test('once the backend answers, keeps what the EM did meanwhile: the text typed, unsaved, what is open, focus and scroll', async () => {
    let answer = (): void => {}
    const page = await openedOnTheReads({ heldUntil: new Promise((resolve) => (answer = resolve)) }, CONNECT, true)
    const name = (): HTMLInputElement => page.find('form[action^="/inputs/milestone"] [name="name"]', HTMLInputElement)
    const change = (): HTMLDetailsElement => page.find('details.change', HTMLDetailsElement)
    name().value = 'Checkout v3'
    change().open = true
    page.find('details.change summary', HTMLElement).focus()
    page.window.scrollTo(0, 400)

    answer()
    await page.until('the EM signed in', () => said(page).includes('Signed in with GitHub.'))

    expect(name().value).toBe('Checkout v3')
    expect(change().open).toBe(true)
    expect(page.window.document.activeElement).toBe(page.find('details.change summary', HTMLElement))
    expect(page.window.scrollY).toBe(400)
  })

  test('opened with no connection kept, keeps what the EM did meanwhile once the backend answers: the text typed, unsaved, focus and scroll', async () => {
    let answer = (): void => {}
    const page = await pages.open({ hash: '#/inputs', backend: { signedIn: true, session: { heldUntil: new Promise((resolve) => (answer = resolve)) } } })
    const name = (): HTMLInputElement => page.find('form[action^="/inputs/milestone"] [name="name"]', HTMLInputElement)
    name().value = 'Checkout v3'
    name().focus()
    page.window.scrollTo(0, 400)

    answer()
    await page.until('the EM signed in', () => said(page).includes('Signed in with GitHub.'))

    expect(name().value).toBe('Checkout v3')
    expect(page.window.document.activeElement).toBe(name())
    expect(page.window.scrollY).toBe(400)
  })

  test('opened with no connection kept, saves the text it kept once the EM leaves the field', async () => {
    let answer = (): void => {}
    const page = await pages.open({ hash: '#/inputs', backend: { signedIn: true, session: { heldUntil: new Promise((resolve) => (answer = resolve)) } } })
    const name = (): HTMLInputElement => page.find('form[action^="/inputs/milestone"] [name="name"]', HTMLInputElement)
    name().focus()
    name().value = 'Checkout v3'
    answer()
    await page.until('the EM signed in', () => said(page).includes('Signed in with GitHub.'))
    const saves: string[] = []
    const fetched = page.window.fetch
    page.window.fetch = (request, init) => (init?.method === 'POST' && saves.push(`${String(request)} ${String(init.body)}`), fetched(request, init))

    // a browser fires no change here: the text was there when the field took focus
    name().blur()

    await page.until('the name saved', () => saves.some((save) => save.startsWith('/inputs/milestone name=Checkout+v3&')))
  })

  test('on the Connect step opened after the first screen, shows the EM signed in once the backend answers', async () => {
    let answer = (): void => {}
    const page = await openedOnTheReads({ heldUntil: new Promise((resolve) => (answer = resolve)) }, '#/inputs', true)
    page.find('a[href^="/inputs?step=connect"]', HTMLElement).click()
    await page.until('the Inputs screen, its backend unanswered', () => said(page).includes(UNANSWERED))

    answer()
    await page.until('the EM signed in', () => !said(page).includes(UNANSWERED))
  })

  test('with the backend at capacity, says it hasn’t answered, the summary keeping the saved reads', async () => {
    expect(said(await openedOnTheReads('atCapacity', CONNECT, true))).toContain(UNANSWERED)
    expect(said(await openedOnTheReads('atCapacity', '#/inputs'))).toContain('Checkout v2 (milestone) 7 open · 6 finished')
  })
})

describe('a save on its way as the backend answers', () => {
  test('an Add count answered after the answer adds the one count, not two', async () => {
    let answer = (): void => {}
    const page = await openedOnTheReads({ heldUntil: new Promise((resolve) => (answer = resolve)) }, '#/inputs', true)
    // the old app answers the save, the backend's answer coming in while it does
    const saved = page.window.fetch('/inputs/pace-counts/add', {
      method: 'POST',
      body: 'count=7',
      headers: { 'content-type': 'application/x-www-form-urlencoded', [SAVE_IN_PLACE.header]: SAVE_IN_PLACE.value },
    })
    answer()
    await saved
    // the typed counts chosen, so they are drawn (#709)
    await page.window.fetch('/inputs/pace-mode', {
      method: 'POST',
      body: 'paceMode=counts',
      headers: { 'content-type': 'application/x-www-form-urlencoded', [SAVE_IN_PLACE.header]: SAVE_IN_PLACE.value },
    })

    const screen = new page.window.DOMParser().parseFromString(await (await page.window.fetch('/inputs')).text(), 'text/html')
    expect(screen.querySelector<HTMLInputElement>('form[action^="/inputs/pace-counts#"] [name="counts"]')?.value).toBe('7')
  })

  test('a count added as the backend answers is added once, though the EM then leaves its field, the count still in it', async () => {
    let answer = (): void => {}
    const page = await pages.open({
      hash: '#/inputs',
      stored: await countsTyped(),
      backend: { signedIn: true, session: { heldUntil: new Promise((resolve) => (answer = resolve)) } },
    })
    const adds: string[] = []
    const fetched = page.window.fetch
    page.window.fetch = (request, init) => (String(request) === '/inputs/pace-counts/add' && adds.push(String(init?.body)), fetched(request, init))
    const count = (): HTMLInputElement => page.find('form[action^="/inputs/pace-counts/add"] [name="count"]', HTMLInputElement)
    count().focus()
    count().value = '7'

    // the save the screen's script posts on Enter, the screen shown again before its reply is swapped in
    const saved = page.window.fetch('/inputs/pace-counts/add', {
      method: 'POST',
      body: 'count=7',
      headers: { 'content-type': 'application/x-www-form-urlencoded', [SAVE_IN_PLACE.header]: SAVE_IN_PLACE.value },
    })
    answer()
    await page.until('the EM signed in', () => said(page).includes('Signed in with GitHub.'))
    // as Chromium does on leaving a field whose text isn't what it held when it took focus
    count().dispatchEvent(new Event('change', { bubbles: true }))
    count().blur()
    await saved
    await savedAfter(page)

    expect(adds).toEqual(['count=7'])
  })

  test('a count typed again once the same count’s save is answered is added too, as the backend answers', async () => {
    let answer = (): void => {}
    const page = await pages.open({
      hash: '#/inputs',
      stored: await countsTyped(),
      backend: { signedIn: true, session: { heldUntil: new Promise((resolve) => (answer = resolve)) } },
    })
    const adds: string[] = []
    const fetched = page.window.fetch
    page.window.fetch = (request, init) => (String(request) === '/inputs/pace-counts/add' && adds.push(String(init?.body)), fetched(request, init))
    const count = (): HTMLInputElement => page.find('form[action^="/inputs/pace-counts/add"] [name="count"]', HTMLInputElement)
    count().focus()

    await page.window.fetch('/inputs/pace-counts/add', {
      method: 'POST',
      body: 'count=7',
      headers: { 'content-type': 'application/x-www-form-urlencoded', [SAVE_IN_PLACE.header]: SAVE_IN_PLACE.value },
    })
    count().value = '7'
    answer()
    await page.until('the EM signed in', () => said(page).includes('Signed in with GitHub.'))
    count().blur()
    await savedAfter(page)

    expect(adds).toEqual(['count=7', 'count=7'])
  })
})

/** Saves another field and waits for its "Saved": by then, any save of the fields left before it has been posted. */
async function savedAfter(page: WebPage): Promise<void> {
  const tickets = page.find('form[action^="/inputs/milestone"] [name="ticketsRemaining"]', HTMLInputElement)
  tickets.value = '25'
  tickets.dispatchEvent(new Event('change', { bubbles: true }))
  await page.until('the tickets remaining saved', () => page.window.document.querySelector('#milestone .saved') !== null)
}

describe('Check, on the web build’s page', () => {
  // Check's script posts a source as it is chosen; the page answers it in place, as it does a form submitted, and never
  // leaves for the path the form posts to, which the Worker that hosts the page doesn't serve (#567)
  test('a source chosen is answered by the page in place, showing Check again with it chosen, and kept', async () => {
    const page = await openedOnTheReads('offline', `#${SETUP_STEP_PATHS.check}`, true)
    const typed = (): HTMLInputElement => page.find('#check form.source input[name=source][value=typed]', HTMLInputElement)
    const chosen = typed()

    chosen.checked = true
    chosen.dispatchEvent(new Event('change', { bubbles: true }))
    await page.until('Check again, typed chosen', () => typed() !== chosen && typed().checked)

    expect(page.window.location.pathname).not.toBe('/inputs/setup/source')
    expect(page.window.location.hash).toBe(`#${SETUP_STEP_PATHS.check}`)
    expect([...page.stored().values()].join()).toContain('"ticketsRemaining":"typed"')
  })
})

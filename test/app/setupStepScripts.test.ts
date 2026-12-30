import { describe, expect, test } from 'vitest'
import { HTMLElement, HTMLFormElement, HTMLInputElement, type Element } from 'happy-dom'
import type { CannedFixture } from '../../src/connectors/canned.js'
import type { Choice } from '../../src/connectors/connector.js'
import { CHECKOUT, finishedOn, label, open } from '../trackerScenario.js'
import { connectAndPick, GITHUB_SHOP } from './appInProcess.js'
import { CANT_BE_REACHED, posted, type BrowserPage } from './browserPage.js'
import { changed, typed } from './fieldEvents.js'
import { pagesOnTracker, type OpenedPage } from './pagesOnTracker.js'

// The setup steps' own scripts, run in happy-dom against the app's routes in-process on the canned connector (#275,
// #237): the Milestone step's find box (`queryStepScript`, #191, #198), and Check's sources (`CHECK_SCRIPT`, #220).
// What each answers is tested over HTTP (milestoneStep.test.ts, check.test.ts); these test what the scripts do in the
// browser.

const STEP = '#milestone-tickets'

const payments: Choice = { kind: 'milestone', name: 'Payments v2', query: 'milestone:"Payments v2"' }
const epic = (n: number, name = `Epic ${n}`): Choice => ({ kind: 'epic', name, query: `parent-issue:shop-team/shop#${n}` })
const listedEpics = Array.from({ length: 100 }, (_, at) => epic(at + 1))

// the milestones and labels listed whole, so filtered as typed; the epics past the 100 listed, so searched in the tracker
const FIXTURE: CannedFixture = {
  milestoneChoices: [
    { kind: 'epic', choices: listedEpics, pastLimit: true },
    { kind: 'milestone', choices: [payments, CHECKOUT], pastLimit: false },
    { kind: 'label', choices: [label('payments'), label('bug')], pastLimit: false },
  ],
  searchable: { epic: [...listedEpics, epic(140, 'Card payments'), epic(141, 'Payouts')] },
  reads: { [CHECKOUT.query]: { tickets: [...open(7), ...finishedOn('f', '2026-11-03', 6)], incomplete: false } },
}

const pages = pagesOnTracker()

/** Sets the step's find box to `text`, firing its input, as the browser does on each key. */
const setFind = (shown: BrowserPage, text: string): void => typed(shown.find(`${STEP} input[name=find]`, HTMLInputElement), text)

/** Whether `element` is displayed, by the page's styles: an element the script hides, they must not show. */
const displayed = (shown: BrowserPage, element: Element): boolean => shown.window.getComputedStyle(element).display !== 'none'

/** The names of the choices the step's `kind` list shows now; none while the list isn't shown. */
function shownIn(shown: BrowserPage, kind: Choice['kind']): string[] {
  const list = shown.find(`${STEP} .kind-list[data-kind="${kind}"]`, HTMLElement)
  if (!displayed(shown, list)) return []
  return [...list.querySelectorAll('form[data-name]')]
    .filter((choice) => displayed(shown, choice))
    .map((choice) => choice.querySelector(`input[name=name]`)?.getAttribute('value') ?? '')
}

/** Whether the step says nothing matches. */
const noneFound = (shown: BrowserPage): boolean => displayed(shown, shown.find(`${STEP} .none-found`, HTMLElement))

describe('the Milestone step’s find box', () => {
  const openStep = async (): Promise<BrowserPage> =>
    (await pages.open(FIXTURE, '/inputs', (app) => app.post('/inputs/connect', GITHUB_SHOP).then(() => {}))).page

  test('narrows the lists as the EM types, to the choices whose names hold what is typed, ignoring case', async () => {
    const page = await openStep()
    expect(shownIn(page, 'milestone')).toEqual(['Payments v2', 'Checkout v2'])

    setFind(page, 'MENT')
    expect(shownIn(page, 'milestone')).toEqual(['Payments v2'])
    expect(shownIn(page, 'label')).toEqual(['payments'])

    setFind(page, 'bu')
    expect(shownIn(page, 'milestone')).toEqual([])
    expect(shownIn(page, 'label')).toEqual(['bug'])
    expect(noneFound(page)).toBe(false)

    setFind(page, 'zz')
    expect(shownIn(page, 'label')).toEqual([])
    expect(noneFound(page)).toBe(false)
    await page.settled()
    expect(shownIn(page, 'epic')).toEqual([])
    expect(noneFound(page)).toBe(true)

    setFind(page, '')
    expect(shownIn(page, 'milestone')).toEqual(['Payments v2', 'Checkout v2'])
    expect(noneFound(page)).toBe(false)
  })

  test('asks the tracker for a kind it searches, once the typing pauses, and lists what it finds as found', async () => {
    const page = await openStep()

    // "pay card" starts words of Card payments, as the tracker searches, though the name doesn't hold it
    setFind(page, 'pay')
    setFind(page, 'pay card')
    expect(page.requests).toEqual([])
    await page.settled()

    expect(page.requests.map(({ url }) => `${url.pathname}${url.search}`)).toEqual(['/inputs/milestone-choices?kind=epic&find=pay%20card'])
    expect(shownIn(page, 'epic')).toEqual(['Card payments'])
    expect(shownIn(page, 'milestone')).toEqual([])
  })

  test('an answer to a search older than the latest is dropped', async () => {
    const page = await openStep()
    const first = page.holdAnswer('/inputs/milestone-choices')

    setFind(page, 'card')
    await first.held
    setFind(page, 'payouts')
    await page.until('the newer search’s answer', () => shownIn(page, 'epic').includes('Payouts'))
    first.release()
    await page.settled()

    expect(shownIn(page, 'epic')).toEqual(['Payouts'])
  })

  test('with the Forecaster not answering, a search leaves the kind’s list as it was', async () => {
    const page = await openStep()
    expect(shownIn(page, 'epic')).toHaveLength(100)
    pages.stopApp()

    setFind(page, 'card')
    await page.settled()

    expect(page.requests).toHaveLength(1)
    expect(shownIn(page, 'epic')).toHaveLength(100)
  })

  describe('while the tracker is searched, the reading state (#575)', () => {
    /** The find box's form, the reading state's place, and what its status line, in the place kept just under the box (#648), says. */
    const findForm = (shown: BrowserPage): HTMLElement => shown.find(`${STEP} form.find`, HTMLElement)
    const underTheBox = (shown: BrowserPage): string | undefined =>
      shown.document.querySelector(`${STEP} form.find input[name=find] ~ * .reading-state[role=status]`)?.textContent ?? undefined

    test('shows under the box once the search has run 300 ms, and clears with its answer', async () => {
      const page = await openStep()
      const search = page.holdAnswer('/inputs/milestone-choices')

      setFind(page, 'card')
      await search.held
      expect(findForm(page).getAttribute('aria-busy')).toBe('true')
      expect(underTheBox(page)).toBe('')
      await new Promise((resolve) => setTimeout(resolve, 320))
      expect(underTheBox(page)).toBe('Reading from GitHub…')
      search.release()
      await page.settled()

      expect(findForm(page).hasAttribute('aria-busy')).toBe(false)
      expect(underTheBox(page)).toBeUndefined()
      expect(shownIn(page, 'epic')).toEqual(['Card payments'])
    })

    test('a search answered under 300 ms shows nothing', async () => {
      const page = await openStep()
      const said: string[] = []
      new page.window.MutationObserver(() => {
        const text = underTheBox(page)
        if (text) said.push(text)
      }).observe(page.document, { childList: true, subtree: true, characterData: true })

      setFind(page, 'card')
      await page.settled()

      expect(page.requests).toHaveLength(1)
      expect(said).toEqual([])
      expect(findForm(page).hasAttribute('aria-busy')).toBe(false)
    })
  })
})

describe('the local build’s full submits, the reading state (#576)', () => {
  // happy-dom puts a new page in place as a navigation starts; a browser keeps the page until the answer arrives,
  // which `holdNavigations` stands in for
  const openEditing = async (): Promise<BrowserPage> => {
    const { page } = await pages.open(FIXTURE, '/inputs?edit=query', (app) => app.post('/inputs/connect', GITHUB_SHOP).then(() => {}))
    page.holdNavigations()
    return page
  }

  /** Submits the step's query, as typed, as Enter does. */
  function submitQuery(shown: BrowserPage, query: string): void {
    const form = shown.find(`${STEP} form.query`, HTMLFormElement)
    shown.find(`${STEP} form.query input[name=query]`, HTMLInputElement).value = query
    form.requestSubmit()
  }

  /** Whether the step is busy, and what its status line says. */
  const reading = (shown: BrowserPage): { busy: boolean; says: string | undefined } => {
    const step = shown.find(STEP, HTMLElement)
    return { busy: step.getAttribute('aria-busy') === 'true', says: step.querySelector('.reading-state[role=status]')?.textContent ?? undefined }
  }

  const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

  test('a query submitted shows it on the step, naming the query, after 300 ms, before the page goes', async () => {
    const page = await openEditing()

    submitQuery(page, 'label:checkout')
    expect(reading(page)).toEqual({ busy: true, says: '' })
    await wait(320)

    expect(reading(page)).toEqual({ busy: true, says: 'Reading label:checkout from GitHub…' })
    expect(posted(page)).toEqual(['/inputs/milestone-query/edit'])
    expect(page.requests[0]?.form?.get('query')).toBe('label:checkout')
  })

  test('a second submit of the query while the first is in flight sends nothing', async () => {
    const page = await openEditing()

    submitQuery(page, 'label:checkout')
    await wait(0)
    submitQuery(page, 'label:checkout')
    await wait(0)

    expect(posted(page)).toEqual(['/inputs/milestone-query/edit'])
  })

  test('Back, a link of the app’s, followed shows it on the step, saying the tracker read', async () => {
    const page = await openEditing()

    page.find(`${STEP} a.button:not(.primary)`, HTMLElement).click()
    await wait(320)

    expect(reading(page)).toEqual({ busy: true, says: 'Reading from GitHub…' })
    expect(page.requests.map(({ method }) => method)).toEqual(['GET'])
  })

  test('Esc, stopping the page loading, leaves the step no longer reading, to submit again', async () => {
    const page = await openEditing()
    submitQuery(page, 'label:checkout')
    await wait(320)

    page.document.dispatchEvent(new page.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(reading(page)).toEqual({ busy: false, says: undefined })
    submitQuery(page, 'label:checkout')
    await wait(0)

    expect(posted(page)).toEqual(['/inputs/milestone-query/edit', '/inputs/milestone-query/edit'])
  })

  test('the page shown again from the back-forward cache isn’t left reading', async () => {
    const page = await openEditing()
    submitQuery(page, 'label:checkout')
    await wait(320)

    const restored = new page.window.Event('pageshow')
    Object.defineProperty(restored, 'persisted', { value: true })
    page.window.dispatchEvent(restored)

    expect(reading(page)).toEqual({ busy: false, says: undefined })
  })
})

describe('the Check step’s sources', () => {
  /** Check open on the Inputs screen, its milestone and pace entered, connected to GitHub, Checkout v2 picked. */
  const openCheck = (): Promise<OpenedPage> =>
    pages.open(FIXTURE, '/inputs?step=check', async (app) => {
      await app.post('/inputs/milestone', { name: 'Checkout v2', startDate: '2026-09-01', ticketsRemaining: '30' })
      await app.post('/inputs/pace', { low: '4', high: '8' })
      await connectAndPick(app)
    })

  /** The radio on `page` choosing `source` for tickets remaining. */
  const sourceRadio = (page: BrowserPage, source: string): HTMLInputElement =>
    page.find(`#check form.source input[name=source][value=${source}]`, HTMLInputElement)

  /** Chooses `radio`, a source for tickets remaining, as the EM picks it. */
  function choose(radio: HTMLInputElement): HTMLInputElement {
    radio.checked = true
    changed(radio)
    return radio
  }

  // happy-dom posts a submitted form as multipart, where a browser sends it urlencoded; the page reads either for the
  // routes, as the form's fields are the same
  test('a source chosen posts its form at once, with no Choose to press, and Check opens again showing it chosen', async () => {
    const { app, page } = await openCheck()
    expect(page.find('#check', HTMLElement).classList.contains('chooses-as-changed')).toBe(true)

    const tracker = choose(sourceRadio(page, 'tracker'))
    await page.settled()

    expect(posted(page)).toEqual(['/inputs/setup/source'])
    expect(page.requests[0]?.form?.toString()).toBe('value=ticketsRemaining&source=tracker')
    expect(app.storage.setupDraft('team')?.sources).toEqual({ ticketsRemaining: 'tracker' })
    expect(`${page.window.location.pathname}${page.window.location.search}`).toBe('/inputs?step=check')
    const shown = page.find('#check form.source input[name=source][value=tracker]', HTMLInputElement)
    expect(shown).not.toBe(tracker)
    expect(shown.checked).toBe(true)
  })

  // the script submits the form, as a browser does, so what the page shows of a refused or failed answer is the
  // browser's own: the page the routes answer with, or the browser's saying it couldn't reach the Forecaster
  test('a source the routes refuse, as from a form changed by hand, opens the routes’ not found in place of Check, saving nothing', async () => {
    const { app, page } = await openCheck()
    const changedByHand = sourceRadio(page, 'tracker')
    changedByHand.value = 'range'

    choose(changedByHand)
    await page.settled()

    expect(posted(page)).toEqual(['/inputs/setup/source'])
    expect(page.requests[0]?.form?.get('source')).toBe('range')
    expect(page.requests[0]?.reply).toEqual({ kind: 'notFound' })
    expect(page.window.location.pathname).toBe('/inputs/setup/source')
    expect(page.document.querySelector('#check')).toBeNull()
    expect(app.storage.setupDraft('team')?.sources).toBeUndefined()
  })

  test('with the Forecaster not answering, a source chosen opens the browser’s own page saying so, saving nothing', async () => {
    const { app, page } = await openCheck()
    pages.stopApp()

    choose(sourceRadio(page, 'tracker'))
    await page.settled()

    expect(posted(page)).toEqual(['/inputs/setup/source'])
    expect(page.requests[0]?.reply).toBeUndefined()
    // the browser's own page, which browserPage.ts stands in for: the app answered nothing
    expect(page.document.title).toBe(CANT_BE_REACHED)
    expect(app.storage.setupDraft('team')?.sources).toBeUndefined()
  })
})

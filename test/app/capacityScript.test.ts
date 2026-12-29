import { describe, expect, test } from 'vitest'
import { HTMLDetailsElement, HTMLElement } from 'happy-dom'
import type { AppInProcess } from './appInProcess.js'
import type { BrowserPage } from './browserPage.js'
import { FIXTURE } from './inputsScriptPage.js'
import { pagesOnTracker } from './pagesOnTracker.js'

// The Milestone forecast screen's script for Capacity (spec #641, #649), run in happy-dom against the app's routes
// in-process (#275, #237): the section opens and folds in place, the address saying which, and each entry's effect,
// which takes a forecast run of its own, is asked for once it opens. How the section reads is the screen's component
// test's (components/milestoneForecastScreen.capacity.test.ts); that nothing moves, the browser check's.

const pages = pagesOnTracker()

/** The Milestone forecast at `path`, forecasting, with one capacity entry unless there are to be `none`. */
const openForecast = ({ path = '/', none = false } = {}): Promise<{ app: AppInProcess; page: BrowserPage }> =>
  pages.open(FIXTURE, path, async (app) => {
    await app.post('/inputs/milestone', { name: 'Launch', startDate: '2026-11-02', ticketsRemaining: '30' })
    await app.post('/inputs/pace', { low: '5', high: '10' })
    if (!none) await app.post('/capacity/add', { percent: '0', from: '2026-11-09', to: '2026-11-13', note: 'Offsite' })
  })

const capacityOn = (page: BrowserPage): HTMLDetailsElement => page.find('#capacity', HTMLDetailsElement)
const entryOn = (page: BrowserPage): HTMLElement => page.find('ul.capacity-entries > li', HTMLElement)
const addressOf = (page: BrowserPage): string => page.window.location.pathname + page.window.location.search

describe('Capacity on the Milestone forecast, with its script', () => {
  test('opened, it is open at once, asks for the open section once, and the entry’s effect fills in its place', async () => {
    const { page } = await openForecast()
    const held = page.holdAnswer('/')

    capacityOn(page).open = true
    await held.held

    expect(capacityOn(page).open).toBe(true)
    expect(entryOn(page).textContent).toContain('Working out its effect…')
    held.release()
    await page.settled()

    expect(page.requests.map(({ method, url }) => `${method} ${url.pathname}${url.search}`)).toEqual(['GET /?capacity=open'])
    expect(entryOn(page).textContent).toContain('85% date')
    expect(entryOn(page).textContent).not.toContain('Working out')
    expect(entryOn(page).textContent).toContain('Offsite')
  })

  test('folded and opened again while the effects are on their way, or once they are in, it asks nothing more', async () => {
    const { page } = await openForecast()
    const held = page.holdAnswer('/')
    capacityOn(page).open = true
    await held.held

    capacityOn(page).open = false
    capacityOn(page).open = true
    held.release()
    await page.settled()
    capacityOn(page).open = false
    capacityOn(page).open = true
    await page.settled()

    expect(page.requests).toHaveLength(1)
    expect(entryOn(page).textContent).toContain('85% date')
  })

  test('the address says whether it is open, a history entry each time, and Back folds or opens it in place', async () => {
    const { page } = await openForecast()

    capacityOn(page).open = true
    await page.settled()
    expect(addressOf(page)).toBe('/?capacity=open')
    capacityOn(page).open = false
    expect(addressOf(page)).toBe('/')

    page.window.history.back()
    await page.until('the section open again', () => capacityOn(page).open)
    expect(addressOf(page)).toBe('/?capacity=open')
    page.window.history.back()
    await page.until('the section folded again', () => !capacityOn(page).open)
    await page.settled()

    expect(addressOf(page)).toBe('/')
    expect(page.requests).toHaveLength(1)
  })

  test('on a page opened at an entry pushed before it, as on reloading the open section, Back folds it in place', async () => {
    const { page } = await openForecast({ path: '/?capacity=open' })
    // the entry before it is the same document's, as a browser keeps it when a page pushed to is reloaded
    page.window.history.replaceState(null, '', '/')
    page.window.history.pushState(null, '', '/?capacity=open#capacity')

    page.window.history.back()
    await page.until('the section folded', () => !capacityOn(page).open)

    expect(addressOf(page)).toBe('/')
  })

  test('opened where the effects can’t be worked out, it stays open, each place saying so, and the entry usable', async () => {
    const { page } = await openForecast()
    pages.stopApp()

    capacityOn(page).open = true
    await page.settled()

    expect(capacityOn(page).open).toBe(true)
    expect(entryOn(page).textContent).toContain('Its effect couldn’t be worked out.')
    expect(entryOn(page).querySelector('button')?.textContent).toBe('Save')
  })

  test('opened at its own address, its effects already shown, folding and opening it asks nothing', async () => {
    const shown = await openForecast({ path: '/?capacity=open' })
    capacityOn(shown.page).open = false
    capacityOn(shown.page).open = true
    await shown.page.settled()
    expect(shown.page.requests).toHaveLength(0)
  })

  test('with no entries, opening it asks nothing, and the address still says so', async () => {
    const { page } = await openForecast({ none: true })

    capacityOn(page).open = true
    await page.settled()

    expect(page.requests).toHaveLength(0)
    expect(addressOf(page)).toBe('/?capacity=open')
  })
})

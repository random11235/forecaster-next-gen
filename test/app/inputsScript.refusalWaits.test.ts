import { describe, expect, test } from 'vitest'
import { type Element, HTMLElement, type HTMLInputElement } from 'happy-dom'
import { TEAM } from '../trackerScenario.js'
import type { BrowserPage } from './browserPage.js'
import { change } from './fieldEvents.js'
import { CADENCE, field, FIXTURE, inputsOpener, MILESTONE, sectionOnPage } from './inputsScriptPage.js'
import { pagesOnTracker } from './pagesOnTracker.js'

// The Inputs screen's script, run in happy-dom as inputsScript.test.ts runs it: a refusal waits until the EM leaves
// its group of fields, the form refused (#647).

const pages = pagesOnTracker()
const openInputs = inputsOpener(pages)

describe('a refusal waits until the EM leaves its group of fields (#647)', () => {
  const RANGE = '/inputs/pace#pace-range'
  const placeOf = (shown: BrowserPage, id: string): Element => shown.find(`section#${id} [role=status]`, HTMLElement)
  /** Everything the section's message place says, as it says it. */
  const heardIn = (shown: BrowserPage, id: string): string[] => {
    const place = placeOf(shown, id)
    const heard: string[] = []
    new shown.window.MutationObserver(() => heard.push(place.textContent ?? '')).observe(place, { childList: true, characterData: true, subtree: true })
    return heard
  }
  /** The ids the field's description is read from. */
  const describedBy = (input: HTMLInputElement): string[] => (input.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean)

  /** Types Low into the range and moves on to High, as Tab does, the reply to Low's save answered meanwhile. */
  async function lowThenHigh(page: BrowserPage): Promise<void> {
    const low = field(page, RANGE, 'low')
    low.focus()
    change(low, '5')
    field(page, RANGE, 'high').focus()
    await page.settled()
  }

  test('filling in Low and then High says no reason between them', async () => {
    const { app, page } = await openInputs()
    const heard = heardIn(page, 'pace')

    await lowThenHigh(page)
    expect(placeOf(page, 'pace').textContent).toBe('')
    const high = field(page, RANGE, 'high')
    change(high, '10')
    await page.settled()

    expect(app.storage.milestoneInputs(TEAM)?.paceRange).toEqual({ low: 5, high: 10 })
    expect(heard.filter(Boolean)).toEqual(['Saved'])
  })

  test('leaving the range with only Low filled in says why, as the description of the range’s fields', async () => {
    const { page } = await openInputs()
    await lowThenHigh(page)

    field(page, CADENCE, 'cadenceDays').focus()
    await page.settled()

    const place = placeOf(page, 'pace')
    expect(place.textContent).toBe('Enter whole numbers of tickets, 0 or more.')
    for (const name of ['low', 'high']) {
      expect(describedBy(field(page, RANGE, name))).toEqual([place.id])
      expect(field(page, RANGE, name).getAttribute('aria-invalid')).toBe('true')
    }
    expect(page.document.activeElement).toBe(field(page, CADENCE, 'cadenceDays'))
  })

  test('leaving the range for a field that saves keeps the reason, and what was typed in the range', async () => {
    const { page } = await openInputs()
    await lowThenHigh(page)

    const cadence = field(page, CADENCE, 'cadenceDays')
    cadence.focus()
    change(cadence, '14')
    await page.settled()

    const place = placeOf(page, 'pace')
    expect(sectionOnPage(page, 'cadence').textContent).toContain('Saved')
    expect(place.textContent).toBe('Enter whole numbers of tickets, 0 or more.')
    expect(field(page, RANGE, 'low').value).toBe('5')
    expect(describedBy(field(page, RANGE, 'low'))).toEqual([place.id])
    expect(sectionOnPage(page, 'pace').textContent).toContain('tickets per sprint')
  })

  test('back in the range, a reason shown stays, and changes if a new refusal gives another', async () => {
    const { page } = await openInputs()
    await lowThenHigh(page)
    field(page, CADENCE, 'cadenceDays').focus()
    await page.settled()

    const high = field(page, RANGE, 'high')
    high.focus()
    change(high, '2')
    await page.settled()

    expect(placeOf(page, 'pace').textContent).toBe('The low end must not be above the high end.')
    expect(describedBy(field(page, RANGE, 'high'))).toEqual([placeOf(page, 'pace').id])
  })

  test('a reason held is said when the reply comes after the EM has left the group', async () => {
    const { page } = await openInputs()
    const saving = page.holdAnswer('/inputs/pace')
    const low = field(page, RANGE, 'low')
    low.focus()
    change(low, '5')
    field(page, RANGE, 'high').focus()
    await saving.held
    field(page, CADENCE, 'cadenceDays').focus()
    saving.release()
    await page.settled()

    expect(placeOf(page, 'pace').textContent).toBe('Enter whole numbers of tickets, 0 or more.')
  })

  test('the reason goes once the range is put right, and with it the fields’ description', async () => {
    const { page } = await openInputs()
    await lowThenHigh(page)
    field(page, CADENCE, 'cadenceDays').focus()
    await page.settled()

    const high = field(page, RANGE, 'high')
    high.focus()
    change(high, '10')
    await page.settled()

    expect(placeOf(page, 'pace').textContent).toBe('Saved')
    expect(describedBy(field(page, RANGE, 'high'))).toEqual([])
    expect(field(page, RANGE, 'high').hasAttribute('aria-invalid')).toBe(false)
  })

  test('a pace not in use, drawn for its refusal, goes with its reason on another save (#709), leaving no reason without its fields', async () => {
    const COUNTS = '/inputs/pace-counts#pace-counts'
    const { app, page: shown } = await pages.open(FIXTURE, '/inputs', async (app) => {
      await app.post('/inputs/milestone', { name: 'Checkout v2', startDate: '2026-10-05', ticketsRemaining: '30' })
      await app.post('/inputs/pace-mode', { paceMode: 'counts' })
    })
    // pace switched back to the range elsewhere, in another tab: this page still shows the typed counts
    await app.post('/inputs/pace-mode', { paceMode: 'range' })
    const counts = field(shown, COUNTS, 'counts')
    counts.focus()
    change(counts, '5, x')
    const cadence = field(shown, CADENCE, 'cadenceDays')
    cadence.focus()
    await shown.settled()
    expect(placeOf(shown, 'pace').textContent).not.toBe('')

    change(cadence, '14')
    await shown.settled()

    expect(shown.document.querySelector(`form[action="${COUNTS}"]`)).toBeNull()
    expect(placeOf(shown, 'pace').textContent).toBe('')
  })

  test('a new milestone’s fields say no reason until the EM leaves them unfinished', async () => {
    const { page } = await pages.open(FIXTURE, '/inputs')
    const heard = heardIn(page, 'milestone')
    const name = field(page, MILESTONE, 'name')
    name.focus()
    change(name, 'Launch')
    field(page, MILESTONE, 'startDate').focus()
    await page.settled()
    expect(heard.filter(Boolean)).toEqual([])

    field(page, CADENCE, 'cadenceDays').focus()
    await page.settled()

    expect(placeOf(page, 'milestone').textContent).toMatch(/tickets remaining/i)
    expect(describedBy(field(page, MILESTONE, 'name'))).toEqual([placeOf(page, 'milestone').id])
  })
})

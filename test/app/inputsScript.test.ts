import { describe, expect, test } from 'vitest'
import { Event, type Element, HTMLButtonElement, HTMLDetailsElement, HTMLElement, HTMLFormElement, HTMLInputElement } from 'happy-dom'
import type { CannedFixture } from '../../src/connectors/canned.js'
import { CHECKOUT, TEAM } from '../trackerScenario.js'
import { connectAndPick, type AppInProcess } from './appInProcess.js'
import { posted, type BrowserPage } from './browserPage.js'
import { render } from './dom.js'
import { inputsSection } from './inputsSection.js'
import { change, changed } from './fieldEvents.js'
import { pagesOnTracker } from './pagesOnTracker.js'

// The Inputs screen's script (#100), run in happy-dom against the app's routes in-process on the canned connector
// (#275, #237): what the EM's browser saves as each input changes, and what the screen shows after. What each save or
// refusal answers is tested over HTTP (screens.inputs.test.ts and the rest); these test what the script does with it.

const MILESTONE = '/inputs/milestone#milestone'
const CADENCE = '/inputs/cadence#cadence'
const ADD_COUNT = '/inputs/pace-counts/add#pace-counts'

const CHECKOUT_V3 = { kind: 'milestone', name: 'Checkout v3', query: 'milestone:"Checkout v3"' } as const

// 3 open, so tickets remaining typed as 30 reads differently
const FIXTURE: CannedFixture = {
  milestoneChoices: [{ kind: 'milestone', choices: [CHECKOUT, CHECKOUT_V3], pastLimit: false }],
  reads: {
    [CHECKOUT.query]: { tickets: [{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }], incomplete: false },
    // the milestone's query, once it follows the milestone renamed Checkout v3
    [CHECKOUT_V3.query]: { tickets: [{ id: 'm1' }], incomplete: false },
  },
}

const pages = pagesOnTracker()

/** The Inputs screen open in happy-dom, its milestone entered with 30 tickets remaining; connected, if asked, to GitHub. */
const openInputs = ({ connected = false } = {}): Promise<{ app: AppInProcess; page: BrowserPage }> =>
  pages.open(FIXTURE, '/inputs', async (app) => {
    await app.post('/inputs/milestone', { name: 'Checkout v2', startDate: '2026-10-05', ticketsRemaining: '30' })
    if (!connected) return
    await connectAndPick(app)
    await app.post('/inputs/setup/use-these', {})
  })

/** The field named `name` in the form posting to `action`, as the page holds it now. */
const field = (shown: BrowserPage, action: string, name: string): HTMLInputElement => shown.find(`form[action="${action}"] [name="${name}"]`, HTMLInputElement)

/** The section with `id`, as the page holds it now. */
const sectionOnPage = (shown: BrowserPage, id: string): HTMLElement => shown.find(`section#${id}`, HTMLElement)

/**
 * Clicks `button`, which submits the form its `form` attribute names. happy-dom submits the form around it instead, so
 * this fires the click the script hears, then submits the named form as a browser would.
 */
function clickSubmitting(shown: BrowserPage, selector: string): void {
  const button = shown.find(selector, HTMLButtonElement)
  button.dispatchEvent(new Event('click', { bubbles: true }))
  shown.find(`form#${button.getAttribute('form')}`, HTMLFormElement).requestSubmit()
}

const NOT_SAVED = 'Not saved: the Forecaster is not answering. Is it still running?'

describe('the Inputs screen’s script', () => {
  test('a changed field is saved, its section says so, and the other sections show what the save changed', async () => {
    const { app, page } = await openInputs()
    expect(sectionOnPage(page, 'pace').textContent).toContain('tickets per week')

    change(field(page, CADENCE, 'cadenceDays'), '14')
    await page.settled()

    expect(app.storage.milestoneInputs(TEAM)?.cadenceDays).toBe(14)
    expect(sectionOnPage(page, 'cadence').textContent).toContain('Saved')
    expect(sectionOnPage(page, 'pace').textContent).toContain('tickets per sprint')
  })

  test('a save posts its form’s fields, asking to be answered in place, and the page stays where it was', async () => {
    const { page } = await openInputs()

    change(field(page, CADENCE, 'cadenceDays'), '14')
    await page.settled()

    expect(page.requests).toHaveLength(1)
    expect(page.requests[0]).toMatchObject({ method: 'POST', saveInPlace: true })
    expect(page.requests[0]?.form?.get('cadenceDays')).toBe('14')
    expect(page.window.location.pathname).toBe('/inputs')
  })

  test('a save swaps in the screen’s header too, which names the milestone', async () => {
    const { page } = await openInputs()
    expect(page.document.querySelector('main > header')?.textContent).toContain('Checkout v2')

    change(field(page, MILESTONE, 'name'), 'Checkout v3')
    await page.settled()

    expect(page.document.querySelector('main > header')?.textContent).toContain('Checkout v3')
  })

  test('a save swaps in setup’s summary too, which shows what the save read', async () => {
    const { page } = await openInputs({ connected: true })
    expect(page.find('#setup-summary', HTMLElement).textContent).toContain('Checkout v2')

    change(field(page, MILESTONE, 'name'), 'Checkout v3')
    await page.settled()

    expect(page.find('#setup-summary', HTMLElement).textContent).toContain('Checkout v3')
  })

  test('a refused value swaps in only its section, saying why and keeping what was typed', async () => {
    const { app, page } = await openInputs()
    const cadence = sectionOnPage(page, 'cadence')
    expect(sectionOnPage(page, 'milestone').querySelector('[role=status]')?.textContent).toBe('')

    change(field(page, MILESTONE, 'ticketsRemaining'), '-1')
    await page.settled()

    expect(app.storage.milestoneInputs(TEAM)?.ticketsRemaining).toBe(30)
    expect(sectionOnPage(page, 'milestone').querySelector('[role=status]')?.textContent).toMatch(/tickets remaining/i)
    expect(sectionOnPage(page, 'milestone').textContent).not.toContain('Saved')
    expect(field(page, MILESTONE, 'ticketsRemaining').value).toBe('-1')
    expect(sectionOnPage(page, 'cadence')).toBe(cadence)
  })

  test('a date field isn’t saved while it has the focus, and is saved on leaving it', async () => {
    const { app, page } = await openInputs()
    const startDate = field(page, MILESTONE, 'startDate')

    startDate.focus()
    change(startDate, '2026-10-12')
    await page.settled()
    expect(page.requests).toEqual([])
    expect(app.storage.milestoneInputs(TEAM)?.startDate).toBe('2026-10-05')

    startDate.blur()
    await page.settled()
    expect(app.storage.milestoneInputs(TEAM)?.startDate).toBe('2026-10-12')
    expect(sectionOnPage(page, 'milestone').textContent).toContain('Saved')
  })

  test('two quick changes are saved in the order they were made, the second once the first is answered', async () => {
    const { app, page } = await openInputs()
    const first = page.holdAnswer('/inputs/milestone')

    change(field(page, MILESTONE, 'ticketsRemaining'), '25')
    change(field(page, CADENCE, 'cadenceDays'), '14')
    await first.held
    expect(posted(page)).toEqual(['/inputs/milestone'])
    first.release()
    await page.settled()

    expect(posted(page)).toEqual(['/inputs/milestone', '/inputs/cadence'])
    expect(app.storage.milestoneInputs(TEAM)).toMatchObject({ ticketsRemaining: 25, cadenceDays: 14 })
    expect(field(page, MILESTONE, 'ticketsRemaining').value).toBe('25')
    expect(field(page, CADENCE, 'cadenceDays').value).toBe('14')
    expect(sectionOnPage(page, 'pace').textContent).toContain('tickets per sprint')
  })

  test('the focus stays on the field that had it, with its selection, once the sections are swapped in', async () => {
    const { page } = await openInputs()
    const name = field(page, MILESTONE, 'name')

    name.focus()
    name.value = 'Checkout v3'
    name.setSelectionRange(2, 5)
    changed(name)
    await page.settled()

    const swapped = field(page, MILESTONE, 'name')
    expect(swapped).not.toBe(name)
    expect(page.document.activeElement).toBe(swapped)
    expect([swapped.selectionStart, swapped.selectionEnd]).toEqual([2, 5])
  })

  test('what is typed into the focused field while its save is answered stays, over what was saved', async () => {
    const { page } = await openInputs()
    const name = field(page, MILESTONE, 'name')
    const saving = page.holdAnswer('/inputs/milestone')

    name.focus()
    change(name, 'Checkout v3')
    await saving.held
    name.value = 'Checkout v3.1'
    saving.release()
    await page.settled()

    const swapped = field(page, MILESTONE, 'name')
    expect(swapped).not.toBe(name)
    expect(swapped.value).toBe('Checkout v3.1')
  })

  test('a count added with Enter is added once, though the EM then leaves its field', async () => {
    const { page } = await pages.open(FIXTURE, '/inputs', async (app) => {
      await app.post('/inputs/milestone', { name: 'Checkout v2', startDate: '2026-10-05', ticketsRemaining: '30' })
      await app.post('/inputs/pace-counts', { counts: '6, 4, 9' })
      await app.post('/inputs/pace-mode', { paceMode: 'counts' })
    })
    const count = field(page, ADD_COUNT, 'count')

    count.focus()
    count.value = '7'
    page.find(`form[action="${ADD_COUNT}"]`, HTMLFormElement).requestSubmit()
    await page.settled()
    // as Chromium does on leaving a field whose text isn't what it held when it took focus
    changed(field(page, ADD_COUNT, 'count'))
    field(page, ADD_COUNT, 'count').blur()
    await page.settled()

    expect(posted(page)).toEqual(['/inputs/pace-counts/add'])
  })

  test('what is typed into a field while its save is answered is saved once, on leaving it', async () => {
    const { app, page } = await openInputs()
    const name = field(page, MILESTONE, 'name')
    const saving = page.holdAnswer('/inputs/milestone')

    name.focus()
    change(name, 'Checkout v3')
    await saving.held
    name.value = 'Checkout v3.1'
    saving.release()
    await page.settled()
    field(page, MILESTONE, 'name').blur()
    await page.settled()

    expect(posted(page)).toEqual(['/inputs/milestone', '/inputs/milestone'])
    expect(app.storage.milestoneInputs(TEAM)?.name).toBe('Checkout v3.1')
  })

  test('the Connect step isn’t saved as it changes, and a save elsewhere leaves what is typed in it', async () => {
    const { page } = await openInputs()

    change(field(page, '/inputs/connect#connect', 'repo'), 'shop-team/shop')
    await page.settled()
    expect(page.requests).toEqual([])

    change(field(page, MILESTONE, 'ticketsRemaining'), '25')
    await page.settled()
    expect(sectionOnPage(page, 'milestone').textContent).toContain('Saved')
    expect(field(page, '/inputs/connect#connect', 'repo').value).toBe('shop-team/shop')
  })

  test('a form changed back to what was last saved isn’t posted again', async () => {
    const { page } = await openInputs()

    change(field(page, MILESTONE, 'ticketsRemaining'), '30')
    await page.settled()
    expect(page.requests).toEqual([])

    change(field(page, MILESTONE, 'ticketsRemaining'), '25')
    await page.settled()
    change(field(page, MILESTONE, 'ticketsRemaining'), '25')
    await page.settled()
    expect(posted(page)).toEqual(['/inputs/milestone'])
  })

  test('with the Forecaster not answering, the section says it isn’t saved', async () => {
    const { page } = await openInputs()
    pages.stopApp()

    change(field(page, MILESTONE, 'ticketsRemaining'), '25')
    await page.settled()

    expect(sectionOnPage(page, 'milestone').textContent).toContain(NOT_SAVED)
    expect(sectionOnPage(page, 'milestone').textContent).not.toContain('Saved')
  })

  test('opening a chip with a dot posts that it was opened, once, and clears the dot', async () => {
    const { app, page } = await openInputs({ connected: true })
    const chip = page.find('#milestone details.reads-differently', HTMLDetailsElement)
    expect(chip.querySelector('.dot')).not.toBeNull()

    chip.open = true
    await page.settled()
    chip.open = false
    chip.open = true
    await page.settled()

    expect(posted(page)).toEqual(['/inputs/reading-opened'])
    expect(chip.querySelector('.dot')).toBeNull()
    expect(render(inputsSection(await app.page('/inputs'), 'milestone')).querySelector('.dot')).toBeNull()
  })

  test('a chip’s Follow switches the value back to the tracker, though nothing was typed', async () => {
    const { app, page } = await openInputs({ connected: true })

    clickSubmitting(page, '#milestone button[form="follow-tickets"]')
    await page.settled()

    expect(app.storage.milestoneInputs(TEAM)?.ticketsSource).toBe('tracker')
    expect(sectionOnPage(page, 'milestone').querySelector('.reading-value')?.textContent).toBe('3')
    expect(sectionOnPage(page, 'milestone').querySelector('details.reads-differently')).toBeNull()
  })

  describe('each section’s message place (#646): one status region, there before it says anything', () => {
    /** The section's one status region, failing if it has none or several. */
    const regionOf = (shown: BrowserPage, id: string): Element => {
      const regions = [...sectionOnPage(shown, id).querySelectorAll('[role=status]')]
      expect(regions).toHaveLength(1)
      return regions[0]!
    }
    /** What the section says aloud: each status or alert in it with something to say. */
    const saidIn = (shown: BrowserPage, id: string): Element[] =>
      [...sectionOnPage(shown, id).querySelectorAll('[role=status], [role=alert]')].filter((said) => said.textContent?.trim())

    test('"Saved" is said once, in the region the section had before the save', async () => {
      const { page } = await openInputs()
      const region = regionOf(page, 'cadence')
      const words = (): string => sectionOnPage(page, 'cadence').textContent.replace(/\s+/g, ' ').trim()
      const before = words()
      expect(region.textContent).toBe('')

      change(field(page, CADENCE, 'cadenceDays'), '14')
      await page.settled()

      expect(regionOf(page, 'cadence')).toBe(region)
      expect(region.textContent).toBe('Saved')
      expect(saidIn(page, 'cadence')).toEqual([region])
      // the rest of the section reads as it did, in order
      expect(words()).toBe(before.replace('or other.', 'or other. Saved'))
    })

    test('the note on the section saved last goes from its region, which stays, as another section saves', async () => {
      const { page } = await openInputs()
      change(field(page, CADENCE, 'cadenceDays'), '14')
      await page.settled()
      const cadence = regionOf(page, 'cadence')

      change(field(page, MILESTONE, 'ticketsRemaining'), '25')
      await page.settled()

      expect(regionOf(page, 'cadence')).toBe(cadence)
      expect(cadence.textContent).toBe('')
      expect(saidIn(page, 'milestone').map((said) => said.textContent)).toEqual(['Saved'])
    })

    test('a refusal’s reason is said once, in the same region', async () => {
      const { page } = await openInputs()
      const region = regionOf(page, 'milestone')

      change(field(page, MILESTONE, 'ticketsRemaining'), '-1')
      await page.settled()

      expect(regionOf(page, 'milestone')).toBe(region)
      expect(region.textContent).toMatch(/tickets remaining/i)
      expect(saidIn(page, 'milestone')).toEqual([region])
    })

    test('"Saved" takes a refusal’s place, in the same region', async () => {
      const { page } = await openInputs()
      const region = regionOf(page, 'milestone')
      change(field(page, MILESTONE, 'ticketsRemaining'), '-1')
      await page.settled()

      change(field(page, MILESTONE, 'ticketsRemaining'), '25')
      await page.settled()

      expect(regionOf(page, 'milestone')).toBe(region)
      expect(saidIn(page, 'milestone').map((said) => said.textContent)).toEqual(['Saved'])
    })

    test('a section saved again says "Saved" again: its region is cleared, then says it, so a screen reader hears it', async () => {
      const { page } = await openInputs()
      change(field(page, CADENCE, 'cadenceDays'), '14')
      await page.settled()
      const region = regionOf(page, 'cadence')
      const said: string[] = []
      new page.window.MutationObserver(() => said.push(region.textContent ?? '')).observe(region, { childList: true, characterData: true, subtree: true })

      change(field(page, CADENCE, 'cadenceDays'), '10')
      await page.settled()

      expect(regionOf(page, 'cadence')).toBe(region)
      expect(said.at(-1)).toBe('Saved')
      expect(said).toContain('')
    })

    test('"Not saved" is said once, in the same region', async () => {
      const { page } = await openInputs()
      const region = regionOf(page, 'milestone')
      pages.stopApp()

      change(field(page, MILESTONE, 'ticketsRemaining'), '25')
      await page.settled()

      expect(regionOf(page, 'milestone')).toBe(region)
      expect(saidIn(page, 'milestone').map((said) => said.textContent)).toEqual([NOT_SAVED])
    })
  })

  describe('a refusal waits until the EM leaves its group of fields (#647)', () => {
    const RANGE = '/inputs/pace#pace-range'
    const placeOf = (shown: BrowserPage, id: string): Element => sectionOnPage(shown, id).querySelector('[role=status]')!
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

  describe('the reading state (#575), connected to GitHub', () => {
    /** What the section's reading state says, and whether it is busy. */
    const readingIn = (section: HTMLElement): { busy: boolean; says: string | undefined } => ({
      busy: section.getAttribute('aria-busy') === 'true',
      says: section.querySelector('.reading-state[role=status]')?.textContent ?? undefined,
    })
    /** Waits `ms` on the clock the page's timers run on. */
    const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

    test('a rename, which reads again, shows the state after 300 ms and clears it once the save answers', async () => {
      const { page } = await openInputs({ connected: true })
      const saving = page.holdAnswer('/inputs/milestone')

      change(field(page, MILESTONE, 'name'), 'Checkout v3')
      await saving.held
      expect(readingIn(sectionOnPage(page, 'milestone'))).toEqual({ busy: true, says: '' })
      await wait(320)
      expect(readingIn(sectionOnPage(page, 'milestone'))).toEqual({ busy: true, says: 'Reading from GitHub…' })
      saving.release()
      await page.settled()

      expect(readingIn(sectionOnPage(page, 'milestone'))).toEqual({ busy: false, says: undefined })
      expect(sectionOnPage(page, 'milestone').textContent).toContain('Saved')
    })

    test.each([
      ['tickets remaining changed', 'ticketsRemaining', '25'],
      ['a later start date', 'startDate', '2026-10-12'],
    ])('a save that reads nothing, %s, marks nothing busy', async (_, name, value) => {
      const { page } = await openInputs({ connected: true })
      const saving = page.holdAnswer('/inputs/milestone')

      change(field(page, MILESTONE, name), value)
      field(page, MILESTONE, name).blur()
      await saving.held

      expect(readingIn(sectionOnPage(page, 'milestone')).busy).toBe(false)
      saving.release()
      await page.settled()
    })

    test('a save after one not answered, renaming nothing, marks nothing busy', async () => {
      const { page } = await openInputs({ connected: true })
      pages.stopApp()
      change(field(page, MILESTONE, 'ticketsRemaining'), '25')
      await page.settled()
      let busy = false
      new page.window.MutationObserver(() => (busy ||= readingIn(sectionOnPage(page, 'milestone')).busy)).observe(page.document, {
        attributes: true,
        subtree: true,
      })

      change(field(page, MILESTONE, 'ticketsRemaining'), '24')
      await page.settled()

      expect(busy).toBe(false)
    })

    test('an earlier start date reads again, marking the section busy', async () => {
      const { page } = await openInputs({ connected: true })
      const saving = page.holdAnswer('/inputs/milestone')

      change(field(page, MILESTONE, 'startDate'), '2026-09-01')
      field(page, MILESTONE, 'startDate').blur()
      await saving.held

      expect(readingIn(sectionOnPage(page, 'milestone')).busy).toBe(true)
      saving.release()
      await page.settled()
    })
  })
})

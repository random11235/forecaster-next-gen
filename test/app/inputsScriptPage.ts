import { HTMLElement, HTMLInputElement } from 'happy-dom'
import type { CannedFixture } from '../../src/connectors/canned.js'
import { CHECKOUT } from '../trackerScenario.js'
import { connectAndPick, type AppInProcess } from './appInProcess.js'
import type { BrowserPage } from './browserPage.js'
import type { pagesOnTracker } from './pagesOnTracker.js'

// What the tests of the Inputs screen's script share: the Inputs screen open in happy-dom on the canned connector, and
// its fields and sections as the page holds them.

export const MILESTONE = '/inputs/milestone#milestone'
export const CADENCE = '/inputs/cadence#cadence'

export const CHECKOUT_V3 = { kind: 'milestone', name: 'Checkout v3', query: 'milestone:"Checkout v3"' } as const

// 3 open, so tickets remaining typed as 30 reads differently
export const FIXTURE: CannedFixture = {
  milestoneChoices: [{ kind: 'milestone', choices: [CHECKOUT, CHECKOUT_V3], pastLimit: false }],
  reads: {
    [CHECKOUT.query]: { tickets: [{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }], incomplete: false },
    // the milestone's query, once it follows the milestone renamed Checkout v3
    [CHECKOUT_V3.query]: { tickets: [{ id: 'm1' }], incomplete: false },
  },
}

/**
 * Opens, on `pages`, the Inputs screen in happy-dom, its milestone entered with 30 tickets remaining; connected, if
 * asked, to GitHub.
 */
export const inputsOpener =
  (pages: ReturnType<typeof pagesOnTracker>) =>
  ({ connected = false } = {}): Promise<{ app: AppInProcess; page: BrowserPage }> =>
    pages.open(FIXTURE, '/inputs', async (app) => {
      await app.post('/inputs/milestone', { name: 'Checkout v2', startDate: '2026-10-05', ticketsRemaining: '30' })
      if (!connected) return
      await connectAndPick(app)
      await app.post('/inputs/setup/use-these', {})
    })

/** The field named `name` in the form posting to `action`, as the page holds it now. */
export const field = (shown: BrowserPage, action: string, name: string): HTMLInputElement =>
  shown.find(`form[action="${action}"] [name="${name}"]`, HTMLInputElement)

/** The section with `id`, as the page holds it now. */
export const sectionOnPage = (shown: BrowserPage, id: string): HTMLElement => shown.find(`section#${id}`, HTMLElement)

// What the movement check's actions (actions.ts) are, and how they drive the page as the EM would: following the
// header's links, bringing a part into the middle of the window, and typing into a field and leaving it.
import type { Page } from './page.ts'

/** The builds the movement check walks. */
export type Build = 'localApp' | 'webBuild'

export const BOTH: readonly Build[] = ['localApp', 'webBuild']

/** The repo each build's Connect step connects to: the local app's demo mode and the web build's backend (webBackend.ts) can it. */
export const CANNED_REPO = 'canned/repo'

/** The first epic in the Milestone step's lists, to add to the milestone. */
export const MILESTONE_EPIC = '#milestone-tickets .kind-list[data-kind=epic] button'

/** One thing the EM does: it gets to where it starts unrecorded (`prepare`), then does the one thing recorded (`act`). */
export interface Action {
  /** What the EM does, as the report names it. */
  name: string
  /** The builds it is walked on: each has its own Connect step, and the web build no Jira. */
  builds: readonly Build[]
  prepare(page: Page): void
  act(page: Page): void
  /** Throws, saying what went wrong, if the action didn't do what the EM meant, once the page is still. */
  landed?(page: Page): void
}

/** The screens the header links to, by their links' names. */
export type Screen = 'Inputs' | 'Milestone forecast' | 'Agent setups'

/** Follows the header's link to a screen. */
export const screen = (page: Page, name: Screen): void => {
  page.run('find', 'role', 'link', 'click', '--name', name, '--exact')
  page.run('wait', '--load', 'load')
}

/** Scrolls the element `selector` picks to the middle of the window, so acting on it scrolls nothing. */
export const centre = (page: Page, selector: string): void => {
  page.eval(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({ block: 'center' })`)
}

/** Types `value` into the field labelled `label`, then leaves it, as Inputs saves a field on leaving it. */
export const enter = (page: Page, label: string, value: string): void => {
  page.run('find', 'label', label, 'fill', value, '--exact')
  page.run('press', 'Tab')
}

/**
 * Types `value` into the field `selector` picks, staying in it, once the page has settled, for filling in fields
 * unrecorded: a save's swap landing mid-fill types into the field left (#684, docs/agents/browser.md, "What bites").
 * An action's own `act` needs no wait: the recording before it ends only once nothing has moved for a while.
 */
export const fillAt = (page: Page, selector: string, value: string): void => {
  page.run('wait', '--load', 'networkidle')
  page.run('fill', selector, value)
}

/** Types `value` into the field `selector` picks, then leaves it. */
export const enterAt = (page: Page, selector: string, value: string): void => {
  page.run('fill', selector, value)
  page.run('press', 'Tab')
}

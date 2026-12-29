// How the movement check's actions (actions.ts) drive the page as the EM would: following the header's links, bringing
// a part into the middle of the window, and typing into a field and leaving it.
import type { Page } from './page.ts'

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

/** Types `value` into the field `selector` picks, then leaves it. */
export const enterAt = (page: Page, selector: string, value: string): void => {
  page.run('fill', selector, value)
  page.run('press', 'Tab')
}

// What the movement check does, in turn, as the EM would (spec #641's table of measurements): each action gets to
// where it starts unrecorded (`prepare`), then does the one thing recorded (`act`). A walk starts from empty, each
// action leaving the app where the next one starts.
import type { Page } from './page.ts'

/** The builds the movement check walks. */
export type Build = 'localApp' | 'webBuild'

export interface Action {
  /** What the EM does, as the report names it. */
  name: string
  /** The builds it is walked on: the find box's search reads a tracker, which only the local app's demo mode cans. */
  builds: readonly Build[]
  prepare(page: Page): void
  act(page: Page): void
  /** Throws, saying what went wrong, if the action didn't do what the EM meant, once the page is still. */
  landed?(page: Page): void
}

const BOTH: readonly Build[] = ['localApp', 'webBuild']

/** Follows the header's link to a screen. */
const screen = (page: Page, name: 'Inputs' | 'Milestone forecast'): void => {
  page.run('find', 'role', 'link', 'click', '--name', name, '--exact')
  page.run('wait', '--load', 'load')
}

/** Scrolls the element `selector` picks to the middle of the window, so acting on it scrolls nothing. */
const centre = (page: Page, selector: string): void => {
  page.eval(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({ block: 'center' })`)
}

/** Types `value` into the field labelled `label`, then leaves it, as Inputs saves a field on leaving it. */
const enter = (page: Page, label: string, value: string): void => {
  page.run('find', 'label', label, 'fill', value, '--exact')
  page.run('press', 'Tab')
}

export const ACTIONS: readonly Action[] = [
  {
    name: "saves the milestone's name before its other fields",
    builds: BOTH,
    prepare: (page) => {
      screen(page, 'Inputs')
      centre(page, '#milestone')
    },
    act: (page) => enter(page, 'Name', 'Launch'),
  },
  {
    name: "saves tickets remaining, the milestone's last field",
    builds: BOTH,
    prepare: (page) => centre(page, '#milestone'),
    act: (page) => enter(page, 'Tickets remaining', '30'),
  },
  {
    name: "fills in Pace's Low before High",
    builds: BOTH,
    prepare: (page) => centre(page, '#pace'),
    act: (page) => enter(page, 'Low', '5'),
  },
  {
    // Low's refusal is held while the focus is in High (#647): clicking a control outside the range says it, and the
    // control stays under the pointer, so the click lands on it
    name: 'clicks an ambiguity from inside the half-filled pace range',
    builds: BOTH,
    prepare: (page) => {
      centre(page, '#ambiguity')
      page.eval(`document.querySelector('#pace-range [name=high]').focus({ preventScroll: true })`)
    },
    act: (page) => page.run('click', '#ambiguity input[value=high]'),
    landed: (page) => {
      const said = JSON.parse(
        page.eval(`JSON.stringify({
          chosen: document.querySelector('#ambiguity input[value=high]').checked,
          refusal: document.querySelector('#pace-message').textContent,
        })`),
      ) as string
      const { chosen, refusal } = JSON.parse(said) as { chosen: boolean; refusal: string }
      if (!chosen) throw new Error('The click on high ambiguity, made from inside the half-filled pace range, did not land on it.')
      if (!refusal) throw new Error('Leaving the half-filled pace range said no reason in its message place.')
    },
  },
  {
    name: "fills in Pace's High",
    builds: BOTH,
    prepare: (page) => centre(page, '#pace'),
    act: (page) => enter(page, 'High', '10'),
  },
  {
    name: 'saves the cadence',
    builds: BOTH,
    prepare: (page) => centre(page, '#cadence'),
    act: (page) => enter(page, 'Cadence length', '14'),
  },
  {
    name: 'chooses an ambiguity',
    builds: BOTH,
    prepare: (page) => centre(page, '#ambiguity'),
    act: (page) => page.run('click', '#ambiguity input[value=low]'),
  },
  {
    name: 'saves a growth range, which its Ambiguity label shows',
    builds: BOTH,
    prepare: (page) => centre(page, '#growth'),
    act: (page) => enter(page, 'Low ambiguity, high end', '1.25'),
  },
  {
    name: 'opens Capacity on the Milestone forecast',
    builds: BOTH,
    prepare: (page) => {
      screen(page, 'Milestone forecast')
      centre(page, '#capacity > summary')
    },
    act: (page) => page.run('click', '#capacity > summary'),
  },
  {
    name: 'folds Capacity',
    builds: BOTH,
    prepare: (page) => centre(page, '#capacity > summary'),
    act: (page) => page.run('click', '#capacity > summary'),
  },
  {
    // the entry is added by its sentence, which loads the page with the section open; on the forecast loaded folded, it
    // opens in place, and its effect fills the place kept for it once the reply, held back, arrives (#649)
    name: 'opens Capacity with an entry, whose effect fills in',
    builds: BOTH,
    prepare: (page) => {
      page.run('click', '#capacity > summary')
      page.eval(`(() => {
        const sentence = document.querySelector('#capacity form.sentence')
        const from = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10)
        sentence.elements.percent.value = '50'
        sentence.elements.from.value = from
        sentence.elements.to.value = from
        sentence.requestSubmit()
      })()`)
      page.run('wait', '--text', '1 entry')
      screen(page, 'Milestone forecast')
      centre(page, '#capacity > summary')
    },
    act: (page) => page.run('click', '#capacity > summary'),
    landed: (page) => {
      const effect = JSON.parse(page.eval(`document.querySelector('[data-effect-of] .effect') !== null`)) as unknown
      if (effect !== true) throw new Error('Capacity opened with no effect for its entry.')
    },
  },
  {
    name: "types in the Milestone step's find box",
    builds: ['localApp'],
    prepare: (page) => {
      screen(page, 'Inputs')
      page.run('find', 'label', 'Repo', 'fill', 'canned/repo', '--exact')
      page.run('find', 'label', 'Token', 'fill', 'canned', '--exact')
      page.run('find', 'role', 'button', 'click', '--name', 'Connect', '--exact')
      page.run('wait', 'input[type=search]')
      centre(page, 'input[type=search]')
    },
    act: (page) => page.run('type', 'input[type=search]', 'onb'),
  },
  {
    name: 'clears the find box',
    builds: ['localApp'],
    prepare: () => {},
    act: (page) => page.run('fill', 'input[type=search]', ''),
  },
]

// What the movement check does, in turn, as the EM would (spec #641's table of measurements): each action gets to
// where it starts unrecorded (`prepare`), then does the one thing recorded (`act`). A walk starts from empty, each
// action leaving the app where the next one starts.
import { AGENT_SETUP_ACTIONS } from './agentSetupActions.ts'
import { centre, enter, screen } from './drive.ts'
import type { Page } from './page.ts'
import { CANNED_REPO } from './webBackend.ts'
import { STEP_ACTIONS } from './stepActions.ts'

/** The builds the movement check walks. */
export type Build = 'localApp' | 'webBuild'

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

const BOTH: readonly Build[] = ['localApp', 'webBuild']

/** The first epic in the Milestone step's lists, to add to the milestone. */
const EPIC = '#milestone-tickets .kind-list[data-kind=epic] button'

/** The Inputs screen's and the Milestone forecast's actions, then the Connect and Milestone steps'. */
const SCREEN_ACTIONS: readonly Action[] = [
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
    name: 'switches Pace from the range to typed counts',
    builds: BOTH,
    prepare: (page) => centre(page, '#pace'),
    act: (page) => page.run('click', '#pace input[name=paceMode][value=counts]'),
  },
  {
    name: 'switches Pace back to the range',
    builds: BOTH,
    prepare: (page) => centre(page, '#pace'),
    act: (page) => page.run('click', '#pace input[name=paceMode][value=range]'),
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
    // the entry is added by its sentence, which posts its form: the local app loads the page, and the web build shows the
    // page it answers in place, each landing at the section, open (#650 measures whether either is drawn at the top first)
    name: 'adds a capacity entry',
    builds: BOTH,
    prepare: (page) => {
      page.run('click', '#capacity > summary')
      page.eval(`(() => {
        const sentence = document.querySelector('#capacity form.sentence')
        const from = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10)
        sentence.elements.percent.value = '50'
        sentence.elements.from.value = from
        sentence.elements.to.value = from
      })()`)
      centre(page, '#capacity form.sentence button[type=submit]')
    },
    act: (page) => page.run('click', '#capacity form.sentence button[type=submit]'),
    landed: (page) => {
      page.run('wait', '--text', '1 entry')
    },
  },
  {
    // on the forecast loaded folded, it opens in place, and its effect fills the place kept for it once the reply, held
    // back, arrives (#649)
    name: 'opens Capacity with an entry, whose effect fills in',
    builds: BOTH,
    prepare: (page) => {
      screen(page, 'Milestone forecast')
      centre(page, '#capacity > summary')
    },
    act: (page) => page.run('click', '#capacity > summary'),
    landed: (page) => {
      const effect = JSON.parse(page.eval(`document.querySelector('[data-effect-of] .effect') !== null`)) as unknown
      if (effect !== true) throw new Error('Capacity opened with no effect for its entry.')
    },
  },
  // the web build's Connect step is its sign-in, signed in here by its canned backend (webBackend.ts): GitHub's repo only,
  // no tracker to choose
  {
    name: 'chooses Jira as the tracker',
    builds: ['localApp'],
    prepare: (page) => {
      screen(page, 'Inputs')
      centre(page, '#connect form.connect')
    },
    act: (page) => page.run('click', '#connect input[name=tracker][value=jira]'),
  },
  {
    // connecting posts its form and loads the page (#641: a brief scroll to the top was seen once)
    name: 'connects to the tracker',
    builds: ['localApp'],
    prepare: (page) => {
      page.run('click', '#connect input[name=tracker][value=github]')
      page.run('find', 'label', 'Repo', 'fill', CANNED_REPO, '--exact')
      page.run('find', 'label', 'Token', 'fill', 'canned', '--exact')
      centre(page, '#connect form.connect button.primary')
    },
    act: (page) => page.run('click', '#connect form.connect button.primary'),
    landed: (page) => {
      page.run('wait', 'input[type=search]')
    },
  },
  {
    // the web build shows the page its form answers in place, landing at the Milestone step, read through its backend
    name: 'connects to the tracker',
    builds: ['webBuild'],
    prepare: (page) => {
      screen(page, 'Inputs')
      page.run('find', 'label', 'Repo', 'fill', CANNED_REPO, '--exact')
      centre(page, '#connect form.connect button.primary')
    },
    act: (page) => page.run('click', '#connect form.connect button.primary'),
    landed: (page) => {
      page.run('wait', 'input[type=search]')
    },
  },
  {
    // the word comes in one input event: typed a key at a time, the lists change with each key, each a change of its own
    name: "types in the Milestone step's find box",
    builds: BOTH,
    prepare: (page) => centre(page, 'input[type=search]'),
    act: (page) => page.run('fill', 'input[type=search]', 'onb'),
  },
  {
    name: 'clears the find box',
    builds: BOTH,
    prepare: () => {},
    act: (page) => page.run('fill', 'input[type=search]', ''),
  },
  {
    // adding a pick posts its form and loads the page, as removing it does (#641: a brief scroll to the top was seen once)
    name: 'adds an epic to the milestone',
    builds: BOTH,
    prepare: (page) => centre(page, EPIC),
    act: (page) => page.run('click', EPIC),
    landed: (page) => {
      page.run('wait', '#milestone-tickets button.x')
    },
  },
  {
    name: 'removes the epic from the milestone',
    builds: BOTH,
    prepare: (page) => centre(page, '#milestone-tickets button.x'),
    act: (page) => page.run('click', '#milestone-tickets button.x'),
  },
]

export const ACTIONS: readonly Action[] = [...SCREEN_ACTIONS, ...STEP_ACTIONS, ...AGENT_SETUP_ACTIONS]

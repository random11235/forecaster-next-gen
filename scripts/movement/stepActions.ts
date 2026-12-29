// The movement check's actions on the setup steps after the Milestone step (#651): the Comparable work step's find box,
// candidates and picks, and the sources chosen at Check. They follow the Milestone step's actions (actions.ts), which
// leave the app connected, on that step, with no pick.
import type { Action, Build } from './actions.ts'
import { centre } from './drive.ts'

const BOTH: readonly Build[] = ['localApp', 'webBuild']

/** The step's own parts, under its id. */
const STEP = '#comparable-work'
const FIND = `${STEP} input[type=search]`
/** A candidate the find box's "onb" leaves out, so opening it reads it afresh. */
const CANDIDATE = `${STEP} .kind-list[data-kind=epic] form[data-name="epic: search 1"]`
/** The setup step's Next, or Skip, which follows a link to the next step. */
const NEXT = '.setup-nav a.primary'
const MILESTONE_EPIC = '#milestone-tickets .kind-list[data-kind=epic] button'
/** A source's radio at Check, in the row for `value`. */
const source = (value: 'ticketsRemaining' | 'pace', chosen: string): string =>
  `#check form.source:has(input[name=value][value=${value}]) input[name=source][value=${chosen}]`

export const STEP_ACTIONS: readonly Action[] = [
  {
    name: "types in the Comparable work step's find box",
    builds: BOTH,
    prepare: (page) => {
      page.run('click', MILESTONE_EPIC)
      page.run('wait', '#milestone-tickets button.x')
      page.run('click', NEXT)
      page.run('wait', FIND)
      centre(page, FIND)
    },
    // in one input event, as the Milestone step's (actions.ts)
    act: (page) => page.run('fill', FIND, 'onb'),
  },
  {
    name: "clears the Comparable work step's find box",
    builds: BOTH,
    prepare: () => {},
    act: (page) => page.run('fill', FIND, ''),
  },
  {
    // the candidate is read and its strip and pace shown below the lists, in the candidates' block
    name: "opens a candidate's pace",
    builds: BOTH,
    prepare: (page) => centre(page, `${CANDIDATE} a.open`),
    act: (page) => page.run('click', `${CANDIDATE} a.open`),
    landed: (page) => {
      page.run('wait', `${STEP} .candidates li[data-name="Epic: search 1"]`)
    },
  },
  {
    name: 'adds comparable work',
    builds: BOTH,
    prepare: (page) => centre(page, `${CANDIDATE} button`),
    act: (page) => page.run('click', `${CANDIDATE} button`),
    landed: (page) => {
      page.run('wait', `${STEP} button.x`)
    },
  },
  {
    name: 'removes the comparable work',
    builds: BOTH,
    prepare: (page) => centre(page, `${STEP} button.x`),
    act: (page) => page.run('click', `${STEP} button.x`),
  },
  {
    name: 'chooses typed tickets remaining at Check',
    builds: BOTH,
    prepare: (page) => {
      page.run('click', NEXT)
      page.run('wait', '#check table.check')
      centre(page, '#check table.check')
    },
    act: (page) => page.run('click', source('ticketsRemaining', 'typed')),
  },
  {
    name: "chooses Pace's range at Check",
    builds: BOTH,
    prepare: (page) => centre(page, '#check table.check'),
    act: (page) => page.run('click', source('pace', 'range')),
  },
  {
    name: 'uses the values chosen at Check, closing setup',
    builds: BOTH,
    prepare: (page) => centre(page, '#check form button.primary'),
    act: (page) => page.run('click', '#check form button.primary'),
    landed: (page) => {
      page.run('wait', '#setup-summary')
    },
  },
]

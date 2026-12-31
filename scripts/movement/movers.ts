// The moves the movement check (judge.ts) lets pass: the exceptions to the rule in the UI principles
// (docs/design/frontend-essentials-decisions.md), each moving the page once, for the reason given. Spec #641's known
// movers, what moved before its fixes, are gone: each fix took its own off, and the list ended empty (#651).
import type { Build } from './drive.ts'
import { EVERY_ELEMENT, WINDOW_SCROLL as SCROLL } from './moves.ts'

/** A single move by the element `element` names, or one moving the same way beside it, as `action` (actions.ts) is done. */
export interface IntendedMove {
  action: string
  /** The start of the element's key, as the recorder (recorder.ts) and the report name it, or `EVERY_ELEMENT` (moves.ts). */
  element: string
  /** Only on these builds or widths; on every one without. */
  builds?: readonly Build[]
  widths?: readonly number[]
  /** Why it moves, as one of the rule's exceptions. */
  reason: string
}

const HIGH = "fills in Pace's High"
const OPENS_CAPACITY = 'opens Capacity on the Milestone forecast'
const FOLDS_CAPACITY = 'folds Capacity'
const OPENS_WITH_ENTRY = 'opens Capacity with an entry, whose effect fills in'
const FINDS = "types in the Milestone step's find box"
const CLEARS = 'clears the find box'
const FINDS_COMPARABLE = "types in the Comparable work step's find box"
const CLEARS_COMPARABLE = "clears the Comparable work step's find box"
const TO_SUBSCRIPTION = 'switches the pricing plan to a subscription'
const TO_METERED = 'switches the pricing plan back to metered'

/** The Milestone step's lists, under its find box: what is below them keeps its place as they change (#648). */
const FOUND = '#milestone-tickets > div:1 > div > div'
/** The Comparable work step's lists, as the Milestone step's (#651): one more `div` comes before them on the web build. */
const COMPARABLE_FOUND = ['#comparable-work > div:1 > div > div', '#comparable-work > div:1 > div > div:1']
/** The Comparable work step's candidates' block, below its lists. */
const CANDIDATES = '#comparable-work > div:1 > div:1'
/**
 * What is below the candidates' block: the step's Back and Next, and the sections under the step, named by the first of
 * them as the report groups them (their message places can move a pixel apart from the sections).
 */
const BELOW_CANDIDATES = ['#comparable-work > div:1 > div:2', '#milestone-message']
/** The foot of an agent setup's form, below its sections: Cost the forecast, and Remove. */
const SETUP_FOOT = 'body > main > div:1 > div > div'
/**
 * What is below Capacity at 800 px: the Cost section, which with no costed setup says Cost needs one (#705), and the
 * page's footer.
 */
const BELOW_CAPACITY = ['body > main > section', 'body > main > footer']

const SWITCHES_TO_COUNTS = 'switches Pace from the range to typed counts'
const SWITCHES_TO_RANGE = 'switches Pace back to the range'

/**
 * Actions that post a form and show the page it answers, landing at their section (#650): the local app loads the
 * page, the web build shows it in place. Each was measured to scroll the window once, from where it was straight to the
 * section, with no frame drawn at the top between, as the recorder notes every frame from the new page's first. The
 * page is new, so anything on it may move, once: one that moves in steps or comes back still fails.
 */
const PAGE_LOADS = [
  { action: 'adds a capacity entry', reason: 'adding an entry, the page landing at its section' },
  { action: 'connects to the tracker', reason: 'closing the Connect step opens the Milestone step, landing at it' },
  { action: 'adds an epic to the milestone', reason: 'adding a pick, the page landing at its step' },
  { action: 'removes the epic from the milestone', reason: 'removing a pick, the page landing at its step' },
  { action: 'adds comparable work', reason: 'adding a pick, the page landing at its step' },
  { action: 'removes the comparable work', reason: 'removing a pick, the page landing at its step' },
  { action: 'uses the values chosen at Check, closing setup', reason: "closing setup's steps, the page landing at its summary" },
  { action: 'adds an agent setup', reason: 'adding an entry, the page landing at its form' },
] as const

export const INTENDED_MOVES: readonly IntendedMove[] = [
  {
    action: HIGH,
    element: SCROLL,
    reason: 'the EM moved the focus: Tab takes it on to Ambiguity, below the window, which scrolls to show it',
    widths: [800],
  },
  {
    action: "saves usage per ticket's last field, completing it",
    element: SCROLL,
    reason: 'the EM moved the focus: Tab takes it on to the Recording usage link, below the window, which scrolls to show it',
    widths: [800],
  },
  // the fields of the source chosen show, its notes and trend beside them, in one swap of the section: the typed counts
  // move with what the range keeps beside it, and the sections below with what the source in use shows
  ...[SWITCHES_TO_COUNTS, SWITCHES_TO_RANGE].flatMap((action) =>
    ['#pace-counts', '#ambiguity'].map((element) => ({ action, element, reason: "choosing Pace's source shows its fields" })),
  ),
  // the tracker's fields show at once, by the page's style alone; at 1280 px they fit the space GitHub's took
  { action: 'chooses Jira as the tracker', element: '#connect', reason: 'choosing the tracker shows its fields', widths: [800] },
  ...PAGE_LOADS.map(({ action, reason }) => ({ action, element: EVERY_ELEMENT, reason })),
  { action: FINDS, element: FOUND, reason: 'a list changing because its matches changed' },
  { action: CLEARS, element: FOUND, reason: 'a list changing because its matches changed' },
  // typing that narrows the lists to a few reads those as candidates (#205), shown in the candidates' block below the
  // lists (on the web build's canned repo, "onb" leaves three): the block grows, and what is below it moves down once
  ...[...COMPARABLE_FOUND, CANDIDATES, ...BELOW_CANDIDATES].map((element) => ({
    action: FINDS_COMPARABLE,
    element,
    reason: 'a list changing because its matches changed, the few it narrows to added as candidates below it',
  })),
  ...COMPARABLE_FOUND.map((element) => ({ action: CLEARS_COMPARABLE, element, reason: 'a list changing because its matches changed' })),
  // the candidate opened is shown in the candidates' block, whose reading line has its place kept (#651): the block's
  // candidates regroup with it, and what is below the block moves down once
  ...[CANDIDATES, ...BELOW_CANDIDATES].map((element) => ({
    action: "opens a candidate's pace",
    element,
    reason: 'adding a candidate: the candidates regroup, and what is below them moves once',
  })),
  // a subscription's seats and fee show in place of the metered plan's prices, in one swap of the sections
  ...[TO_SUBSCRIPTION, TO_METERED].flatMap((action) =>
    ['#usage', SETUP_FOOT].map((element) => ({
      action,
      element,
      reason: "choosing the plan shows its fields: a subscription's seats and fee, or the metered plan's prices",
    })),
  ),
  { action: 'opens Override prices', element: SETUP_FOOT, reason: 'opening a section' },
  // at 800 px the side column is under the forecast, so only the Cost section and the footer are below Capacity (#649)
  ...BELOW_CAPACITY.flatMap((element) => [
    { action: OPENS_CAPACITY, element, reason: 'opening a section', widths: [800] },
    { action: OPENS_WITH_ENTRY, element, reason: 'opening a section; its effects fill in without moving it again', widths: [800] },
    { action: FOLDS_CAPACITY, element, reason: 'folding a section', widths: [800] },
  ]),
  {
    action: FOLDS_CAPACITY,
    element: SCROLL,
    reason: 'folding a section: the page, now shorter than where the window was scrolled to, scrolls back with it',
    widths: [800],
  },
]

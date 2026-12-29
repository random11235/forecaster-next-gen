// The moves the movement check (judge.ts) lets pass. Known movers are what spec #641 measured, there today: each names
// what removes it, and the fix that does takes its entries off, as a known mover that no longer moves fails the check.
// The spec ends with the list empty. Intended moves are the exceptions to the rule in the UI principles
// (docs/design/frontend-essentials-decisions.md): each moves the page once, for the reason given.
import type { Build } from './actions.ts'
import { EVERY_ELEMENT, WINDOW_SCROLL as SCROLL } from './moves.ts'

/** A move by the element `element` names, or one moving the same way beside it, as `action` (actions.ts) is done. */
export interface Mover {
  action: string
  /** The start of the element's key, as the recorder (recorder.ts) and the report name it, or `EVERY_ELEMENT` (moves.ts). */
  element: string
  /** Only on these builds or widths; on every one without. */
  builds?: readonly Build[]
  widths?: readonly number[]
}

export interface KnownMover extends Mover {
  /** What moves, as #641 measured it. */
  measured: string
  /** The ticket, or #641's decision until its ticket has a number, that removes it. */
  removedBy: string
}

export interface IntendedMove extends Mover {
  reason: string
}

const HIGH = "fills in Pace's High"
const OPENS_CAPACITY = 'opens Capacity on the Milestone forecast'
const FOLDS_CAPACITY = 'folds Capacity'
const OPENS_WITH_ENTRY = 'opens Capacity with an entry, whose effect fills in'
const FINDS = "types in the Milestone step's find box"
const CLEARS = 'clears the find box'

export const KNOWN_MOVERS: readonly KnownMover[] = [
  // a refusal shows in its section's message place (#646), once the EM leaves its group (#647), and "Enter a pace
  // range." keeps its space (#647), so neither moves anything
  // the header keeps its line's space before there is a milestone, and an Ambiguity label its width (#650)
  // Capacity opens and folds in place (#649), so the page doesn't reload
  // the reading line under the find box keeps its space (#648), so a slow search moves the list only as its matches change
]

/** The Milestone step's lists, under its find box: what is below them keeps its place as they change (#648). */
const FOUND = '#milestone-tickets > div:1 > div > div'
/** The page's footer, the only thing below Capacity at 800 px. */
const FOOTER = 'body > main > footer'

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
] as const

export const INTENDED_MOVES: readonly IntendedMove[] = [
  {
    action: HIGH,
    element: SCROLL,
    reason: 'the EM moved the focus: Tab takes it on to Ambiguity, below the window, which scrolls to show it',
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
  // at 800 px the side column is under the forecast, so only the footer is below Capacity (#649)
  { action: OPENS_CAPACITY, element: FOOTER, reason: 'opening a section', widths: [800] },
  { action: OPENS_WITH_ENTRY, element: FOOTER, reason: 'opening a section; its effects fill in without moving it again', widths: [800] },
  { action: FOLDS_CAPACITY, element: FOOTER, reason: 'folding a section', widths: [800] },
  {
    action: FOLDS_CAPACITY,
    element: SCROLL,
    reason: 'folding a section: the page, now shorter than where the window was scrolled to, scrolls back with it',
    widths: [800],
  },
]

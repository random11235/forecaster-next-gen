// The moves the movement check (judge.ts) lets pass. Known movers are what spec #641 measured, there today: each names
// what removes it, and the fix that does takes its entries off, as a known mover that no longer moves fails the check.
// The spec ends with the list empty. Intended moves are the exceptions to the rule in the UI principles
// (docs/design/frontend-essentials-decisions.md): each moves the page once, for the reason given.
import type { Build } from './actions.ts'
import { WINDOW_SCROLL as SCROLL } from './moves.ts'

/** A move by the element `element` names, or one moving the same way beside it, as `action` (actions.ts) is done. */
export interface Mover {
  action: string
  /** The start of the element's key, as the recorder (recorder.ts) and the report name it. */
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

/** #641's decisions, each the fix for some of the known movers, until each one's ticket names it. */
const HEADER_KEEPS = "#641's ticket: the header keeps its line's space"
const LABELS_KEEP = "#641's ticket for its smaller moves: an Ambiguity label keeps its width"
const FOCUS_SCROLL = "#641's ticket for its smaller moves: decide whether the window scrolling to the focus is intended"

const TICKETS_LAST = "saves tickets remaining, the milestone's last field"
const HIGH = "fills in Pace's High"
const GROWTH = 'saves a growth range, which its Ambiguity label shows'
const OPENS_CAPACITY = 'opens Capacity on the Milestone forecast'
const FOLDS_CAPACITY = 'folds Capacity'
const OPENS_WITH_ENTRY = 'opens Capacity with an entry, whose effect fills in'
const FINDS = "types in the Milestone step's find box"
const CLEARS = 'clears the find box'

export const KNOWN_MOVERS: readonly KnownMover[] = [
  // a refusal shows in its section's message place (#646), once the EM leaves its group (#647), and "Enter a pace
  // range." keeps its space (#647), so neither moves anything
  {
    action: HIGH,
    element: SCROLL,
    measured: 'Tab takes the focus on to Ambiguity, below the window, which scrolls to it, as on 5.2.3',
    removedBy: FOCUS_SCROLL,
    widths: [800],
  },
  // the header's line about the milestone appears as the milestone is made whole
  { action: TICKETS_LAST, element: 'body > main > header', measured: 'the header grows 31 px', removedBy: HEADER_KEEPS },
  { action: TICKETS_LAST, element: '#cadence', measured: 'the header pushes it down', removedBy: HEADER_KEEPS },
  { action: TICKETS_LAST, element: '#pace', measured: 'the header pushes it down', removedBy: HEADER_KEEPS },
  {
    action: GROWTH,
    element: '#ambiguity',
    measured: 'an Ambiguity label changes width: the labels after it move 8 px here, 16 px as #641 measured',
    removedBy: LABELS_KEEP,
    widths: [1280],
  },
  // Capacity opens and folds in place (#649), so the page doesn't reload
  // the reading line under the find box keeps its space (#648), so a slow search moves the list only as its matches change
]

/** The Milestone step's lists, under its find box: what is below them keeps its place as they change (#648). */
const FOUND = '#milestone-tickets > div:1 > div > div'
/** The page's footer, the only thing below Capacity at 800 px. */
const FOOTER = 'body > main > footer'

export const INTENDED_MOVES: readonly IntendedMove[] = [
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

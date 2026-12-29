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
const CAPACITY_IN_PLACE = "#641's ticket: Capacity opens in place"
const READING_KEEPS = "#641's ticket: the reading line keeps its space"
const LABELS_KEEP = "#641's ticket for its smaller moves: an Ambiguity label keeps its width"
const FOCUS_SCROLL = "#641's ticket for its smaller moves: decide whether the window scrolling to the focus is intended"
const NOTE_KEEPS = '#641\'s ticket for its smaller moves: "Enter a pace range." keeps its space'

const TICKETS_LAST = "saves tickets remaining, the milestone's last field"
const HIGH = "fills in Pace's High"
const GROWTH = 'saves a growth range, which its Ambiguity label shows'
const OPENS_CAPACITY = 'opens Capacity on the Milestone forecast'
const FOLDS_CAPACITY = 'folds Capacity'
const FINDS = "types in the Milestone step's find box"
const CLEARS = 'clears the find box'

export const KNOWN_MOVERS: readonly KnownMover[] = [
  // a refusal shows in its section's message place (#646), so moves nothing; "Enter a pace range." goes once High is in
  { action: HIGH, element: '#pace-counts', measured: '"Enter a pace range." goes', removedBy: NOTE_KEEPS },
  {
    action: HIGH,
    element: SCROLL,
    measured: 'Tab takes the focus on to Ambiguity, below the window, which scrolls to it, as on 5.2.3',
    removedBy: FOCUS_SCROLL,
    widths: [800],
  },
  // the header's line about the milestone appears, and "Enter a pace range." appears as the milestone is made whole
  { action: TICKETS_LAST, element: 'body > main > header', measured: 'the header grows 31 px', removedBy: HEADER_KEEPS },
  { action: TICKETS_LAST, element: '#cadence', measured: 'the header and the note push it down', removedBy: HEADER_KEEPS },
  { action: TICKETS_LAST, element: '#pace', measured: 'the header and the note push it down', removedBy: HEADER_KEEPS },
  { action: TICKETS_LAST, element: '#pace-counts', measured: '"Enter a pace range." adds 37 px', removedBy: NOTE_KEEPS },
  { action: TICKETS_LAST, element: '#growth', measured: '"Enter a pace range." adds 37 px', removedBy: NOTE_KEEPS },
  {
    action: GROWTH,
    element: '#ambiguity',
    measured: 'an Ambiguity label changes width: the labels after it move 8 px here, 16 px as #641 measured',
    removedBy: LABELS_KEEP,
    widths: [1280],
  },
  // Capacity loads a whole page
  { action: OPENS_CAPACITY, element: SCROLL, measured: 'the page reloads and jumps 264 px', removedBy: CAPACITY_IN_PLACE },
  { action: FOLDS_CAPACITY, element: SCROLL, measured: 'the page reloads and jumps 264 px', removedBy: CAPACITY_IN_PLACE },
  { action: FOLDS_CAPACITY, element: 'body > main > footer', measured: 'the page reloads shorter', removedBy: CAPACITY_IN_PLACE, widths: [800] },
  // the reading line appears under the find box, and goes
  { action: FINDS, element: '#milestone-tickets', measured: 'the list drops 16 px, then 19 px more, then goes back up', removedBy: READING_KEEPS },
  { action: CLEARS, element: '#milestone-tickets', measured: 'the parts below move 4 px', removedBy: READING_KEEPS },
]

export const INTENDED_MOVES: readonly IntendedMove[] = [
  { action: FINDS, element: '#milestone-tickets', reason: 'a list changing because its matches changed' },
  { action: CLEARS, element: '#milestone-tickets', reason: 'a list changing because its matches changed' },
]

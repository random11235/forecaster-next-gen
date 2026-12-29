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
const REFUSALS_WAIT = "#641's ticket: refusals wait for the group"
const MESSAGE_PLACE = "#641's ticket: one message place for each Inputs section"
const HEADER_KEEPS = "#641's ticket: the header keeps its line's space"
const CAPACITY_IN_PLACE = "#641's ticket: Capacity opens in place"
const READING_KEEPS = "#641's ticket: the reading line keeps its space"
const LABELS_KEEP = "#641's ticket for its smaller moves: an Ambiguity label keeps its width"

const NAME_FIRST = "saves the milestone's name before its other fields"
const TICKETS_LAST = "saves tickets remaining, the milestone's last field"
const LOW_FIRST = "fills in Pace's Low before High"
const HIGH = "fills in Pace's High"
const CADENCE = 'saves the cadence'
const AMBIGUITY = 'chooses an ambiguity'
const GROWTH = 'saves a growth range, which its Ambiguity label shows'
const OPENS_CAPACITY = 'opens Capacity on the Milestone forecast'
const FOLDS_CAPACITY = 'folds Capacity'
const FINDS = "types in the Milestone step's find box"
const CLEARS = 'clears the find box'

export const KNOWN_MOVERS: readonly KnownMover[] = [
  // a refusal shows on the first of several fields, and goes once the rest are filled in
  { action: NAME_FIRST, element: '#milestone', measured: 'a refusal pushes the fields down 34 px, 52 px at 800', removedBy: REFUSALS_WAIT },
  { action: NAME_FIRST, element: '#cadence', measured: 'the refusal pushes the sections below down', removedBy: REFUSALS_WAIT },
  { action: NAME_FIRST, element: '#pace', measured: 'the refusal pushes the sections below down', removedBy: REFUSALS_WAIT },
  { action: LOW_FIRST, element: '#pace-range', measured: 'a refusal pushes the fields down 34 px, 52 px at 800', removedBy: REFUSALS_WAIT },
  { action: HIGH, element: '#pace-range', measured: 'the refusal goes and the fields go back up', removedBy: REFUSALS_WAIT },
  { action: HIGH, element: '#pace-counts', measured: 'the refusal and "Enter a pace range." go', removedBy: REFUSALS_WAIT },
  { action: HIGH, element: SCROLL, measured: 'the window scrolls as the page above shrinks', removedBy: REFUSALS_WAIT },
  // the header's line about the milestone appears, and "Saved" takes the refusal's place
  { action: TICKETS_LAST, element: 'body > main > header', measured: 'the header grows 31 px', removedBy: HEADER_KEEPS },
  { action: TICKETS_LAST, element: SCROLL, measured: 'the window scrolls as the header grows', removedBy: HEADER_KEEPS, widths: [800] },
  { action: TICKETS_LAST, element: '#milestone', measured: '"Saved" takes the refusal\'s place', removedBy: MESSAGE_PLACE },
  { action: TICKETS_LAST, element: '#cadence', measured: 'the header and the note push it down', removedBy: HEADER_KEEPS },
  { action: TICKETS_LAST, element: '#pace', measured: 'the header and the note push it down', removedBy: HEADER_KEEPS },
  { action: TICKETS_LAST, element: '#pace-counts', measured: '"Enter a pace range." adds 37 px', removedBy: MESSAGE_PLACE },
  { action: TICKETS_LAST, element: '#growth', measured: '"Enter a pace range." adds 37 px', removedBy: MESSAGE_PLACE },
  // "Saved" appears on the section saved, and goes from the last one saved
  { action: HIGH, element: '#cadence', measured: '"Saved" goes from Milestone', removedBy: MESSAGE_PLACE, widths: [1280] },
  { action: CADENCE, element: '#pace', measured: 'everything below drops 25 px as "Saved" appears', removedBy: MESSAGE_PLACE },
  { action: AMBIGUITY, element: '#pace', measured: '"Saved" goes from Cadence', removedBy: MESSAGE_PLACE },
  { action: GROWTH, element: SCROLL, measured: '"Saved" goes from Ambiguity', removedBy: MESSAGE_PLACE, widths: [1280] },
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

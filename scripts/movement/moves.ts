// What moved in a recording (recorder.ts): each element present when it started that went somewhere else on the page,
// told as the movement check reports it (spec #641): it moved and came back, moved in steps, or moved once.
import type { Recording } from './recorder.ts'

/** How an element moved: out and back to where it started, more than once without coming back, or once. */
export type Kind = 'returns' | 'steps' | 'once'

/** An element that moved, with each place it went to as its offset from where it started, in px. */
export interface Move {
  element: string
  kind: Kind
  offsets: [number, number][]
  /** The other elements that moved just the same way, beside it rather than inside it. */
  others: string[]
}

/** The name the window's own scroll is reported under, as it is recorded apart from the elements' places. */
export const WINDOW_SCROLL = 'the window’s scroll'

type Place = [number, number]

/** Each element's places, in the order it took them, from where it was in the first frame. */
function placesOf(recording: Recording): Map<string, Place[]> {
  const places = new Map<string, Place[]>()
  for (const [frame, key, x, y] of recording.changes) {
    if (x === null || y === null) continue
    const taken = places.get(key)
    if (!taken) {
      // an element that appears after the first frame was opened or added: not a mover
      if (frame === 0) places.set(key, [[x, y]])
      continue
    }
    const last = taken[taken.length - 1]
    if (last?.[0] !== x || last[1] !== y) taken.push([x, y])
  }
  const scrolls: Place[] = []
  for (const { scroll } of recording.frames) {
    const last = scrolls[scrolls.length - 1]
    if (last?.[0] !== scroll[0] || last[1] !== scroll[1]) scrolls.push(scroll)
  }
  places.set(WINDOW_SCROLL, scrolls)
  return places
}

/** How an element that took `places` moved, with its offsets from the first; none when it stayed. */
function moveOf(element: string, places: Place[]): Move | undefined {
  const [start, ...rest] = places
  if (!start || rest.length === 0) return undefined
  const offsets = rest.map(([x, y]): Place => [x - start[0], y - start[1]])
  const end = offsets[offsets.length - 1]
  if (end?.[0] === 0 && end[1] === 0) return { element, kind: 'returns', offsets: offsets.slice(0, -1), others: [] }
  return { element, kind: offsets.length === 1 ? 'once' : 'steps', offsets, others: [] }
}

/**
 * The moves in `recording`. Elements that moved the same way are one move, named by the first on the page, with the
 * others beside it listed and those inside one of them left out, as they only went with it.
 */
export function movesIn(recording: Recording): Move[] {
  const order = [WINDOW_SCROLL, ...recording.order]
  const moved = new Map<string, Move>()
  for (const [element, places] of placesOf(recording)) {
    const move = moveOf(element, places)
    if (move) moved.set(element, move)
  }
  const ways = new Map<string, Move>()
  for (const element of order) {
    const move = moved.get(element)
    if (!move) continue
    const way = `${move.kind} ${JSON.stringify(move.offsets)}`
    const parent = moved.get(recording.parents[element] ?? '')
    if (parent && `${parent.kind} ${JSON.stringify(parent.offsets)}` === way) continue
    const first = ways.get(way)
    if (first) first.others.push(element)
    else ways.set(way, move)
  }
  return [...ways.values()]
}

/** An offset as words: "25 px down", "16 px right", "3 px left and 4 px up". */
function offsetInWords([x, y]: Place): string {
  const parts = [x > 0 ? `${x} px right` : x < 0 ? `${-x} px left` : '', y > 0 ? `${y} px down` : y < 0 ? `${-y} px up` : '']
  return parts.filter(Boolean).join(' and ')
}

/** A move as words: where it went in turn, and "then back" if it came back. */
export function describeMove({ kind, offsets }: Move): string {
  const went = offsets.map(offsetInWords).join(', then ')
  return `moves ${went}${kind === 'returns' ? ', then back' : ''}`
}

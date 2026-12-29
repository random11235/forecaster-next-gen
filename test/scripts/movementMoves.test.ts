import { describe, expect, test } from 'vitest'
import { describeMove, movesIn, WINDOW_SCROLL, type Move } from '../../scripts/movement/moves.ts'
import type { Recording } from '../../scripts/movement/recorder.ts'

/** An element's place in a frame: `[x, y]`, a bare `y` at x 0, or null while it is gone. */
type At = [number, number] | number | null

/** A recording with each element's place in each frame, and the window's scroll in each, `scrolls`, down the page. */
function recorded(places: Record<string, At[]>, scrolls: number[] = []): Recording {
  const keys = Object.keys(places)
  const count = Math.max(...keys.map((key) => places[key]?.length ?? 0), scrolls.length)
  const recording: Recording = { frames: [], changes: [], parents: {}, order: keys }
  const last = new Map<string, string>()
  for (let index = 0; index < count; index += 1) {
    recording.frames.push({ t: index * 16, scroll: [0, scrolls[index] ?? 0], load: 0 })
    for (const key of keys) {
      const at = places[key]?.[index] ?? null
      const place = typeof at === 'number' ? [0, at] : at
      if (last.get(key) === JSON.stringify(place) || (place === null && !last.has(key))) continue
      recording.changes.push([index, key, place?.[0] ?? null, place?.[1] ?? null])
      last.set(key, JSON.stringify(place))
    }
  }
  for (const key of keys) recording.parents[key] = key.includes(' > ') ? key.slice(0, key.lastIndexOf(' > ')) : 'body'
  return recording
}

/** The one move in a recording of `places`. */
function onlyMove(places: Record<string, At[]>): Move {
  const moves = movesIn(recorded(places))
  if (moves.length !== 1 || !moves[0]) throw new Error(`expected one move, got ${JSON.stringify(moves)}`)
  return moves[0]
}

describe('the moves in a recording', () => {
  test('elements that stay where they are, or appear, or go, move not at all', () => {
    expect(movesIn(recorded({ still: [10, 10, 10], added: [null, 50, 50], gone: [90, null, null] }))).toEqual([])
  })

  test('an element that drops and comes back moves and returns, its offset given', () => {
    const move = onlyMove({ field: [100, 125, 125, 100] })
    expect(move).toMatchObject({
      element: 'field',
      kind: 'returns',
      offsets: [
        [0, 25],
        [0, 0],
      ],
    })
    expect(describeMove(move)).toBe('moves 25 px down, then back')
  })

  test('an element that goes back to the start on its way moves and returns', () => {
    const move = onlyMove({ field: [100, 125, 100, 125] })
    expect(move.kind).toBe('returns')
    expect(describeMove(move)).toBe('moves 25 px down, then back, then 25 px down')
  })

  test('an element that moves twice without coming back moves in steps', () => {
    const move = onlyMove({ list: [100, 116, 135] })
    expect(move.kind).toBe('steps')
    expect(describeMove(move)).toBe('moves 16 px down, then 35 px down')
  })

  test('an element that moves once sideways moves once, named as such', () => {
    const move = onlyMove({
      label: [
        [200, 10],
        [216, 10],
      ],
    })
    expect(move.kind).toBe('once')
    expect(describeMove(move)).toBe('moves 16 px right')
  })

  test('an element gone for a page load and back in the same place has not moved', () => {
    expect(movesIn(recorded({ summary: [300, null, null, 300] }))).toEqual([])
  })

  test('elements moving the same way are one move, named by the first, its children left out', () => {
    const moves = movesIn(
      recorded({
        'body > a': [10, 10],
        'body > b': [40, 65],
        'body > b > i': [
          [5, 40],
          [5, 65],
        ],
        'body > c': [80, 105],
      }),
    )
    expect(moves).toEqual([{ element: 'body > b', kind: 'once', offsets: [[0, 25]], others: ['body > c'] }])
  })

  test("the window's scroll is recorded apart from where elements sit on the page", () => {
    const moves = movesIn(recorded({ text: [600, 600] }, [0, 300]))
    expect(moves).toEqual([{ element: WINDOW_SCROLL, kind: 'once', offsets: [[0, 300]], others: [] }])
  })
})

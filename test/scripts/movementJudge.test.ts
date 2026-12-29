import { describe, expect, test } from 'vitest'
import { judge, type Walked } from '../../scripts/movement/judge.ts'
import type { IntendedMove } from '../../scripts/movement/movers.ts'
import { EVERY_ELEMENT, type Move } from '../../scripts/movement/moves.ts'

const SAVES = 'saves the cadence'
const drop: Move = { element: '#pace', kind: 'once', offsets: [[0, 25]], others: ['#growth'] }
const walked = (moves: Move[], width = 1280): Walked => ({ run: { build: 'localApp', width }, action: SAVES, moves })

describe('the movement check, judging what each action moved', () => {
  test('a move with no listed cause fails, naming the build, width, action, element and distance', () => {
    const { failures } = judge([walked([drop])], [])
    expect(failures).toEqual(['local app at 1280 px: saves the cadence: #pace (and 1 more) moves with no intended cause: moves 25 px down'])
  })

  test('a move that comes back fails as moving and returning, even where a single move is intended', () => {
    const bounce: Move = {
      element: '#pace',
      kind: 'returns',
      offsets: [
        [0, 34],
        [0, 0],
      ],
      others: [],
    }
    const intended: IntendedMove = { action: SAVES, element: '#pace', reason: 'a list changing because its matches changed' }
    expect(judge([walked([bounce])], [intended]).failures).toEqual([
      'local app at 1280 px: saves the cadence: #pace moves and returns: moves 34 px down, then back',
    ])
  })

  test('a single move listed as intended passes, the report giving its reason', () => {
    const intended: IntendedMove = { action: SAVES, element: '#pace', reason: 'an entry added' }
    const { failures, lines } = judge([walked([drop])], [intended])
    expect(failures).toEqual([])
    expect(lines).toContain('  intended: #pace (and 1 more) moves 25 px down: an entry added')
  })

  test('an intended move for every element passes each single move the action makes, but not a move that returns', () => {
    const everything: IntendedMove = { action: SAVES, element: EVERY_ELEMENT, reason: 'a page load opening a section' }
    const bounce: Move = {
      element: '#cadence',
      kind: 'returns',
      offsets: [
        [0, 4],
        [0, 0],
      ],
      others: [],
    }
    expect(judge([walked([drop, bounce])], [everything]).failures).toEqual([
      'local app at 1280 px: saves the cadence: #cadence moves and returns: moves 4 px down, then back',
    ])
  })

  test("an intended move names whole steps of a key: #pace doesn't cover #pace-counts", () => {
    const counts: Move = { ...drop, element: '#pace-counts', others: [] }
    const intended: IntendedMove = { action: SAVES, element: '#pace', reason: 'an entry added' }
    expect(judge([walked([counts])], [intended]).failures).toHaveLength(1)
  })

  test('an intended move listed at one width is not allowed at the other', () => {
    const intended: IntendedMove = { action: SAVES, element: '#pace', reason: 'an entry added', widths: [800] }
    expect(judge([walked([drop], 800)], [intended]).failures).toEqual([])
    expect(judge([walked([drop], 1280)], [intended]).failures).toHaveLength(1)
  })
})

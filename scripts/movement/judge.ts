// The movement check's verdict (spec #641): what each action moved, on each build and width, against the intended moves
// (movers.ts). A move fails unless it is a single move that is intended.
import type { Build } from './actions.ts'
import { describeMove, EVERY_ELEMENT, type Kind, type Move } from './moves.ts'
import type { IntendedMove } from './movers.ts'

export interface Run {
  build: Build
  width: number
}

/** What one action moved on one run. */
export interface Walked {
  run: Run
  action: string
  moves: Move[]
}

/** The failures, each naming the run, action, element and distance, and a report of every move and why it passed. */
export interface Verdict {
  failures: string[]
  lines: string[]
}

const BUILD_NAMES: Record<Build, string> = { localApp: 'local app', webBuild: 'web build' }

const KIND_NAMES: Record<Kind, string> = {
  returns: 'moves and returns',
  steps: 'moves in steps',
  once: 'moves with no intended cause',
}

/** Whether `mover` is listed for `action` on `run`. */
const listedFor = (mover: IntendedMove, run: Run, action: string): boolean =>
  mover.action === action && (!mover.builds || mover.builds.includes(run.build)) && (!mover.widths || mover.widths.includes(run.width))

/**
 * Whether `move` is `mover`'s: the element named, or one moving the same way beside it, is the one `mover` names or
 * inside it; any move is, for `EVERY_ELEMENT`.
 */
const isOf = (move: Move, mover: IntendedMove): boolean =>
  mover.element === EVERY_ELEMENT || [move.element, ...move.others].some((element) => element === mover.element || element.startsWith(`${mover.element} `))

/** The element a move is named by, with how many more moved just the same way. */
const named = ({ element, others }: Move): string => (others.length > 0 ? `${element} (and ${others.length} more)` : element)

export function judge(walked: readonly Walked[], intended: readonly IntendedMove[]): Verdict {
  const failures: string[] = []
  const lines: string[] = []
  for (const { run, action, moves } of walked) {
    const where = `${BUILD_NAMES[run.build]} at ${run.width} px: ${action}`
    lines.push(`${where}${moves.length === 0 ? ': nothing moves' : ''}`)
    for (const move of moves) {
      const meant = move.kind === 'once' && intended.find((mover) => listedFor(mover, run, action) && isOf(move, mover))
      if (meant) lines.push(`  intended: ${named(move)} ${describeMove(move)}: ${meant.reason}`)
      else failures.push(`${where}: ${named(move)} ${KIND_NAMES[move.kind]}: ${describeMove(move)}`)
    }
  }
  return { failures, lines }
}

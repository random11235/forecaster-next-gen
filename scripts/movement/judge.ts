// The movement check's verdict (spec #641): what each action moved, on each build and width, against the known movers
// and the intended moves (movers.ts). A move fails unless it is a known mover, or a single move that is intended; a
// known mover that no longer moves fails too, so each fix takes its own entries off the list.
import type { Build } from './actions.ts'
import { describeMove, type Kind, type Move } from './moves.ts'
import type { IntendedMove, KnownMover, Mover } from './movers.ts'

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

/** A mover's element that is every element, and the window's scroll: anything the action moves, so long as it moves once. */
export const EVERY_ELEMENT = '*'

const BUILD_NAMES: Record<Build, string> = { localApp: 'local app', webBuild: 'web build' }

const KIND_NAMES: Record<Kind, string> = {
  returns: 'moves and returns',
  steps: 'moves in steps',
  once: 'moves with no intended cause',
}

/** Whether `mover` is listed for `action` on `run`. */
const listedFor = (mover: Mover, run: Run, action: string): boolean =>
  mover.action === action && (!mover.builds || mover.builds.includes(run.build)) && (!mover.widths || mover.widths.includes(run.width))

/**
 * Whether `move` is `mover`'s: the element named, or one moving the same way beside it, is the one `mover` names or
 * inside it; any move is, for `EVERY_ELEMENT`.
 */
const isOf = (move: Move, mover: Mover): boolean =>
  mover.element === EVERY_ELEMENT || [move.element, ...move.others].some((element) => element === mover.element || element.startsWith(`${mover.element} `))

/** The element a move is named by, with how many more moved just the same way. */
const named = ({ element, others }: Move): string => (others.length > 0 ? `${element} (and ${others.length} more)` : element)

export function judge(walked: readonly Walked[], known: readonly KnownMover[], intended: readonly IntendedMove[]): Verdict {
  const failures: string[] = []
  const lines: string[] = []
  for (const { run, action, moves } of walked) {
    const where = `${BUILD_NAMES[run.build]} at ${run.width} px: ${action}`
    lines.push(`${where}${moves.length === 0 ? ': nothing moves' : ''}`)
    const knownHere = known.filter((mover) => listedFor(mover, run, action))
    // a known mover whose only moves left pass as intended has stopped moving as it was listed for
    const stillKnown = new Set<KnownMover>()
    for (const move of moves) {
      const meant = move.kind === 'once' && intended.find((mover) => listedFor(mover, run, action) && isOf(move, mover))
      const knownAs = knownHere.find((mover) => isOf(move, mover))
      if (meant) lines.push(`  intended: ${named(move)} ${describeMove(move)}: ${meant.reason}`)
      else if (knownAs) {
        lines.push(`  known: ${named(move)} ${describeMove(move)}, until ${knownAs.removedBy}`)
        for (const mover of knownHere) if (isOf(move, mover)) stillKnown.add(mover)
      } else failures.push(`${where}: ${named(move)} ${KIND_NAMES[move.kind]}: ${describeMove(move)}`)
    }
    for (const mover of knownHere) {
      if (!stillKnown.has(mover)) failures.push(`${where}: ${mover.element} no longer moves (${mover.measured}): take it off the known movers`)
    }
  }
  return { failures, lines }
}

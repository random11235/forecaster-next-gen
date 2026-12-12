import type { SideBySide } from './periodCounts.js'

// The reads side by side as periods, each labelled once: the milestone's own count, before its start date or not
// read, beside comparable work's. The graphs that pair them only render these labels.

/**
 * The milestone's own finished tickets in a period: `counted` as its pace; `beforeStart`, finished before its start
 * date, so not its pace; or `notRead`, a period its query's read doesn't reach, which has no count. A period both
 * before the start date and not read is not read.
 */
export type OwnCount = { kind: 'counted'; count: number } | { kind: 'beforeStart'; count: number } | { kind: 'notRead' }

/** One period, paired: the milestone's own finished tickets beside comparable work's, if it has a query. */
export interface PairedPeriod {
  /** The period's first day. */
  start: string
  /** None while the milestone query's read is incomplete. */
  own?: OwnCount
  /** None with no comparable-work query, or no complete read of it. */
  comparableWork?: number
  /** The EM skipped it: the pace window reaches back past it, and it shows as a gap. */
  skipped?: true
}

/** Every period the reads side by side lay out, oldest first, each labelled (`OwnCount`). */
export function pairedPeriods(sides: SideBySide): PairedPeriod[] {
  const { milestone, comparableWork, beforeStart, unread } = sides
  // the read pace comes from lays out the periods; both reads are laid the same
  const laid = sides.from === 'milestone' ? sides.milestone : sides.comparableWork
  return laid.starts.map((start, at) => ({
    start,
    ...(milestone && { own: ownCount(milestone.counts[at]!, at < unread, at < beforeStart) }),
    ...(comparableWork && { comparableWork: comparableWork.counts[at]! }),
  }))
}

function ownCount(count: number, unread: boolean, beforeStart: boolean): OwnCount {
  if (unread) return { kind: 'notRead' }
  return { kind: beforeStart ? 'beforeStart' : 'counted', count }
}

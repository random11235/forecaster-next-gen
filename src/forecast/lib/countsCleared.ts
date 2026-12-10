import type { MilestoneInputs } from '../../model/milestoneInputs.js'

/** Typed counts a new cadence cleared (ADR 0007): how many there were, and the cadence, in days, they were typed at. */
export interface CountsCleared {
  counts: number
  typedAtDays: number
}

/** What saving `after` over `before` cleared of the typed counts: none unless a new cadence cleared some. */
export function countsClearedBy(before: MilestoneInputs | undefined, after: MilestoneInputs | undefined): CountsCleared | undefined {
  if (!before || !after || before.cadenceDays === after.cadenceDays || before.paceCounts.length === 0) return undefined
  return { counts: before.paceCounts.length, typedAtDays: before.cadenceDays }
}

/**
 * The notice beside the cadence saying the typed counts were cleared and why: while they still are, at a cadence other
 * than the one they were typed at. It offers the connected `tracker` to follow, or with none the range.
 */
export function countsClearedNotice(cleared: CountsCleared | undefined, inputs: MilestoneInputs | undefined, tracker: string | undefined): string | undefined {
  if (!cleared || !inputs || cleared.counts < 1 || inputs.paceCounts.length > 0 || inputs.cadenceDays === cleared.typedAtDays) return undefined
  const { counts, typedAtDays } = cleared
  const typed =
    counts === 1
      ? `1 was a count of ${typedAtDays === 7 ? 'a week' : `a ${typedAtDays}-day period`}`
      : `${counts} were counts of ${typedAtDays === 7 ? 'weeks' : `${typedAtDays}-day periods`}`
  const now = inputs.cadenceDays
  const retype = `Type counts of ${now === 7 ? 'weeks' : `${now}-day sprints`}, or ${tracker ? `follow ${tracker}` : 'switch pace to the range'}.`
  return `Typed counts cleared: ${typed}, and the cadence is now ${now} ${now === 1 ? 'day' : 'days'}. ${retype}`
}

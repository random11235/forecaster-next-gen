// The check between the triage agent's plan and any write (#363, part of #359; ADR 0006). The agent holds no token and
// returns a plan for a batch of issues; this module, which does no I/O, refuses the plan whole, naming every reason, or
// turns it into the writes the apply job performs, in order. The apply job runs it (factory/triageCheck.ts).
//
// A duplicate is closed onto the oldest issue it duplicates, which survives: its labels follow its survivor's, and it
// gets no state of its own. Only an issue the plan makes `ready-for-agent` is dispatched to the factory's build, and it
// gets the config's trigger label (factory/factoryConfig.ts); no write adds the in-progress label, which only the build
// adds.

import type { FactoryConfig } from './factoryConfig.ts'
import { DECISION_MARK } from './factoryTrust.ts'

/** The category roles a triaged issue carries one of (`.claude/skills/triage/SKILL.md`). */
export const CATEGORIES = ['bug', 'enhancement'] as const
export type Category = (typeof CATEGORIES)[number]

/**
 * The states the agent may give an issue: `already-implemented` becomes `wontfix` and a close. A rejection, or anything
 * the agent isn't sure of, is `ready-for-human` (ADR 0006), so `wontfix` itself isn't one.
 */
export const STATES = ['needs-info', 'ready-for-agent', 'ready-for-human', 'already-implemented'] as const
export type State = (typeof STATES)[number]

/**
 * The heading a `ready-for-human` comment opens with: its Owner action block, which says what the owner must do
 * (docs/agents/triage-labels.md, Owner action, defines it, and factory/test/triagePrompt.test.ts pins that it does).
 */
export const OWNER_ACTION_HEADING = '## Owner action'

/**
 * One issue of the agent's plan. A duplicate names the issue it duplicates in `duplicate_of`; its category and state, if
 * it gives them, must be known, but its labels are its survivor's.
 */
export type PlannedIssue =
  | { number: number; category: Category; state: State; comment: string; duplicate_of?: undefined }
  | { number: number; category?: Category; state?: State; comment: string; duplicate_of: number }

/** The agent's plan: an entry for each issue of the batch, once. */
export type TriagePlan = { issues: readonly PlannedIssue[] }

/**
 * The config's values the check reads: the marks the agent's text may not hold, the brief mark that opens the comment
 * of an issue made `ready-for-agent` or `ready-for-human`, `/triage`'s AI disclaimer, which opens every comment after
 * any hidden mark, and the trigger label `ready-for-agent` sets.
 */
export type TriageConfig = Pick<FactoryConfig, 'mark' | 'briefMark' | 'triggerLabel' | 'triageDisclaimer'>

/** A state label the apply job sets, replacing the issue's last one: a state's own name, `wontfix`, or the trigger label. */
export type StateLabel = string

/** A state's label: `already-implemented`'s is `wontfix`, `ready-for-agent`'s the trigger label, and any other its own name. */
export const stateLabel = (state: State, config: Pick<FactoryConfig, 'triggerLabel'>): StateLabel =>
  state === 'already-implemented' ? 'wontfix' : state === 'ready-for-agent' ? config.triggerLabel : state

export type Write =
  | { kind: 'comment'; issue: number; body: string }
  | { kind: 'labels'; issue: number; category: Category; state: StateLabel }
  | { kind: 'close-as-duplicate'; issue: number; of: number }
  | { kind: 'close-as-implemented'; issue: number }
  | { kind: 'dispatch'; issue: number }

export type Checked = { accepted: false; reasons: readonly string[] } | { accepted: true; writes: readonly Write[] }

/**
 * The plan for a batch, the batch's issue numbers oldest first, refused with every reason or accepted as its writes:
 * surviving issues before their duplicates, each in the batch's order, and each issue's comment, then its labels, then
 * its close or its dispatch.
 */
export function checkPlan(batch: readonly number[], plan: unknown, config: TriageConfig): Checked {
  if (!isRecord(plan) || !Array.isArray(plan.issues)) return refused(['the plan is not an object with a list of issues'])
  const marks = [config.briefMark, config.mark, DECISION_MARK]
  const checked = plan.issues.map((entry: unknown, index) => checkEntry(entry, index, marks))
  const reasons = [
    ...batchProblems(batch),
    ...checked.flatMap(({ problems }) => problems),
    ...planBatchProblems(batch, checked),
    ...duplicateProblems(batch, checked),
  ]
  if (reasons.length > 0) return refused(reasons)

  const byNumber = new Map(checked.flatMap(({ issue }) => (issue ? [[issue.number, issue] as const] : [])))
  const ordered = batch.flatMap((number) => byNumber.get(number) ?? [])
  const survivors = ordered.filter((entry) => entry.duplicate_of === undefined)
  const duplicates = ordered.filter((entry) => entry.duplicate_of !== undefined)
  return { accepted: true, writes: [...survivors, ...duplicates].flatMap((entry) => writesFor(entry, byNumber, config)) }
}

const refused = (reasons: readonly string[]): Checked => ({ accepted: false, reasons })

function writesFor(entry: PlannedIssue, byNumber: ReadonlyMap<number, PlannedIssue>, config: TriageConfig): Write[] {
  // The brief mark opens the comment, as factory/factoryTrust.ts's triageBrief reads it; hidden, it leaves the disclaimer first
  const commentBody = (comment: string, brief: boolean): string => [...(brief ? [config.briefMark] : []), config.triageDisclaimer, comment.trim()].join('\n\n')
  const issue = entry.number
  if (entry.duplicate_of !== undefined) {
    const survivor = byNumber.get(entry.duplicate_of)
    if (survivor?.duplicate_of !== undefined || !survivor) throw new Error(`#${issue}'s survivor wasn't checked`)
    return [
      { kind: 'comment', issue, body: `${commentBody(entry.comment, false)}\n\nDuplicate of #${survivor.number}` },
      { kind: 'labels', issue, category: survivor.category, state: stateLabel(survivor.state, config) },
      { kind: 'close-as-duplicate', issue, of: survivor.number },
    ]
  }
  const brief = entry.state === 'ready-for-agent' || entry.state === 'ready-for-human'
  const writes: Write[] = [
    { kind: 'comment', issue, body: commentBody(entry.comment, brief) },
    { kind: 'labels', issue, category: entry.category, state: stateLabel(entry.state, config) },
  ]
  if (entry.state === 'already-implemented') writes.push({ kind: 'close-as-implemented', issue })
  if (entry.state === 'ready-for-agent') writes.push({ kind: 'dispatch', issue })
  return writes
}

/**
 * One entry of the plan as far as it could be read: its number and `duplicate_of` when they are issue numbers, so the
 * batch and duplicate checks still name its other faults, and the entry itself only when it has none. A JSON `null`
 * reads as a field left out.
 */
type CheckedEntry = { number?: number; duplicateOf?: number; issue?: PlannedIssue; problems: readonly string[] }

function checkEntry(entry: unknown, index: number, marks: readonly string[]): CheckedEntry {
  const at = `issue ${index + 1} of the plan`
  if (!isRecord(entry)) return { problems: [`${at} is not an object`] }
  const field = (key: string): unknown => entry[key] ?? undefined
  const [number, category, state, comment, duplicateOf] = ['number', 'category', 'state', 'comment', 'duplicate_of'].map(field)
  const duplicate = duplicateOf !== undefined
  const problems: string[] = []
  if (!isIssueNumber(number)) problems.push(`${at} has no issue number: ${show(number)}`)
  if (duplicate && !isIssueNumber(duplicateOf)) problems.push(`${at} has a duplicate_of that is no issue number: ${show(duplicateOf)}`)
  if (!(duplicate && category === undefined) && !isOneOf(CATEGORIES, category)) problems.push(`${at} has an unknown category: ${show(category)}`)
  if (!(duplicate && state === undefined) && !isOneOf(STATES, state)) problems.push(`${at} has an unknown state: ${show(state)}`)
  if (typeof comment !== 'string' || comment.trim() === '') problems.push(`${at} has an empty comment`)
  else if (marks.some((mark) => comment.includes(mark))) problems.push(`${at} has a comment holding a mark only the check adds`)
  else if (!duplicate && state === 'ready-for-human' && !comment.trimStart().startsWith(`${OWNER_ACTION_HEADING}\n`))
    problems.push(`${at} is ready-for-human, but its comment doesn't open with \`${OWNER_ACTION_HEADING}\``)
  const read: CheckedEntry = { problems, ...(isIssueNumber(number) && { number }), ...(isIssueNumber(duplicateOf) && { duplicateOf }) }
  if (problems.length > 0) return read
  const issue = { number, category, state, comment, ...(duplicate && { duplicate_of: duplicateOf }) } as PlannedIssue
  return { ...read, issue }
}

/** The batch itself: issue numbers, each once. */
function batchProblems(batch: readonly number[]): string[] {
  const bad = batch.filter((number) => !isIssueNumber(number)).map((number) => `the batch holds ${show(number)}, which is no issue number`)
  const twice = [...new Set(batch.filter((number, index) => batch.indexOf(number) !== index))]
  return [...bad, ...twice.map((number) => `the batch lists #${number} more than once`)]
}

/** Each issue of the batch, and only those, listed once. */
function planBatchProblems(batch: readonly number[], entries: readonly CheckedEntry[]): string[] {
  const inBatch = new Set(batch)
  const counts = new Map<number, number>()
  for (const { number } of entries) if (number !== undefined) counts.set(number, (counts.get(number) ?? 0) + 1)
  return [
    ...batch.filter((number) => !counts.has(number)).map((number) => `#${number} of the batch is missing from the plan`),
    ...[...counts.keys()].filter((number) => !inBatch.has(number)).map((number) => `#${number} is in the plan but not the batch`),
    ...[...counts].filter(([, count]) => count > 1).map(([number, count]) => `#${number} is in the plan ${count} times`),
  ]
}

/** Each duplicate onto an older issue of the batch that is no duplicate itself, so the oldest survives. */
function duplicateProblems(batch: readonly number[], entries: readonly CheckedEntry[]): string[] {
  const age = new Map(batch.map((number, index) => [number, index]))
  const duplicates = new Set(entries.flatMap(({ number, duplicateOf }) => (number !== undefined && duplicateOf !== undefined ? [number] : [])))
  return entries.flatMap(({ number, duplicateOf: of }) => {
    if (number === undefined || of === undefined) return []
    const ofAge = age.get(of)
    const numberAge = age.get(number)
    if (ofAge === undefined) return [`#${number} is a duplicate of #${of}, which is not in the batch`]
    if (of === number) return [`#${number} is a duplicate of itself`]
    if (duplicates.has(of)) return [`#${number} is a duplicate of #${of}, which is a duplicate itself`]
    if (numberAge !== undefined && ofAge > numberAge) return [`#${number} is a duplicate of #${of}, which is newer, but the oldest must survive`]
    return []
  })
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

const isIssueNumber = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) > 0

const isOneOf = <T extends string>(values: readonly T[], value: unknown): value is T => values.some((each) => each === value)

const show = (value: unknown): string => (value === undefined ? 'none' : JSON.stringify(value))

import type { Choice, Failure } from '../../connectors/connector.js'
import type { Connection } from '../../model/connection.js'
import type { MilestoneInputs } from '../../model/milestoneInputs.js'
import type { SavedRead } from '../../model/savedRead.js'
import type { Storage } from '../../storage/storage.js'
import { periodName, type PeriodName } from './cadence.js'
import { teamConnection, withTeamQueries, type Connecting } from './connection.js'
import type { ChoiceList } from './choiceLists.js'
import {
  calendarDayIn,
  milestoneOwnWindow,
  paceOf,
  periodStartOn,
  savedPaceReads,
  type DatedCounts,
  type PaceClock,
  type ReadClock,
  type TrackerWindow,
} from './pace.js'
import { completeRead, readQuery, ticketsRemaining, weeksRead } from './queryRead.js'
import { medianOf, paceVersusMilestoneOwn, type PaceVersus } from './paceVersusOwn.js'
import { trackerOf } from './trackers.js'

/**
 * Candidates for comparable work (#205): the Comparable work step's choices, each read on demand, so a repo with
 * hundreds of labels and epics doesn't spend the tracker's rate limit. The step lists them without data; a candidate
 * is read when the EM opens it, or narrows the list to a few by typing, and its read lasts for the opening of the step.
 */

/** The most candidates the EM's typing narrows the list to that are read at once. */
export const FEW_CANDIDATES = 5

/** A candidate's read: what the EM weighs it by, counted over its pace window, as comparable work's would be. */
export interface CandidateRead {
  /** Its finished tickets in each period of its pace window, oldest first. */
  strip: DatedCounts
  /** Its median finished a period, over the strip. */
  median: number
  /** How that median compares with the milestone's own. */
  versus: PaceVersus
  /** Its tickets finished in its pace window. */
  finished: number
  /** How many weeks back the read counts finished tickets: the fixed reach every query is read over (`readQuery`). */
  weeks: number
  /** Of those, how many comparable work's read doesn't already count; none until comparable work is read. */
  adds?: number
  /** The calendar day it last finished one, in the EM's time zone; none when it finished none. */
  lastFinished?: string
  /** Its open tickets now. */
  open: number
}

/** A candidate for comparable work: its choice, whether it is the milestone itself, and its read or why it failed. */
export type Candidate = { choice: Choice; thisMilestone: boolean } & ({ read: CandidateRead } | { failure: string })

/**
 * Which group a candidate falls in: slower than the milestone, about the same, or faster; when the milestone has too
 * few periods of its own to compare, by median; then nothing finished; then those whose read failed.
 */
export type CandidateGroupKind = 'slower' | 'aboutTheSame' | 'faster' | 'byMedian' | 'nothingFinished' | 'readFailed'

/** One group, its candidates slowest first. */
export interface CandidateGroup {
  group: CandidateGroupKind
  candidates: Candidate[]
}

/** The candidates read so far in an opening, grouped; groups with none are left out. */
export interface Candidates {
  /** The milestone's own median a period since its start date; none when it has too few periods to compare. */
  milestoneOwn?: number
  groups: CandidateGroup[]
  /** What each strip counts by: the milestone's cadence, a week before it has one. */
  period: PeriodName
}

/** One opening of the Comparable work step's candidates, which reads each at most once. */
export interface CandidateOpening {
  /** Reads those of `choices` not yet read in this opening, and gives every candidate read in it, grouped. */
  read(choices: readonly Choice[]): Promise<Candidates>
}

/**
 * Seam B: opens the team's candidates for comparable work, reading none yet. Each is read once in the opening through
 * the same store every query is read into (`readQuery`), over the same fixed reach, from its last finished ticket once
 * it has ended, so a candidate shows what it would as comparable work. Its periods are laid on the milestone's cadence
 * from its start date (from today before it has one).
 */
export function openCandidates(connecting: Connecting, storage: Pick<Storage, 'milestoneInputs'>, teamId: string, at: ReadClock): CandidateOpening {
  // the milestone's and comparable work's queries as setup's steps hold them
  const current = withTeamQueries(connecting, 'current')
  const saved = savedPaceReads(current, teamId)
  const read = new Map<string, Promise<Candidate>>()
  let connected: ReturnType<typeof teamConnection> | undefined
  const inputs = storage.milestoneInputs(teamId)
  const laid = { startDate: inputs?.startDate, cadence: inputs?.cadenceDays ?? 7, paceWindow: inputs?.paceWindow ?? NO_PACE_WINDOW }
  const { sideBySide: own } = paceOf({ reads: { saved }, ...laid, today: at.today, timeZone: at.timeZone })
  // the milestone's own over its own pace window, as its pace would be
  const ownCounts = (own && milestoneOwnWindow(own, laid.paceWindow.skippedPeriods)?.window.counts) ?? []
  const milestoneQuery = saved.milestone?.query
  const picked = finishedIds(saved.comparableWork?.latest)
  const candidate = async (choice: Choice): Promise<Candidate> => {
    const marked = { choice, thisMilestone: choice.query === milestoneQuery }
    const team = await (connected ??= teamConnection(connecting, teamId))
    if (!team) return { ...marked, failure: NOT_CONNECTED }
    if (team.connector === 'keychainFailed') return { ...marked, failure: KEYCHAIN_FAILED }
    const result = await readQuery(team.connector, current.reads, { teamId, query: choice.query, readAt: at.readAt })
    if (!result.ok) return { ...marked, failure: failureOf(team.connection, result) }
    if (result.read.incomplete) return { ...marked, failure: `${trackerOf(team.connection).name} gave only part of what it matches, so it isn’t counted.` }
    return { ...marked, read: candidateRead(result.read, ownCounts, picked, laid, at) }
  }
  return {
    async read(choices) {
      for (const choice of choices) if (!read.has(choice.query)) read.set(choice.query, candidate(choice))
      return grouped(await Promise.all(read.values()), ownCounts, periodName(laid.cadence))
    },
  }
}

/**
 * The choices the EM's typing (`find`) narrows the step's lists to, when they are a few (`FEW_CANDIDATES` or fewer):
 * those to read. None while nothing is typed, or more than a few are left.
 */
export function narrowedToAFew(lists: readonly ChoiceList[], find: string): Choice[] {
  const choices = lists.flatMap((list) => list.choices)
  return find.trim() === '' || choices.length > FEW_CANDIDATES ? [] : choices
}

const NOT_CONNECTED = 'The team isn’t connected to a tracker, so it can’t be read.'

const KEYCHAIN_FAILED = 'This computer’s keychain couldn’t give the token, so it can’t be read. Check it’s unlocked, then open it again.'

/** Why a candidate's read failed, worded for the step. */
function failureOf(connection: Connection, failure: Failure): string {
  const tracker = trackerOf(connection)
  switch (failure.failure) {
    case 'invalidQuery':
      return `${tracker.name} rejected its query: ${failure.message}`
    case 'outOfScope':
      return tracker.outOfScope(connection)
    case 'unavailable':
      return `${tracker.name} couldn’t read it just now. Open it again in a few minutes.`
    case 'notFound':
    case 'unauthorised':
      return `${tracker.name} refused to read it. Check the connection.`
  }
}

/** The finished tickets' ids in the saved read, when it is complete. */
function finishedIds(read: SavedRead | undefined): Set<string> | undefined {
  const complete = completeRead(read)
  return complete && new Set(complete.tickets.filter((ticket) => ticket.finishedAt !== undefined).map((ticket) => ticket.id))
}

/** The pace window of a milestone without one yet: nothing skipped. */
const NO_PACE_WINDOW: MilestoneInputs['paceWindow'] = { action: undefined, skippedPeriods: [] }

/**
 * A candidate's read, counted over its pace window as comparable work's would be (`paceOf`): from its first finished
 * ticket, to its last once it has ended, passing over the milestone's skipped periods.
 */
function candidateRead(
  read: SavedRead,
  ownCounts: readonly number[],
  picked: Set<string> | undefined,
  laid: { startDate: string | undefined; cadence: number; paceWindow: MilestoneInputs['paceWindow'] },
  clock: PaceClock,
): CandidateRead {
  const { window } = paceOf({ reads: { candidate: read }, ...laid, ...clock })
  const strip = window?.window ?? { counts: [], starts: [] }
  const median = strip.counts.length === 0 ? 0 : medianOf(strip.counts)
  const dayOf = calendarDayIn(clock.timeZone)
  const finished = read.tickets.flatMap(({ id, finishedAt }) => (finishedAt === undefined ? [] : [{ id, day: dayOf(finishedAt) }]))
  const inWindow = finished.filter(
    ({ day }) => window !== undefined && counted(window, periodStartOn(day, { startDate: laid.startDate ?? clock.today, cadence: laid.cadence })),
  )
  // ISO calendar dates order as strings do
  const last = finished
    .map(({ day }) => day)
    .sort()
    .at(-1)
  return {
    strip,
    median,
    versus: paceVersusMilestoneOwn(median, ownCounts),
    finished: inWindow.length,
    weeks: weeksRead(read),
    ...(picked && { adds: inWindow.filter((ticket) => !picked.has(ticket.id)).length }),
    ...(last !== undefined && { lastFinished: last }),
    open: ticketsRemaining(read),
  }
}

/** Whether the pace window counts the period starting on `start`: between its first and last, and not skipped. */
function counted({ start, end, skipped }: TrackerWindow, period: string): boolean {
  return start !== undefined && end !== undefined && period >= start && period <= end && !skipped.starts.includes(period)
}

/** The order groups are shown in. */
const GROUP_ORDER: readonly CandidateGroupKind[] = ['slower', 'aboutTheSame', 'faster', 'byMedian', 'nothingFinished', 'readFailed']

/** The candidates, grouped, each group slowest first and then by name. */
function grouped(candidates: Candidate[], ownCounts: readonly number[], period: PeriodName): Candidates {
  const comparing = paceVersusMilestoneOwn(0, ownCounts).kind !== 'tooFewToCompare'
  const groupOf = (candidate: Candidate): CandidateGroupKind => {
    if (!('read' in candidate)) return 'readFailed'
    if (candidate.read.finished === 0) return 'nothingFinished'
    const { kind } = candidate.read.versus
    return kind === 'tooFewToCompare' ? 'byMedian' : kind
  }
  const median = (candidate: Candidate): number => ('read' in candidate ? candidate.read.median : 0)
  const groups = GROUP_ORDER.map((group) => ({
    group,
    candidates: candidates
      .filter((candidate) => groupOf(candidate) === group)
      .sort((a, b) => median(a) - median(b) || a.choice.name.localeCompare(b.choice.name)),
  })).filter(({ candidates }) => candidates.length > 0)
  return { ...(comparing && { milestoneOwn: medianOf(ownCounts) }), groups, period }
}

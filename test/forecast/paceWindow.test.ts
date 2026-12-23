import { beforeEach, describe, expect, test } from 'vitest'
import type { Choice, Ticket } from '../../src/connectors/connector.js'
import type { CandidateRead, ComparableWorkPace, InputsEdit } from '../../src/forecast/index.js'
import { finishedInWeeks as finishedInWeeksOf, open } from '../trackerScenario.js'
import { checkoutFixture, CHECKOUT, CONNECTIONS, forecastingForTest, pick, skip, type ForecastingForTest } from './forecastingForTest.js'

// The pace window (#520): every pace the app shows of a basis, on any screen, is over its window. The Inputs screen,
// the Comparable work step and the candidate chips read one window: up to the 8 most recent whole periods from the
// first in which the basis finished a ticket, to its last once it has ended, passing over the periods skipped. Comparable
// work is the basis only when its window holds at least as many periods as the milestone's own (#636).

// In the team's first setup, so the Comparable work step shows its pace. Thursday 12 Nov; the last 8 whole weeks the fixed reach (#516) reads, the current one, of 9 Nov, left out
const READ_AT = '2026-11-12T09:00:00Z'
const WEEKS = ['2026-09-14', '2026-09-21', '2026-09-28', '2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02']
const finishedInWeeks = (counts: number[], prefix?: string): Ticket[] => finishedInWeeksOf(WEEKS, counts, prefix)

// The milestone, started 14 Sep: its first finished ticket in the week of 28 Sep, 1.5 a week from it.
const OWN = [0, 0, 1, 2, 0, 3, 1, 2]
// Epic #152, closed: its tickets finished from the week of 21 Sep to the week of 12 Oct, and none open.
const EPIC: Choice = { kind: 'epic', name: '#152 Checkout', query: 'parent:152' }
const EPIC_COUNTS = [0, 2, 1, 3, 1, 0, 0, 0]
// Label search, open: quiet until the week of 28 Sep, as the milestone's own is, so it gives as many weeks.
const SEARCH: Choice = { kind: 'label', name: 'search', query: 'label:"search"' }
const SEARCH_COUNTS = [0, 0, 2, 0, 1, 1, 0, 2]

let team: ForecastingForTest

beforeEach(async () => {
  team = await forecastingForTest({ fixture: checkoutFixture([...open(1), ...finishedInWeeks(OWN, 'm')]), setupOpen: true })
  await team.submit({ form: 'connection', edit: CONNECTIONS.github })
  team.fixture.milestoneChoices = [
    { kind: 'milestone', choices: [CHECKOUT], pastLimit: false },
    { kind: 'epic', choices: [EPIC], pastLimit: false },
    { kind: 'label', choices: [SEARCH], pastLimit: false },
  ]
  team.fixture.reads[EPIC.query] = { tickets: finishedInWeeks(EPIC_COUNTS, 'e'), incomplete: false }
  team.fixture.reads[SEARCH.query] = { tickets: [...open(2, 's-open'), ...finishedInWeeks(SEARCH_COUNTS, 's')], incomplete: false }
  const edit = (edit: InputsEdit) => team.submit({ form: 'inputs', edit })
  await edit({ kind: 'setMilestone', name: 'Checkout v2', startDate: '2026-09-14', ticketsRemaining: '30' })
  await edit({ kind: 'setCadence', cadenceDays: '7' })
  await edit({ kind: 'setPaceMode', paceMode: 'tracker' })
  await pick(team, READ_AT)
})

const reading = async () => (await team.inputsScreen()).inputs.milestone.trackerPace?.reading

/** The pace the Comparable work step's view leads with. */
async function stepPace(): Promise<ComparableWorkPace | undefined> {
  const { step } = await team.inputsScreen({ step: 'comparableWork' })
  return step?.kind === 'comparableWorkStep' ? step.pace : undefined
}

/** `choice`'s chip, read in a new opening of the candidates. */
async function chip(choice: Choice): Promise<CandidateRead | undefined> {
  const candidates = await (await team.openCandidates()).read([choice])
  const candidate = candidates.groups.flatMap((group) => group.candidates)[0]
  return candidate && 'read' in candidate ? candidate.read : undefined
}

describe('a candidate’s chip', () => {
  test('an open one counts from its first finished ticket, not the quiet periods before it', async () => {
    expect(await chip(SEARCH)).toMatchObject({
      strip: { counts: [2, 0, 1, 1, 0, 2], starts: WEEKS.slice(2) },
      median: 1,
      finished: 6,
    })
  })

  test('an ended one counts to its last finished ticket, not the quiet periods since', async () => {
    expect(await chip(EPIC)).toMatchObject({
      strip: { counts: [2, 1, 3, 1], starts: WEEKS.slice(1, 5) },
      median: 1.5,
      versus: { kind: 'aboutTheSame' },
      finished: 7,
      lastFinished: '2026-10-13',
    })
  })

  test('passes over the milestone’s skipped periods, as its pace would', async () => {
    await skip(team, ['2026-10-12'], READ_AT)

    expect(await chip(SEARCH)).toMatchObject({ strip: { counts: [2, 0, 1, 0, 2], starts: [WEEKS[2], WEEKS[3], WEEKS[5], WEEKS[6], WEEKS[7]] }, finished: 5 })
  })

  test('a candidate whose finished tickets all fall before the window finished nothing in it', async () => {
    team.fixture.reads[SEARCH.query] = { tickets: [...open(1, 's-open'), ...finishedOnlyIn('2026-05-26')], incomplete: false }

    const candidates = await (await team.openCandidates()).read([SEARCH])

    expect(candidates.groups.map(({ group }) => group)).toEqual(['nothingFinished'])
  })
})

/** One ticket finished at 10:00 UTC on `day`. */
const finishedOnlyIn = (day: string): Ticket[] => [{ id: `old-${day}`, finishedAt: `${day}T10:00:00Z` }]

describe('the milestone’s own, beside comparable work', () => {
  test('the step compares with the milestone’s own over its window, from its first finished ticket', async () => {
    await pick(team, READ_AT, SEARCH, 'comparableWork')

    expect(await stepPace()).toMatchObject({ comparison: { ownPeriods: 6, ownMedian: 1.5 } })
  })

  test('the chips compare with the milestone’s own over its window', async () => {
    const candidates = await (await team.openCandidates()).read([SEARCH])

    expect(candidates.milestoneOwn).toBe(1.5)
  })

  test('a skipped period is left out of the milestone’s own too', async () => {
    await skip(team, ['2026-10-19'], READ_AT)
    await pick(team, READ_AT, SEARCH, 'comparableWork')

    expect(await stepPace()).toMatchObject({ comparison: { ownPeriods: 5, ownMedian: 1 } })
  })
})

describe('one window, on every screen', () => {
  test('a closed epic as comparable work: the Inputs screen, the step and its chip count the same periods', async () => {
    // the milestone's own 3 weeks, fewer than the epic's 4, so the epic is the pace basis (#636)
    team.fixture.reads[CHECKOUT.query] = { tickets: [...open(1), ...finishedInWeeks([0, 0, 0, 0, 0, 3, 1, 2], 'm')], incomplete: false }
    await team.submit({ form: 'stepQuery', step: 'milestone', edit: { kind: 'removePick', query: CHECKOUT.query } })
    await pick(team, READ_AT)
    await pick(team, READ_AT, EPIC, 'comparableWork')

    expect(await stepPace()).toMatchObject({ inUse: { from: 'comparableWork', median: 1.5, low: 1, high: 3 } })
    expect(await chip(EPIC)).toMatchObject({ strip: { counts: [2, 1, 3, 1] }, median: 1.5 })
    await team.submit({ form: 'setup', edit: { kind: 'useThese' } })
    expect(await reading()).toMatchObject({ counts: [2, 1, 3, 1] })
  })
})

// The invariant (#520): comparable work's pace never counts a period outside its own span, from the week of its first
// finished ticket to the week of its last once it has ended. Checked over made-up epics, drawn from a fixed seed, with
// tickets finishing in any of the 25 whole weeks the reach reads and some of those weeks skipped; and on each, the
// Comparable work step, the epic's chip and the Inputs screen count the same periods.

/** The 25 whole weeks the fixed reach reads, Mondays, oldest first, to the week of 2 Nov. */
const READ_WEEKS = Array.from({ length: 25 }, (_, week) =>
  new Date(Date.parse('2026-11-02T00:00:00Z') - (24 - week) * 7 * 86_400_000).toISOString().slice(0, 10),
)

/** A stream of numbers in [0, 1) from `seed`: mulberry32, so each run draws the same epics. */
function drawn(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
}

/** An epic drawn from `draw`: tickets finished in a run of the weeks read, mostly quiet ones, maybe some open, and weeks skipped. */
function drawnEpic(draw: () => number): { counts: number[]; open: number; skipped: string[] } {
  const from = Math.floor(draw() * READ_WEEKS.length)
  const to = from + Math.floor(draw() * (READ_WEEKS.length - from))
  const counts = READ_WEEKS.map((_, week) =>
    week === from || week === to ? 1 + Math.floor(draw() * 3) : week > from && week < to && draw() < 0.6 ? Math.floor(draw() * 4) : 0,
  )
  const skipped = READ_WEEKS.filter(() => draw() < 0.08)
  return { counts, open: draw() < 0.5 ? 0 : 1 + Math.floor(draw() * 3), skipped }
}

describe('comparable work’s pace stays in its own span', () => {
  const draw = drawn(520)
  const epics = Array.from({ length: 24 }, () => drawnEpic(draw))

  test.each(epics.map((epic, at) => [at, epic] as const))('drawn epic %i', async (_, { counts, open: openTickets, skipped }) => {
    team.fixture.reads[EPIC.query] = { tickets: [...open(openTickets, 'e-open'), ...finishedInWeeksOf(READ_WEEKS, counts, 'e')], incomplete: false }
    if (skipped.length > 0) await skip(team, skipped, READ_AT)
    await pick(team, READ_AT, EPIC, 'comparableWork')
    const step = await stepPace()
    const own = await chip(EPIC)
    await team.submit({ form: 'setup', edit: { kind: 'useThese' } })
    const shown = await reading()

    const finishedWeeks = READ_WEEKS.filter((_, week) => counts[week]! > 0)
    const first = finishedWeeks[0]!
    const last = openTickets > 0 ? READ_WEEKS[READ_WEEKS.length - 1]! : finishedWeeks[finishedWeeks.length - 1]!
    const counted = shown?.periods.filter((period) => !period.skipped) ?? []
    // the milestone's own is the basis when it gives more periods than the epic (#636)
    if (step?.inUse?.from === 'milestone') return expect(own?.strip.counts.length ?? 0).toBeLessThan(counted.length)
    for (const { start } of counted) expect(start >= first && start <= last, `${start} is outside ${first}–${last}`).toBe(true)
    expect(own?.strip.starts).toEqual(counted.map(({ start }) => start))
    expect(own?.strip.counts).toEqual(shown?.counts)
    if (step?.inUse?.from === 'comparableWork') expect(step.inUse.median).toBe(own?.median)
  })
})

// Comparable work that ended long ago (#516): its pace window lies before the milestone query's reach, so the milestone's
// own isn't read in those periods, and is said to be unread there, never counted as finishing nothing.
describe('the milestone’s own, where its read doesn’t reach', () => {
  // the weeks of 16 Mar to 13 Apr, over 26 weeks before 12 Nov: past the milestone query's fixed reach, from 14 May
  const OLD_WEEKS = ['2026-03-16', '2026-03-23', '2026-03-30', '2026-04-06', '2026-04-13']
  const ENDED_COUNTS = [2, 1, 3, 1, 2]
  const ENDED: Choice = { kind: 'epic', name: '#90 Old checkout', query: 'parent:90' }

  test('pairs comparable work with no count of the milestone’s own in the periods it didn’t read', async () => {
    const old = await forecastingForTest({
      fixture: checkoutFixture([...open(3), ...finishedInWeeksOf(OLD_WEEKS, [2, 2, 2, 2, 2], 'm'), ...finishedInWeeks([0, 0, 0, 0, 0, 1, 1, 1], 'm-new')]),
      setupOpen: true,
    })
    await old.submit({ form: 'connection', edit: CONNECTIONS.github })
    old.fixture.milestoneChoices = [{ kind: 'epic', choices: [ENDED], pastLimit: false }]
    old.fixture.reads[ENDED.query] = { tickets: finishedInWeeksOf(OLD_WEEKS, ENDED_COUNTS, 'e'), incomplete: false }
    const edit = (edit: InputsEdit) => old.submit({ form: 'inputs', edit })
    await edit({ kind: 'setMilestone', name: 'Checkout v2', startDate: '2026-03-02', ticketsRemaining: '30' })
    await edit({ kind: 'setCadence', cadenceDays: '7' })
    await edit({ kind: 'setPaceMode', paceMode: 'tracker' })
    await pick(old, READ_AT)
    await pick(old, READ_AT, ENDED, 'comparableWork')

    const { step } = await old.inputsScreen({ step: 'comparableWork' })
    const periods = step?.kind === 'comparableWorkStep' ? step.pace?.periods : undefined
    expect(periods).toEqual(OLD_WEEKS.map((start, at) => ({ start, own: { kind: 'notRead' }, comparableWork: ENDED_COUNTS[at] })))
    await old.submit({ form: 'setup', edit: { kind: 'useThese' } })
    const trend = (await old.inputsScreen()).inputs.milestone.paceTrend?.paired?.periods
    expect(trend?.map(({ comparableWork }) => comparableWork)).toEqual(ENDED_COUNTS)
    expect(trend?.filter(({ own }) => own?.kind === 'notRead')).toHaveLength(5)
  })
})

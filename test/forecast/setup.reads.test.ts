import { describe, expect, test } from 'vitest'
import type { Choice, Ticket } from '../../src/connectors/connector.js'
import { finishedOn, open } from '../trackerScenario.js'
import { CHECKOUT, CONNECTIONS, pick, TEAM, type ForecastingForTest, submitInputs } from './forecastingForTest.js'
import { READ_AT, Q3_POLISH, anyCounted, atCheck, connect, inputs, setup, setupAt, team } from './setupScenario.js'

// Seam B: the setup summary's Read again, and a read that fails (#217). Arranged through setupScenario.ts. Read
// again's outcome is the Inputs screen whatever it read, so each test asserts what it read through the summary.

/** The note beneath a row whose picks' counts wait for Check (lib/setupSummary.ts's COUNTS_WAIT), written out so the test checks the words, not the constant. */
const COUNTS_WAIT = 'After Read again, picks show no counts. Change, then Check, counts them.'
const LATER = '2026-11-12T14:30:00Z'

let current: ForecastingForTest
/** Read again, as at LATER. */
function readAgain() {
  current.at(LATER)
  return current.submit({ form: 'readAgain' })
}
const summary = () => setupAt(current)
const forecast = () => current.milestoneForecastView()

describe('Read again', () => {
  /** Connected, the milestone entered with 30 tickets typed and picked (3 open), comparable work picked, and "Use these". */
  async function setUp(): Promise<ForecastingForTest> {
    current = await team()
    const { fixture } = current
    fixture.reads[CHECKOUT.query] = { tickets: open(3), incomplete: false }
    fixture.reads[Q3_POLISH.query] = { tickets: finishedOn('q', '2026-11-10', 2), incomplete: false }
    await connect(current)
    await submitInputs(current, { kind: 'setMilestone', name: 'Checkout v2', startDate: '2026-11-02', ticketsRemaining: '30' })
    await submitInputs(current, { kind: 'setPaceRange', low: '4', high: '8' })
    await pick(current, READ_AT)
    await pick(current, READ_AT, Q3_POLISH, 'comparableWork')
    await setup(current, { kind: 'useThese' })
    return current
  }

  test('reads the milestone query and comparable work’s, both at once, and the summary’s read time updates', async () => {
    const { fixture, storage, calls } = await setUp()
    fixture.reads[CHECKOUT.query] = { tickets: open(5), incomplete: false }
    fixture.reads[Q3_POLISH.query] = { tickets: finishedOn('q', '2026-11-11', 4), incomplete: false }
    calls.mostAtOnce = 0

    await readAgain()
    expect(calls.mostAtOnce).toBe(2)
    expect(await summary()).toMatchObject({ kind: 'summary', readOn: '12 Nov 14:30', flags: [] })
    expect(storage.savedRead({ teamId: TEAM, query: Q3_POLISH.query })).toMatchObject({ readAt: LATER, tickets: { length: 4 } })
  })

  test('updates a value following the tracker, and leaves a typed one as typed', async () => {
    const { fixture } = await setUp()
    fixture.reads[CHECKOUT.query] = { tickets: open(5), incomplete: false }

    await readAgain()
    expect((await inputs(current)).milestone.ticketsSource).toMatchObject({ source: 'typed', reading: { count: 5, readOn: '12 Nov 14:30' } })
    expect(await forecast()).toMatchObject({ kind: 'forecast', ticketsRemaining: 30 })

    await submitInputs(current, { kind: 'setTicketsSource', ticketsSource: 'tracker' })
    fixture.reads[CHECKOUT.query] = { tickets: open(7), incomplete: false }
    await readAgain()
    expect(await forecast()).toMatchObject({ kind: 'forecast', ticketsRemaining: 7 })
  })

  test('reads the queries alone, not each of several picks: their counts show none until Check reads them again, noted once beneath the rows', async () => {
    const BUG: Choice = { kind: 'label', name: 'bug', query: 'label:bug' }
    const { fixture } = await setUp()
    fixture.reads[BUG.query] = { tickets: open(2, 'b'), incomplete: false }
    fixture.reads[`${CHECKOUT.query} OR ${BUG.query}`] = { tickets: [...open(3), ...open(2, 'b')], incomplete: false }
    await setup(current, { kind: 'change' })
    await pick(current, READ_AT, BUG)
    await atCheck(current)
    await setup(current, { kind: 'useThese' })
    fixture.reads[`${CHECKOUT.query} OR ${BUG.query}`] = { tickets: [...open(3), ...open(4, 'b')], incomplete: false }
    current.calls.since.length = 0

    await readAgain()
    expect(current.calls.since).toHaveLength(2)
    const view = await summary()
    expect(view).toMatchObject({ milestone: { picks: [{ name: 'Checkout v2' }, { name: 'bug' }] }, countsWait: COUNTS_WAIT })
    expect(view).not.toHaveProperty('milestone.note')
    expect(anyCounted(view)).toBe(false)
  })

  test('reads again, too, each of several picks whose own read is outdated (#524), so none stays in use as it was', async () => {
    const BUG: Choice = { kind: 'label', name: 'bug', query: 'label:bug' }
    const { fixture, storage } = await setUp()
    fixture.reads[BUG.query] = { tickets: open(2, 'b'), incomplete: false }
    fixture.reads[`${CHECKOUT.query} OR ${BUG.query}`] = { tickets: [...open(3), ...open(2, 'b')], incomplete: false }
    await setup(current, { kind: 'change' })
    await pick(current, READ_AT, BUG)
    await atCheck(current)
    await setup(current, { kind: 'useThese' })
    // as step 24 marks a pick's own read made before #524
    for (const query of [CHECKOUT.query, BUG.query]) {
      const read = storage.savedRead({ teamId: TEAM, query })
      if (read) storage.saveRead({ teamId: TEAM, query }, { ...read, outdated: true })
    }
    fixture.reads[BUG.query] = { tickets: open(4, 'b'), incomplete: false }
    fixture.reads[`${CHECKOUT.query} OR ${BUG.query}`] = { tickets: [...open(3), ...open(4, 'b')], incomplete: false }

    await readAgain()
    for (const query of [CHECKOUT.query, BUG.query]) {
      expect(storage.savedRead({ teamId: TEAM, query })).toMatchObject({ readAt: LATER })
      expect(storage.savedRead({ teamId: TEAM, query })).not.toHaveProperty('outdated')
    }
    const view = await summary()
    expect(view).toMatchObject({ flags: [], milestone: { picks: [{ counts: { open: 3, finished: 0 } }, { counts: { open: 4, finished: 0 } }] } })
    expect(view).not.toHaveProperty('countsWait')
  })

  test('reads again each of comparable work’s several picks, read alone, so their counts and pace are from this read', async () => {
    const BUG: Choice = { kind: 'label', name: 'bug', query: 'label:bug' }
    const { fixture, storage } = await setUp()
    fixture.reads[BUG.query] = { tickets: open(2, 'b'), incomplete: false }
    fixture.reads[`${Q3_POLISH.query} OR ${BUG.query}`] = { tickets: [...finishedOn('q', '2026-11-10', 2), ...open(2, 'b')], incomplete: false }
    await setup(current, { kind: 'change' })
    await pick(current, READ_AT, BUG, 'comparableWork')
    await atCheck(current)
    await setup(current, { kind: 'useThese' })
    fixture.reads[BUG.query] = { tickets: open(4, 'b'), incomplete: false }
    fixture.reads[`${Q3_POLISH.query} OR ${BUG.query}`] = { tickets: [...finishedOn('q', '2026-11-10', 2), ...open(4, 'b')], incomplete: false }

    await readAgain()
    for (const query of [Q3_POLISH.query, BUG.query]) expect(storage.savedRead({ teamId: TEAM, query })).toMatchObject({ readAt: LATER })
    const view = await summary()
    expect(view).toMatchObject({ comparable: { picks: [{ counts: { open: 0, finished: 2 } }, { counts: { open: 4, finished: 0 } }] } })
    expect(view).not.toHaveProperty('countsWait')
  })

  test('an outdated pick whose read again fails: said as that pick’s, until Check reads it', async () => {
    const BUG: Choice = { kind: 'label', name: 'bug', query: 'label:bug' }
    const { fixture, storage } = await setUp()
    fixture.reads[BUG.query] = { tickets: open(2, 'b'), incomplete: false }
    fixture.reads[`${CHECKOUT.query} OR ${BUG.query}`] = { tickets: [...open(3), ...open(2, 'b')], incomplete: false }
    await setup(current, { kind: 'change' })
    await pick(current, READ_AT, BUG)
    await atCheck(current)
    await setup(current, { kind: 'useThese' })
    const read = storage.savedRead({ teamId: TEAM, query: BUG.query })
    if (read) storage.saveRead({ teamId: TEAM, query: BUG.query }, { ...read, outdated: true })
    fixture.reads[BUG.query] = { failure: 'notFound' }

    await readAgain()
    const pickFailed = { of: 'Milestone query', flag: 'bug couldn’t be read on its own, so it shows no count. Change, then Check, reads it again.' }
    expect(await summary()).toMatchObject({ flags: [pickFailed] })

    await current.submit({ form: 'connection', edit: { ...CONNECTIONS.github, token: 'github_pat_22NEWTOKEN9876543210_secret' } })
    expect(await summary()).toMatchObject({ flags: [pickFailed] })
  })

  test('leaves no note on a row whose picks’ counts are as Check read them, or of one pick', async () => {
    const BUG: Choice = { kind: 'label', name: 'bug', query: 'label:bug' }
    const { fixture } = await setUp()
    fixture.reads[BUG.query] = { tickets: open(2, 'b'), incomplete: false }
    fixture.reads[`${CHECKOUT.query} OR ${BUG.query}`] = { tickets: [...open(3), ...open(2, 'b')], incomplete: false }
    await readAgain()
    expect(await summary()).not.toHaveProperty('countsWait')

    await setup(current, { kind: 'change' })
    await pick(current, READ_AT, BUG)
    await atCheck(current, LATER)
    await setup(current, { kind: 'useThese' })
    expect(await summary()).toMatchObject({ milestone: { picks: [{ counts: { open: 3, finished: 0 } }, { counts: { open: 2, finished: 0 } }] } })
    expect(await summary()).not.toHaveProperty('countsWait')
  })

  test('counts several picks again from the query’s own read, where it says which picks each ticket matches (#518)', async () => {
    const BUG: Choice = { kind: 'label', name: 'bug', query: 'label:bug' }
    const matching = (tickets: Ticket[], ...choices: Choice[]): Ticket[] => tickets.map((ticket) => ({ ...ticket, choices: choices.map(({ query }) => query) }))
    const { fixture } = await setUp()
    const both = `${CHECKOUT.query} OR ${BUG.query}`
    fixture.reads[both] = { tickets: [...matching(open(3), CHECKOUT), ...matching(open(2, 'b'), BUG)], incomplete: false }
    await setup(current, { kind: 'change' })
    await pick(current, READ_AT, BUG)
    await atCheck(current)
    await setup(current, { kind: 'useThese' })
    fixture.reads[both] = { tickets: [...matching(open(3), CHECKOUT, BUG), ...matching(open(4, 'b'), BUG)], incomplete: false }
    current.calls.since.length = 0

    await readAgain()
    expect(current.calls.since).toHaveLength(2)
    const view = await summary()
    expect(view).toMatchObject({ milestone: { picks: [{ counts: { open: 3, finished: 0 } }, { counts: { open: 7, finished: 0 } }] } })
    expect(view).not.toHaveProperty('countsWait')
  })

  test('reads nothing while setup is open again with Change', async () => {
    await setUp()
    await setup(current, { kind: 'change' })
    current.calls.since.length = 0

    await readAgain()
    expect(current.calls.since).toEqual([])
  })

  test('reads nothing until setup is done', async () => {
    current = await team()
    await connect(current)
    await pick(current, READ_AT)
    current.calls.since.length = 0

    await readAgain()
    expect(current.calls.since).toEqual([])
  })
})

describe('a failed read', () => {
  async function setUp(): Promise<ForecastingForTest> {
    current = await team()
    const { fixture } = current
    fixture.reads[CHECKOUT.query] = { tickets: open(3), incomplete: false }
    fixture.reads[Q3_POLISH.query] = { tickets: finishedOn('q', '2026-11-10', 2), incomplete: false }
    await connect(current)
    await pick(current, READ_AT)
    await pick(current, READ_AT, Q3_POLISH, 'comparableWork')
    await setup(current, { kind: 'useThese' })
    return current
  }

  test('of a tracker unreachable or rate-limited keeps the saved read in use, and the summary says why, until a read is made', async () => {
    const { fixture, storage } = await setUp()
    fixture.reads[CHECKOUT.query] = { failure: 'unavailable' }

    await readAgain()
    expect(storage.savedRead({ teamId: TEAM, query: CHECKOUT.query })).toMatchObject({ readAt: READ_AT, tickets: { length: 3 } })
    expect(await summary()).toMatchObject({
      kind: 'summary',
      readOn: '12 Nov 09:05',
      failing: true,
      flags: [{ flag: 'GitHub can’t be reached just now, or is limiting requests, so the last read stays in use. Try again in a few minutes.' }],
    })

    fixture.reads[CHECKOUT.query] = { tickets: open(2), incomplete: false }
    await readAgain()
    expect(await summary()).toMatchObject({ readOn: '12 Nov 14:30', flags: [] })
    expect(await summary()).not.toHaveProperty('failing')
  })

  test('of a token refused says so, and offers Change, which opens the Connect step', async () => {
    const { fixture } = await setUp()
    fixture.reads[CHECKOUT.query] = { failure: 'unauthorised' }

    await readAgain()
    expect(await summary()).toMatchObject({
      failing: true,
      flags: [
        {
          flag: 'GitHub refused the token. Check it hasn’t expired, and that it has Issues: read on this repo.',
          change: 'connect',
        },
      ],
    })
    expect(await setup(current, { kind: 'change' })).toMatchObject({ kind: 'saved' })
    expect(await setupAt(current, 'connect')).toMatchObject({ kind: 'steps', step: 'connect' })
  })

  describe('refused, then a change of connection', () => {
    const REFUSED = 'GitHub refused the token. Check it hasn’t expired, and that it has Issues: read on this repo.'
    const NEW_TOKEN = 'github_pat_22NEWTOKEN9876543210_secret'
    const change = (token: string) => current.submit({ form: 'connection', edit: { ...CONNECTIONS.github, token } })

    /** Set up, then Read again with the milestone query's read failing as `failure` says. */
    async function failed(failure: 'unauthorised' | 'notFound' | 'unavailable'): Promise<ForecastingForTest> {
      const { fixture } = await setUp()
      fixture.reads[CHECKOUT.query] = { failure }
      await readAgain()
      return current
    }

    test.each([
      ['a new token', NEW_TOKEN],
      ['the token left blank, the saved one kept', ''],
    ])('with %s the tracker accepts no longer says the token was refused, the saved reads kept as read', async (_, token) => {
      const { storage } = await failed('unauthorised')

      expect(await change(token)).toMatchObject({ kind: 'saved' })
      expect(await summary()).toMatchObject({ readOn: '12 Nov 09:05', flags: [] })
      expect(storage.savedRead({ teamId: TEAM, query: CHECKOUT.query })).toMatchObject({ readAt: READ_AT })
    })

    test('accepted, no longer says the repo wasn’t found, and still says the tracker couldn’t be reached', async () => {
      await failed('notFound')
      await change(NEW_TOKEN)
      expect(await summary()).toMatchObject({ flags: [] })

      await failed('unavailable')
      await change(NEW_TOKEN)
      expect(await summary()).toMatchObject({ flags: [{ flag: expect.stringContaining('can’t be reached') }] })
    })

    test('refused keeps saying the token was refused', async () => {
      const { fixture } = await failed('unauthorised')
      fixture.milestoneChoices = { failure: 'unauthorised' }

      expect(await change(NEW_TOKEN)).toMatchObject({ kind: 'refused' })
      expect(await summary()).toMatchObject({ flags: [{ flag: REFUSED, change: 'connect' }] })
    })

    test('accepted with the data file failing to forget the refusal, still connects, the refusal still said', async () => {
      await failed('unauthorised')
      current.fails.saveReadFailures = true

      expect(await change(NEW_TOKEN)).toMatchObject({ kind: 'saved' })
      expect(await current.secrets.read(TEAM, 'trackerToken')).toBe(NEW_TOKEN)
      expect(await summary()).toMatchObject({ flags: [{ flag: REFUSED }] })
    })

    test('accepted keeps a query’s own failure', async () => {
      const { fixture } = await setUp()
      fixture.reads[Q3_POLISH.query] = { failure: 'invalidQuery', message: 'The milestone Q3 polish doesn’t exist.' }
      await readAgain()

      await change(NEW_TOKEN)
      expect(await summary()).toMatchObject({ flags: [{ of: 'Comparable-work query', flag: expect.stringContaining('rejected') }] })
    })
  })

  test('of a repo the token can’t see says so, and offers Change', async () => {
    const { fixture } = await setUp()
    fixture.reads[Q3_POLISH.query] = { failure: 'notFound' }

    await readAgain()
    expect(await summary()).toMatchObject({
      flags: [{ flag: 'GitHub can’t see shop-team/shop with this token. Check the repo’s name, and that the token covers it.', change: 'connect' }],
    })
  })

  test('with this computer’s keychain failing reads nothing, and the summary says why', async () => {
    await setUp()
    current.calls.since.length = 0
    current.fails.token = true

    await readAgain()
    expect(await summary()).toMatchObject({ flags: [{ flag: expect.stringContaining('keychain couldn’t be used') }] })
    expect(current.calls.since).toEqual([])
  })

  test('of a query the tracker now rejects, or that reaches outside the repo, flags that query, keeping its saved read', async () => {
    const { fixture, storage } = await setUp()
    fixture.reads[CHECKOUT.query] = { tickets: open(5), incomplete: false }
    fixture.reads[Q3_POLISH.query] = { failure: 'invalidQuery', message: 'The milestone Q3 polish doesn’t exist.' }

    await readAgain()
    expect(await summary()).toMatchObject({
      readOn: '12 Nov 14:30',
      flags: [{ of: 'Comparable-work query', flag: 'GitHub rejected this query: The milestone Q3 polish doesn’t exist.' }],
    })
    expect(storage.savedRead({ teamId: TEAM, query: Q3_POLISH.query })).toMatchObject({ readAt: READ_AT })

    fixture.reads[CHECKOUT.query] = { failure: 'outOfScope' }
    await readAgain()
    expect(await summary()).toMatchObject({ flags: [{ of: 'Milestone query', flag: expect.stringContaining('outside') }, { of: 'Comparable-work query' }] })
  })
})

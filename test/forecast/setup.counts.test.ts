import { describe, expect, test } from 'vitest'
import type { Choice, Ticket } from '../../src/connectors/connector.js'
import { finishedOn, open } from '../trackerScenario.js'
import { CHECKOUT, pick, TEAM, type ForecastingForTest } from './forecastingForTest.js'
import {
  READ_AT,
  Q3_POLISH,
  anyCounted,
  atCheck as atCheckOf,
  connect,
  inputs,
  setup,
  setupAt,
  stepQuery,
  summary as summaryOf,
  team,
} from './setupScenario.js'

let current: ForecastingForTest
const scenario = () => current
const atCheck = (readAt?: string) => atCheckOf(current, readAt)
const summary = () => summaryOf(current)
const change = () => setup(current, { kind: 'change' })

// Seam B: the setup summary's count for each pick, and its flags (#217). Arranged through setupScenario.ts.

/**
 * Connected, each of `choices` picked a minute after the one before, from 08:00, with its own `tickets`: so the
 * milestone query, their OR, is read with all of theirs (incomplete if `incomplete`), and a pick read on its own as the
 * query once was is older.
 */
async function picked(choices: [Choice, Ticket[]][], to: 'github' | 'jira' = 'github', incomplete = false): Promise<ForecastingForTest> {
  current = await team()
  const { fixture } = current
  for (const [choice, tickets] of choices) fixture.reads[choice.query] = { tickets, incomplete: false }
  await connect(current, to)
  for (let at = 0; at < choices.length; at++) {
    const sofar = choices.slice(0, at + 1)
    fixture.reads[sofar.map(([choice]) => choice.query).join(' OR ')] = {
      tickets: sofar.flatMap(([, tickets]) => tickets),
      incomplete: incomplete && sofar.length === choices.length,
    }
    const [choice] = sofar[at] ?? []
    if (choice) await pick(current, `2026-11-12T08:0${at}:00Z`, choice)
  }
  return scenario()
}

describe('each pick’s count on the summary', () => {
  const SEARCH: Choice = { kind: 'epic', name: '#57 Search revamp', query: 'parent-issue:shop-team/shop#57' }
  const BUG: Choice = { kind: 'label', name: 'bug', query: 'label:bug' }
  const FINISHED = finishedOn('f', '2026-11-10', 2)
  test('come from the milestone query’s own read for a single pick, open and finished alike, with no extra read', async () => {
    await picked([[CHECKOUT, [...open(3), ...FINISHED]]])
    scenario().calls.since.length = 0
    await atCheck()

    expect(scenario().calls.since).toEqual([])
    expect(await summary()).toMatchObject({ milestone: { picks: [{ name: 'Checkout v2', kind: 'milestone', counts: { open: 3, finished: 2 } }] } })
  })

  test('come, for several picks, from a read of each pick at Check: epics, labels and milestones', async () => {
    await picked([
      [CHECKOUT, open(3, 'c')],
      [SEARCH, [...open(1, 's'), ...FINISHED]],
      [BUG, open(4, 'b')],
    ])
    const before = await summary()
    await change()
    await atCheck()

    expect(before).toMatchObject({ milestone: { picks: [{ name: 'Checkout v2' }, { name: '#57 Search revamp' }, { name: 'bug' }] } })
    expect(anyCounted(before)).toBe(false)
    expect(await summary()).toMatchObject({
      milestone: {
        picks: [
          { name: 'Checkout v2', kind: 'milestone', counts: { open: 3, finished: 0 } },
          { name: '#57 Search revamp', kind: 'epic', counts: { open: 1, finished: 2 } },
          { name: 'bug', kind: 'label', counts: { open: 4, finished: 0 } },
        ],
      },
    })
  })

  test('are held in setup’s draft with the rest until "Use these": Cancel leaves the summary without them', async () => {
    await picked([
      [CHECKOUT, open(3, 'c')],
      [SEARCH, open(1, 's')],
    ])
    await summary()
    await change()
    await atCheck()
    await setup(current, { kind: 'cancel' })

    expect(anyCounted(await setupAt(current))).toBe(false)
  })

  test('come for Jira’s fix versions too', async () => {
    const VERSION: Choice = { kind: 'fixVersion', name: '2.4', query: 'fixVersion = "2.4"' }
    const EPIC: Choice = { kind: 'epic', name: 'SHOP-41 Checkout v2', query: 'parent = SHOP-41' }
    await picked(
      [
        [VERSION, open(2, 'v')],
        [EPIC, open(6, 'e')],
      ],
      'jira',
    )
    await atCheck()

    expect(await summary()).toMatchObject({
      milestone: {
        picks: [
          { name: '2.4', kind: 'fixVersion', counts: { open: 2, finished: 0 } },
          { name: 'SHOP-41 Checkout v2', kind: 'epic', counts: { open: 6, finished: 0 } },
        ],
      },
    })
  })

  test('are read once at Check: a pick read since its query was is not read again, as comparable work’s picks are when picked', async () => {
    await picked([
      [CHECKOUT, open(3, 'c')],
      [SEARCH, open(1, 's')],
    ])
    scenario().fixture.reads[BUG.query] = { tickets: FINISHED, incomplete: false }
    scenario().fixture.reads[Q3_POLISH.query] = { tickets: finishedOn('q', '2026-11-09', 1), incomplete: false }
    scenario().fixture.reads[`${BUG.query} OR ${Q3_POLISH.query}`] = { tickets: [...FINISHED, ...finishedOn('q', '2026-11-09', 1)], incomplete: false }
    await pick(current, READ_AT, BUG, 'comparableWork')
    await pick(current, READ_AT, Q3_POLISH, 'comparableWork')
    scenario().calls.since.length = 0
    await atCheck()
    const reads = scenario().calls.since.length
    await atCheck()

    expect(reads).toBe(2)
    expect(scenario().calls.since.length).toBe(reads)
    expect(await summary()).toMatchObject({
      comparable: {
        picks: [
          { name: 'bug', counts: { open: 0, finished: 2 } },
          { name: 'Q3 polish', counts: { open: 0, finished: 1 } },
        ],
      },
    })
  })

  test('are not read as the Inputs screen opens, and a pick whose read failed or is incomplete has none', async () => {
    await picked([
      [CHECKOUT, open(3, 'c')],
      [SEARCH, open(1, 's')],
    ])
    scenario().fixture.reads[CHECKOUT.query] = { tickets: open(9, 'c'), incomplete: true }
    scenario().fixture.reads[SEARCH.query] = { failure: 'unavailable' }
    scenario().calls.since.length = 0
    await summary()
    await inputs(current)

    expect(scenario().calls.since).toEqual([])
    await atCheck()
    const view = await summary()
    expect(view).toMatchObject({ milestone: { picks: [{ name: 'Checkout v2' }, { name: '#57 Search revamp' }] } })
    expect(anyCounted(view)).toBe(false)
  })

  test('flag a pick whose own read failed at Check, until a later Check reads it', async () => {
    await picked([
      [CHECKOUT, open(3, 'c')],
      [SEARCH, open(1, 's')],
    ])
    scenario().fixture.reads[SEARCH.query] = { failure: 'unavailable' }
    await atCheck()

    expect(await summary()).toMatchObject({
      milestone: { picks: [{ name: 'Checkout v2', counts: { open: 3, finished: 0 } }, { name: '#57 Search revamp' }] },
      flags: [{ of: 'Milestone query', flag: '#57 Search revamp couldn’t be read on its own, so it shows no count. Change, then Check, reads it again.' }],
    })

    scenario().fixture.reads[SEARCH.query] = { tickets: open(1, 's'), incomplete: false }
    await change()
    await atCheck()
    expect(await summary()).toMatchObject({ milestone: { picks: [{ counts: { open: 3, finished: 0 } }, { counts: { open: 1, finished: 0 } }] }, flags: [] })
  })

  test('hold a pick’s failed read at Check in setup’s draft: Cancel leaves the summary without its flag', async () => {
    await picked([
      [CHECKOUT, open(3, 'c')],
      [SEARCH, open(1, 's')],
    ])
    await summary()
    await change()
    scenario().fixture.reads[SEARCH.query] = { failure: 'unavailable' }
    await atCheck()

    expect(scenario().storage.readFailures(TEAM)).toBeUndefined()
    await setup(current, { kind: 'cancel' })
    expect(await setupAt(current)).toMatchObject({ flags: [] })
  })

  test('flag a pick whose read failed on its own row only, though its query is comparable work’s too', async () => {
    current = await team()
    const { fixture } = current
    fixture.reads[Q3_POLISH.query] = { tickets: finishedOn('q', '2026-11-09', 1), incomplete: false }
    fixture.reads[CHECKOUT.query] = { tickets: open(3, 'c'), incomplete: false }
    fixture.reads[`${CHECKOUT.query} OR ${Q3_POLISH.query}`] = { tickets: open(3, 'c'), incomplete: false }
    await connect(current)
    await pick(current, '2026-11-12T07:00:00Z', Q3_POLISH, 'comparableWork')
    await pick(current, '2026-11-12T08:00:00Z', CHECKOUT)
    await pick(current, '2026-11-12T08:01:00Z', Q3_POLISH)
    fixture.reads[Q3_POLISH.query] = { failure: 'unavailable' }
    await atCheck()

    expect(await summary()).toMatchObject({
      flags: [{ of: 'Milestone query', flag: 'Q3 polish couldn’t be read on its own, so it shows no count. Change, then Check, reads it again.' }],
    })
  })

  test('are none for a query written by hand', async () => {
    await picked([[CHECKOUT, open(3, 'c')]])
    const written = 'milestone:"Checkout v2" -label:wontfix'
    scenario().fixture.reads[written] = { tickets: open(3), incomplete: false }
    await stepQuery(current, { kind: 'editQuery', query: written }, 'milestone', READ_AT)
    scenario().calls.since.length = 0
    await atCheck()

    expect(scenario().calls.since).toEqual([])
    expect(await summary()).toMatchObject({ milestone: { query: written } })
  })
})

describe('each pick’s open and finished counts, from its query’s one read (#518)', () => {
  const RFH: Choice = { kind: 'label', name: 'ready-for-human', query: 'label:"ready-for-human"' }
  const FINISHED = finishedOn('f', '2026-11-10', 2)
  /** `tickets` as a read gives them, each matching `choices`: its labels, its milestone, the picked epic it is beneath. */
  const matching = (tickets: Ticket[], ...choices: Choice[]): Ticket[] => tickets.map((ticket) => ({ ...ticket, choices: choices.map(({ query }) => query) }))

  /**
   * Checkout v2 and ready-for-human picked: two open in both, one open and both finished in Checkout v2 alone, one open
   * in the label alone; the tickets saying which they match unless `plain`, and their query's read incomplete if `incomplete`.
   */
  const pickBoth = ({ plain = false, incomplete = false } = {}) => {
    const matched = (tickets: Ticket[], ...choices: Choice[]) => (plain ? tickets : matching(tickets, ...choices))
    return picked(
      [
        [CHECKOUT, [...matched(open(1, 'c'), CHECKOUT), ...matched(FINISHED, CHECKOUT)]],
        [RFH, [...matched(open(2, 'b'), CHECKOUT, RFH), ...matched(open(1, 'r'), RFH)]],
      ],
      'github',
      incomplete,
    )
  }

  test('come from the query’s own read, each ticket counted toward every pick it matches, with no read of each pick', async () => {
    await pickBoth()
    scenario().calls.since.length = 0
    await atCheck()

    expect(scenario().calls.since).toEqual([])
    expect(await summary()).toMatchObject({
      milestone: {
        picks: [
          { name: 'Checkout v2', kind: 'milestone', counts: { open: 3, finished: 2 } },
          { name: 'ready-for-human', kind: 'label', counts: { open: 3, finished: 0 } },
        ],
        anyOf: 'A ticket counts when any pick matches it.',
      },
    })
  })

  test('for a pick the read’s choices name in other words, come from its own read at Check, not as none', async () => {
    const RFH_AS_READ: Choice = { ...RFH, query: 'label:ready-for-human' }
    await picked([
      [CHECKOUT, [...matching(open(1, 'c'), CHECKOUT), ...matching(FINISHED, CHECKOUT)]],
      [RFH, [...matching(open(2, 'b'), CHECKOUT, RFH_AS_READ), ...matching(open(1, 'r'), RFH_AS_READ)]],
    ])
    await change()
    await atCheck()

    expect(await summary()).toMatchObject({
      milestone: {
        picks: [
          { name: 'Checkout v2', counts: { open: 3, finished: 2 } },
          { name: 'ready-for-human', counts: { open: 3, finished: 0 } },
        ],
      },
    })
  })

  test('for an incomplete read of the query, come from each pick’s own read at Check, not from the part it read', async () => {
    await pickBoth({ incomplete: true })
    await change()
    await atCheck()

    expect(await summary()).toMatchObject({
      milestone: {
        picks: [
          { name: 'Checkout v2', counts: { open: 1, finished: 2 } },
          { name: 'ready-for-human', counts: { open: 3, finished: 0 } },
        ],
      },
    })
  })

  test('for comparable work, come from each pick’s own read, as its chips’ pace does, though its query’s read says which tickets each matches', async () => {
    current = await team()
    const { fixture } = current
    fixture.reads[Q3_POLISH.query] = { tickets: open(1, 'q'), incomplete: false }
    fixture.reads[CHECKOUT.query] = { tickets: open(3, 'c'), incomplete: false }
    fixture.reads[RFH.query] = { tickets: open(5, 'r'), incomplete: false }
    fixture.reads[`${CHECKOUT.query} OR ${RFH.query}`] = { tickets: [...matching(open(3, 'c'), CHECKOUT), ...matching(open(1, 'r'), RFH)], incomplete: false }
    await connect(current)
    await pick(current, '2026-11-12T08:00:00Z', Q3_POLISH)
    await pick(current, '2026-11-12T08:01:00Z', CHECKOUT, 'comparableWork')
    await pick(current, '2026-11-12T08:02:00Z', RFH, 'comparableWork')
    await atCheck()

    expect(await summary()).toMatchObject({
      comparable: {
        picks: [
          { name: 'Checkout v2', counts: { open: 3, finished: 0 } },
          { name: 'ready-for-human', counts: { open: 5, finished: 0 } },
        ],
      },
    })
  })

  test('drop a pick’s failed read at Check once its query’s read says which tickets it matches', async () => {
    await pickBoth({ plain: true })
    const { reads } = scenario().fixture
    reads[RFH.query] = { failure: 'unavailable' }
    await change()
    await atCheck()
    expect(await summary()).toMatchObject({ flags: [{ of: 'Milestone query', flag: expect.stringMatching(/^ready-for-human couldn’t be read/) }] })

    reads[`${CHECKOUT.query} OR ${RFH.query}`] = {
      tickets: [...matching(open(1, 'c'), CHECKOUT), ...matching(FINISHED, CHECKOUT), ...matching(open(2, 'b'), CHECKOUT, RFH), ...matching(open(1, 'r'), RFH)],
      incomplete: false,
    }
    scenario().at('2026-11-12T10:00:00Z')
    await scenario().submit({ form: 'readAgain' })
    await change()
    await atCheck('2026-11-12T10:05:00Z')
    expect(await summary()).toMatchObject({ milestone: { picks: [{ counts: { open: 3, finished: 2 } }, { counts: { open: 3, finished: 0 } }] }, flags: [] })
  })
})

describe('the summary’s flags', () => {
  /** Connected, the milestone picked and read as `milestone`, comparable work picked as Q3 polish when read as `comparable`, and "Use these". */
  async function summaryWith(milestone: { tickets: Ticket[]; incomplete: boolean }, comparable?: { tickets: Ticket[]; incomplete: boolean }) {
    current = await team()
    const { fixture } = current
    fixture.reads[CHECKOUT.query] = milestone
    await connect(current)
    await pick(current, READ_AT)
    if (comparable) {
      fixture.reads[Q3_POLISH.query] = comparable
      await pick(current, READ_AT, Q3_POLISH, 'comparableWork')
    }
    return summary()
  }
  const FINISHED = finishedOn('f', '2026-11-10', 2)

  test('are none for a working setup', async () => {
    expect(await summaryWith({ tickets: [...open(3), ...FINISHED], incomplete: false }, { tickets: FINISHED, incomplete: false })).toMatchObject({ flags: [] })
  })

  test('say when the milestone query matches nothing', async () => {
    expect(await summaryWith({ tickets: [], incomplete: false })).toMatchObject({
      flags: [
        {
          of: 'Milestone query',
          flag: 'This query matches nothing: no open tickets, and none finished in the last 26 weeks. Check it picks out the milestone’s tickets.',
        },
      ],
    })
  })

  test('say when a read is incomplete, the milestone’s or comparable work’s', async () => {
    const view = await summaryWith({ tickets: open(3), incomplete: true }, { tickets: FINISHED, incomplete: true })
    const flag = 'GitHub gave only part of what this query matches, so its tickets aren’t counted. Narrow the query to read all of it.'
    expect(view).toMatchObject({
      flags: [
        { of: 'Milestone query', flag },
        { of: 'Comparable-work query', flag },
      ],
    })
  })

  test('are only the query flags, an incomplete read and a failed read: none for comparable work finishing nothing', async () => {
    expect(await summaryWith({ tickets: open(3), incomplete: false }, { tickets: open(2, 'c'), incomplete: false })).toMatchObject({ flags: [] })
  })
})

import { describe, expect, test } from 'vitest'
import { cannedConnector, demoConnector, type CannedFixture } from '../../src/connectors/canned.js'
import type { Choice, Failure, MarkedTicket } from '../../src/connectors/connector.js'
import type { Connection } from '../../src/model/connection.js'

// The canned connector: what Seam B tests read tickets through, with no tracker, token or network.

const FIXTURE: CannedFixture = {
  milestoneChoices: [
    { kind: 'milestone', choices: [{ kind: 'milestone', name: 'Launch', query: 'milestone:Launch' }], pastLimit: false },
    { kind: 'label', choices: [{ kind: 'label', name: 'checkout', query: 'label:checkout' }], pastLimit: true },
  ],
  reads: {
    'milestone:Launch': {
      tickets: [{ id: 'T1', finishedAt: '2026-10-20T09:00:00Z' }, { id: 'T2' }],
      incomplete: false,
    },
    'milestone:Beta': {
      tickets: [{ id: 'T3', finishedAt: '2026-09-30T23:59:59Z' }, { id: 'T4', finishedAt: '2026-10-01T00:00:00Z' }, { id: 'T5' }],
      incomplete: true,
    },
  },
}

const FAILURES: Failure[] = [
  { failure: 'invalidQuery', message: "The label 'nope' does not exist." },
  { failure: 'outOfScope' },
  { failure: 'notFound' },
  { failure: 'unauthorised' },
  { failure: 'unavailable' },
]

describe('canned connector', () => {
  test("a read returns its fixture's tickets for that query", async () => {
    const result = await cannedConnector(FIXTURE).read('milestone:Launch', '2026-10-01T00:00:00Z')

    expect(result).toEqual({
      ok: true,
      tickets: [{ id: 'T1', finishedAt: '2026-10-20T09:00:00Z' }, { id: 'T2' }],
      incomplete: false,
    })
  })

  test('a read whose query matches nothing returns an empty list, not a failure', async () => {
    const result = await cannedConnector(FIXTURE).read('milestone:Nothing', '2026-10-01T00:00:00Z')

    expect(result).toEqual({ ok: true, tickets: [], incomplete: false })
  })

  test('a read leaves out tickets finished before the instant given, keeping open ones and its incomplete flag', async () => {
    const result = await cannedConnector(FIXTURE).read('milestone:Beta', '2026-10-01T00:00:00Z')

    expect(result).toEqual({
      ok: true,
      tickets: [{ id: 'T4', finishedAt: '2026-10-01T00:00:00Z' }, { id: 'T5' }],
      incomplete: true,
    })
  })

  test.each(FAILURES)('a read returns $failure on cue', async (failure) => {
    const connector = cannedConnector({ ...FIXTURE, reads: { 'milestone:Launch': failure } })

    expect(await connector.read('milestone:Launch', '2026-10-01T00:00:00Z')).toEqual({ ok: false, ...failure })
  })

  test("milestone choices are the fixture's, one list per kind, each marked whether it is past the limit", async () => {
    expect(await cannedConnector(FIXTURE).milestoneChoices()).toEqual({
      ok: true,
      kinds: [
        { kind: 'milestone', choices: [{ kind: 'milestone', name: 'Launch', query: 'milestone:Launch' }], pastLimit: false },
        { kind: 'label', choices: [{ kind: 'label', name: 'checkout', query: 'label:checkout' }], pastLimit: true },
      ],
    })
  })

  test.each(FAILURES)('milestone choices return $failure on cue', async (failure) => {
    const connector = cannedConnector({ ...FIXTURE, milestoneChoices: failure })

    expect(await connector.milestoneChoices()).toEqual({ ok: false, ...failure })
  })
})

describe("canned connector's search of choices", () => {
  const EPICS: Choice[] = [
    { kind: 'epic', name: 'Card payments', query: 'parent-issue:1' },
    { kind: 'epic', name: 'Repayment plans', query: 'parent-issue:2' },
    { kind: 'epic', name: 'Payment methods', query: 'parent-issue:3' },
  ]

  test('finds among the searchable choices those with a word starting with each word typed, ignoring case', async () => {
    const found = await cannedConnector({ ...FIXTURE, searchable: { epic: EPICS } }).searchChoices('epic', 'PAY card')

    expect(found).toEqual({ ok: true, choices: [EPICS[0]] })
  })

  test('of a kind with no searchable choices finds among those milestone choices list', async () => {
    expect(await cannedConnector(FIXTURE).searchChoices('label', 'check')).toEqual({
      ok: true,
      choices: [{ kind: 'label', name: 'checkout', query: 'label:checkout' }],
    })
  })

  test('of a kind with no searchable choices finds nothing when milestone choices fail', async () => {
    const connector = cannedConnector({ ...FIXTURE, milestoneChoices: { failure: 'unavailable' } })

    expect(await connector.searchChoices('label', 'check')).toEqual({ ok: true, choices: [] })
  })

  test('returns the failure cued for its kind', async () => {
    const connector = cannedConnector({ ...FIXTURE, searchable: { epic: { failure: 'unauthorised' } } })

    expect(await connector.searchChoices('epic', 'pay')).toEqual({ ok: false, failure: 'unauthorised' })
  })
})

describe("canned connector's read of marked comments", () => {
  const MARKER = 'Forecaster usage record v1'
  const COMMENTED: MarkedTicket[] = [
    { id: 'T1', url: 'https://tracker.example/T1', finishedAt: '2026-11-01T10:00:00Z', comments: ['Looks good', `${MARKER}\n{}`] },
    { id: 'T2', url: 'https://tracker.example/T2', finishedAt: '2026-11-20T10:00:00Z', comments: [`  ${MARKER}\n{}`] },
    { id: 'T3', url: 'https://tracker.example/T3', finishedAt: '2026-11-25T10:00:00Z', comments: [`The ${MARKER} is in the docs.`] },
    { id: 'T4', url: 'https://tracker.example/T4', finishedAt: '2026-11-10T10:00:00Z', comments: [`${MARKER}\n{}`] },
  ]

  test('gives the tickets with a comment opening with the marker, newest finished first, with only those comments', async () => {
    const result = await cannedConnector({ ...FIXTURE, commented: COMMENTED }).markedTickets(MARKER, 10)

    expect(result).toEqual({
      ok: true,
      tickets: [
        { id: 'T2', url: 'https://tracker.example/T2', finishedAt: '2026-11-20T10:00:00Z', comments: [`  ${MARKER}\n{}`] },
        { id: 'T4', url: 'https://tracker.example/T4', finishedAt: '2026-11-10T10:00:00Z', comments: [`${MARKER}\n{}`] },
        { id: 'T1', url: 'https://tracker.example/T1', finishedAt: '2026-11-01T10:00:00Z', comments: [`${MARKER}\n{}`] },
      ],
      incomplete: false,
    })
  })

  test('stops at the cap, keeping the newest finished', async () => {
    const result = await cannedConnector({ ...FIXTURE, commented: COMMENTED }).markedTickets(MARKER, 2)

    expect(result.ok && result.tickets.map(({ id }) => id)).toEqual(['T2', 'T4'])
  })

  test('gives an open parent with the marker after the finished ones, past the cap, as the trackers do', async () => {
    const parent: MarkedTicket = {
      id: 'P1',
      url: 'https://tracker.example/P1',
      leaves: [{ id: 'T4', finishedAt: '2026-11-10T10:00:00Z' }],
      comments: [`${MARKER}\n{}`],
    }
    const result = await cannedConnector({ ...FIXTURE, commented: [parent, ...COMMENTED] }).markedTickets(MARKER, 2)

    expect(result.ok && result.tickets.map(({ id }) => id)).toEqual(['T2', 'T4', 'P1'])
  })

  test('with no commented tickets in its fixture gives an empty list, not a failure', async () => {
    expect(await cannedConnector(FIXTURE).markedTickets(MARKER, 10)).toEqual({ ok: true, tickets: [], incomplete: false })
  })

  test.each(FAILURES)('returns $failure on cue', async (failure) => {
    expect(await cannedConnector({ ...FIXTURE, commented: failure }).markedTickets(MARKER, 10)).toEqual({ ok: false, ...failure })
  })
})

describe('a canned read of tickets by ref', () => {
  const COMMENTED: MarkedTicket[] = [
    { id: 'T1', url: 'https://tracker.example/T1', finishedAt: '2026-11-01T10:00:00Z', comments: [] },
    { id: 'T4', url: 'https://tracker.example/T4', finishedAt: '2026-11-10T10:00:00Z', comments: ['Looks good'] },
  ]

  test('gives the commented tickets whose urls end with the refs, whatever their comments, in the refs’ order', async () => {
    const result = await cannedConnector({ ...FIXTURE, commented: COMMENTED }).ticketsByRef(['T4', 'T9', 'T1'])

    expect(result).toEqual({
      ok: true,
      tickets: [
        { id: 'T4', url: 'https://tracker.example/T4', finishedAt: '2026-11-10T10:00:00Z' },
        { id: 'T1', url: 'https://tracker.example/T1', finishedAt: '2026-11-01T10:00:00Z' },
      ],
    })
  })

  test('gives a parent its leaves', async () => {
    const parent = { id: 'P1', url: 'https://tracker.example/P1', leaves: [{ id: 'T4' }] }

    expect(await cannedConnector({ ...FIXTURE, commented: [{ ...parent, comments: [] }] }).ticketsByRef(['P1'])).toEqual({ ok: true, tickets: [parent] })
  })

  test.each(FAILURES)('returns $failure on cue', async (failure) => {
    expect(await cannedConnector({ ...FIXTURE, commented: failure }).ticketsByRef(['T1'])).toEqual({ ok: false, ...failure })
  })
})

describe("demo mode's connector", () => {
  const REPO: Connection = { tracker: 'github', owner: 'shop-team', repo: 'shop' }

  /** Each choice's query reads synthetic tickets. */
  async function expectEachReadsTickets(connector: ReturnType<typeof demoConnector>, choices: Choice[]): Promise<void> {
    for (const choice of choices) {
      const read = await connector.read(choice.query, '2026-01-01T00:00:00Z')
      if (!read.ok) throw new Error(`read of ${choice.query} failed: ${read.failure}`)
      expect(read.tickets.length).toBeGreaterThan(0)
      expect(read.tickets.every((ticket) => ticket.id.startsWith('synthetic-'))).toBe(true)
    }
  }

  test('offers milestones and labels, each of whose queries reads synthetic tickets, and epics past the limit', async () => {
    const connector = demoConnector(REPO, 'any-token')

    const choices = await connector.milestoneChoices()

    if (!choices.ok) throw new Error(`milestone choices failed: ${choices.failure}`)
    expect(choices.kinds.map(({ kind, choices, pastLimit }) => ({ kind, count: choices.length, pastLimit }))).toEqual([
      { kind: 'epic', count: 100, pastLimit: true },
      { kind: 'milestone', count: 3, pastLimit: false },
      { kind: 'label', count: 5, pastLimit: false },
    ])
    // The fixture is JSON, which types no kind: every choice is of its list's kind.
    for (const { kind, choices: ofKind } of choices.kinds) expect(ofKind.map((choice) => choice.kind)).toEqual(ofKind.map(() => kind))
    const listed = choices.kinds.slice(1).flatMap((kind) => kind.choices)
    expect(listed.map((choice) => choice.name)).toEqual([
      'Synthetic launch',
      'Synthetic beta',
      'Payments v2',
      'payments',
      'repayments',
      'checkout',
      'bug',
      'platform',
    ])
    await expectEachReadsTickets(connector, listed)
  })

  test('finds payment epics past the first 100 by search, each reading synthetic tickets', async () => {
    const connector = demoConnector(REPO, 'any-token')

    const found = await connector.searchChoices('epic', 'payment')

    if (!found.ok) throw new Error(`search failed: ${found.failure}`)
    expect(found.choices.map((choice) => choice.name)).toEqual(['Epic: payment methods', 'Epic: card payments'])
    expect(found.choices.map((choice) => choice.kind)).toEqual(['epic', 'epic'])
    await expectEachReadsTickets(connector, found.choices)
  })
})

describe("demo mode's milestone “Synthetic launch”", () => {
  const REPO: Connection = { tracker: 'github', owner: 'shop-team', repo: 'shop' }

  /** Each of the milestone's finished tickets, with the setup (model and effort) of each run its usage comments record. */
  async function finishedWithRuns() {
    const connector = demoConnector(REPO, 'any-token')
    const read = await connector.read('milestone:"Synthetic launch"', '2026-01-01T00:00:00Z')
    const marked = await connector.markedTickets?.('Forecaster usage record', 100)
    if (!read.ok || !marked?.ok) throw new Error('the demo read failed')
    return read.tickets
      .filter(({ finishedAt }) => finishedAt !== undefined)
      .map(({ id, finishedAt }) => {
        const commented = marked.tickets.find((ticket) => ticket.id === id)
        const runs = (commented?.comments ?? []).map((body) => JSON.parse(body.slice(body.indexOf('{'), body.lastIndexOf('}') + 1)))
        return { id, finishedAt, commented, runs }
      })
  }

  test('has finished tickets with usage comments, so spent so far and the export’s per-ticket figures show (spec #627)', async () => {
    const finished = await finishedWithRuns()
    const setups = finished.map(({ runs }) => [...new Set(runs.map((run) => `${run.models[0].id} ${run.effort}`))].sort())

    expect(setups).toEqual([
      // one with no usage comments, which spent so far estimates; one of another setup; six of one setup, enough to
      // offer its measured usage; and one worked with mixed setups
      [],
      ['claude-sonnet-5-5 high'],
      ...Array.from({ length: 6 }, () => ['claude-opus-5-5 medium']),
      ['claude-opus-5-5 medium', 'claude-sonnet-5-5 high'],
    ])
  })

  test('each commented one is the ticket the milestone reads, finished when it says, shown as an issue, its runs its own', async () => {
    const commented = (await finishedWithRuns()).filter(({ commented }) => commented)
    const runIds = commented.flatMap(({ runs }) => runs.map(({ runId }) => runId))

    for (const { finishedAt, commented: ticket, runs } of commented) {
      expect(ticket?.finishedAt).toBe(finishedAt)
      expect(ticket?.url).toMatch(/^https:\/\/github\.com\/shop-team\/shop\/issues\/\d+$/)
      for (const run of runs) expect(Date.parse(run.timestamp)).toBeLessThanOrEqual(Date.parse(finishedAt ?? ''))
    }
    expect(new Set(commented.map(({ commented: ticket }) => ticket?.url)).size).toBe(commented.length)
    expect(new Set(runIds).size).toBe(runIds.length)
  })

  test('its tickets’ measured usage differs from ticket to ticket', async () => {
    const tokens = (await finishedWithRuns()).flatMap(({ runs }) => runs.map((run) => run.models[0].tokens.cacheRead))

    expect(new Set(tokens).size).toBeGreaterThan(5)
  })
})

describe("demo mode's connector, refusing on cue", () => {
  test.each([
    ['the token `refused`', { tracker: 'github', owner: 'shop-team', repo: 'shop' }, 'refused', 'unauthorised'],
    [
      'the token `refused`, on Jira',
      { tracker: 'jira', site: 'shop.atlassian.net', projectKey: 'SHOP', email: 'em@shop.example' },
      ' refused ',
      'unauthorised',
    ],
    ['a repo named `unknown`', { tracker: 'github', owner: 'shop-team', repo: 'unknown' }, 'any-token', 'notFound'],
    ['a project named `unknown`', { tracker: 'jira', site: 'shop.atlassian.net', projectKey: 'UNKNOWN', email: 'em@shop.example' }, 'any-token', 'notFound'],
  ] as const)('%s is refused by every call', async (_, connection, token, failure) => {
    const connector = demoConnector(connection, token)

    expect(await connector.milestoneChoices()).toEqual({ ok: false, failure })
    expect(await connector.searchChoices('epic', 'payment')).toEqual({ ok: false, failure })
    expect(await connector.read('milestone:"Synthetic launch"', '2026-01-01T00:00:00Z')).toEqual({ ok: false, failure })
    expect(await connector.markedTickets?.('Forecaster usage record v1', 10)).toEqual({ ok: false, failure })
    expect(await connector.ticketsByRef?.(['313'])).toEqual({ ok: false, failure })
  })
})

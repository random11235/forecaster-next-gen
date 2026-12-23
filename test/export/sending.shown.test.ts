import { afterEach, describe, expect, test, vi } from 'vitest'
import { openSending, type ExportSettingsStore, type FigureSet } from '../../src/export/exporting.js'
import { openMemorySecrets } from '../../src/secrets/memorySecrets.js'

// The export/ seam (#634): sending the figures of each forecast shown, and the status the Export page shows. Opened on
// an in-memory settings store, openMemorySecrets, a canned fetch and a clock, and driven with a hand-written figure set.

const TEAM = 'team'
const KEY = 'Basic c2VjcmV0LWtleQ=='
const ENDPOINT = 'https://otlp.example.com/otlp'

const SET: FigureSet = {
  at: '2026-12-23T09:00:00Z',
  day: '2026-12-23',
  team: 'Shop',
  milestone: 'Checkout v2',
  release: '6.1.0',
  figures: [
    { figure: 'finishDate', percent: 85, date: '2027-02-02' },
    { figure: 'ticketsRemaining', count: 30 },
  ],
}

/** The export opened on a fetch answering each request with what `answers` gives next, the clock reading `now`. */
function opened(answers: ((init: RequestInit) => Promise<Response>)[] = []) {
  const sent: { url: string; init: RequestInit }[] = []
  const endpoints = new Map<string, string>()
  const store: ExportSettingsStore = {
    exportEndpoint: (teamId) => endpoints.get(teamId),
    saveExportEndpoint: (teamId, endpoint) => void (endpoint === undefined ? endpoints.delete(teamId) : endpoints.set(teamId, endpoint)),
  }
  const fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    sent.push({ url: String(url), init: init ?? {} })
    return (answers.shift() ?? (async () => new Response('{}', { status: 200 })))(init ?? {})
  }) as typeof globalThis.fetch
  const clock = { now: '2026-12-23T09:00:00.000Z' }
  const secrets = openMemorySecrets()
  const sending = openSending({ store, secrets, fetch, now: () => new Date(clock.now) })
  return { sending, sent, clock, secrets }
}

const refused = async () => new Response('', { status: 401 })
const unreachable = async (): Promise<Response> => {
  throw new Error(`fetch failed for ${ENDPOINT} with ${KEY}`)
}

afterEach(() => {
  vi.useRealTimers()
})

describe('a forecast shown', () => {
  test('sends its figures once each showing, to the endpoint’s /v1/metrics with the key, the same figures again included', async () => {
    const { sending, sent } = opened()
    await sending.turnOn(TEAM, { endpoint: ENDPOINT, key: KEY })

    await sending.sendShown(TEAM, SET)
    await sending.sendShown(TEAM, SET)

    expect(sent.map(({ url }) => url)).toEqual([`${ENDPOINT}/v1/metrics`, `${ENDPOINT}/v1/metrics`])
    expect(sent[1]?.init.body).toEqual(sent[0]?.init.body)
    expect(new Headers(sent[0]?.init.headers).get('authorization')).toBe(KEY)
  })

  test('sends nothing with the export off, and notes no send', async () => {
    const { sending, sent } = opened()

    await sending.sendShown(TEAM, SET)

    expect(sent).toEqual([])
    expect(sending.statusOf(TEAM)).toEqual({})
  })

  test('sends nothing once the export is turned off', async () => {
    const { sending, sent } = opened()
    await sending.turnOn(TEAM, { endpoint: ENDPOINT, key: KEY })
    await sending.turnOff(TEAM)

    await sending.sendShown(TEAM, SET)

    expect(sent).toEqual([])
  })

  test('a failed send is not sent again until the next showing, which sends again: there is no queue', async () => {
    const { sending, sent } = opened([refused])
    await sending.turnOn(TEAM, { endpoint: ENDPOINT, key: KEY })

    await sending.sendShown(TEAM, SET)
    expect(sent).toHaveLength(1)

    await sending.sendShown(TEAM, SET)
    expect(sent).toHaveLength(2)
  })

  test('gives up a send with no answer in 10 seconds, noting it', async () => {
    vi.useFakeTimers()
    // the fetch never answers, but rejects when its signal gives it up, as a real one does
    const silent = async ({ signal }: RequestInit) =>
      new Promise<Response>((_, reject) => signal?.addEventListener('abort', () => reject(new Error('aborted'))))
    const { sending, clock } = opened([silent])
    await sending.turnOn(TEAM, { endpoint: ENDPOINT, key: KEY })
    const sent = sending.sendShown(TEAM, SET)
    clock.now = '2026-12-23T09:00:10.000Z'
    await vi.advanceTimersByTimeAsync(10_000)
    await sent

    expect(sending.statusOf(TEAM)).toEqual({
      failed: { at: '2026-12-23T09:00:10.000Z', said: 'otlp.example.com didn’t answer within 10 seconds.' },
    })
  })

  test('never rejects, a keychain that won’t give the key noted as the send that failed', async () => {
    const { sending, secrets, sent } = opened()
    await sending.turnOn(TEAM, { endpoint: ENDPOINT, key: KEY })
    vi.spyOn(secrets, 'read').mockRejectedValue(new Error('Couldn’t read the export key for team team from the keychain.'))

    await expect(sending.sendShown(TEAM, SET)).resolves.toBeUndefined()

    expect(sent).toEqual([])
    expect(sending.statusOf(TEAM).failed?.said).toBe('Couldn’t read the export key for team team from the keychain.')
  })
})

describe('the status', () => {
  test('says when the last send worked', async () => {
    const { sending, clock } = opened()
    await sending.turnOn(TEAM, { endpoint: ENDPOINT, key: KEY })

    await sending.sendShown(TEAM, SET)
    clock.now = '2026-12-23T10:30:00.000Z'
    await sending.sendShown(TEAM, SET)

    expect(sending.statusOf(TEAM)).toEqual({ taken: { at: '2026-12-23T10:30:00.000Z', said: 'otlp.example.com took the 2 figures.' } })
  })

  test('says what went wrong at the last send that didn’t, beside the last that worked, without the key', async () => {
    const { sending, clock } = opened([async () => new Response('{}'), refused, unreachable])
    await sending.turnOn(TEAM, { endpoint: ENDPOINT, key: KEY })

    await sending.sendShown(TEAM, SET)
    clock.now = '2026-12-23T10:00:00.000Z'
    await sending.sendShown(TEAM, SET)
    clock.now = '2026-12-23T11:00:00.000Z'
    await sending.sendShown(TEAM, SET)

    const status = sending.statusOf(TEAM)
    expect(status).toEqual({
      taken: { at: '2026-12-23T09:00:00.000Z', said: 'otlp.example.com took the 2 figures.' },
      failed: { at: '2026-12-23T11:00:00.000Z', said: 'Couldn’t reach otlp.example.com. Check the address, and that this computer is online.' },
    })
    expect(JSON.stringify(status)).not.toContain('c2VjcmV0')
  })

  test('notes the test button’s send as a send', async () => {
    const { sending } = opened([refused])
    await sending.turnOn(TEAM, { endpoint: ENDPOINT, key: KEY })

    await sending.test(TEAM, SET)

    expect(sending.statusOf(TEAM).failed?.said).toBe('otlp.example.com refused the figures: it answered HTTP 401. Check the key.')
  })

  test('notes no send still waiting when the export is turned off', async () => {
    let answer: (response: Response) => void = () => {}
    const { sending, sent } = opened([async () => new Promise<Response>((resolve) => (answer = resolve))])
    await sending.turnOn(TEAM, { endpoint: ENDPOINT, key: KEY })

    const waiting = sending.sendShown(TEAM, SET)
    await vi.waitFor(() => expect(sent).toHaveLength(1))
    await sending.turnOff(TEAM)
    answer(new Response('{}'))
    await waiting

    expect(sending.statusOf(TEAM)).toEqual({})
  })

  test('is each team’s own, and forgotten when the export is turned off', async () => {
    const { sending } = opened()
    await sending.turnOn(TEAM, { endpoint: ENDPOINT, key: KEY })
    await sending.sendShown(TEAM, SET)

    expect(sending.statusOf('other team')).toEqual({})
    await sending.turnOff(TEAM)
    expect(sending.statusOf(TEAM)).toEqual({})
  })
})

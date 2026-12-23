import { afterEach, describe, expect, test, vi } from 'vitest'
import { openSending, type ExportSettingsStore, type FigureSet } from '../../src/export/exporting.js'
import { openMemorySecrets } from '../../src/secrets/memorySecrets.js'

// The export/ seam (#633): sending the figures to a metrics endpoint, OTLP over HTTP with JSON bodies. Opened on an
// in-memory settings store, openMemorySecrets and a canned fetch, and driven with a hand-written figure set; each test
// reads the requests the fetch was sent, and what was stored and kept where.

const TEAM = 'team'
const KEY = 'Basic c2VjcmV0LWtleQ=='

const SET: FigureSet = {
  at: '2026-12-23T09:00:00Z',
  day: '2026-12-23',
  team: 'Shop',
  milestone: 'Checkout v2',
  release: '6.1.0',
  figures: [
    { figure: 'finishDate', percent: 85, date: '2027-02-02' },
    { figure: 'ticketsRemaining', count: 30 },
    { figure: 'cost', percent: 85, dollars: 1585.405 },
    { figure: 'spentSoFar', percent: 85, dollars: 412.5 },
    {
      figure: 'ticketUsage',
      ticket: '#12',
      setup: { harness: 'claudeCode', model: 'claude-opus-5-5', effort: 'medium' },
      tokenKind: 'cacheRead',
      tokens: 2000000,
    },
  ],
}

type Sent = { url: string; init: RequestInit }

/** An in-memory settings store, as the SQLite file keeps them: the endpoint by team. */
function memoryStore(): ExportSettingsStore & { endpoints: Map<string, string> } {
  const endpoints = new Map<string, string>()
  return {
    endpoints,
    exportEndpoint: (teamId) => endpoints.get(teamId),
    saveExportEndpoint: (teamId, endpoint) => void (endpoint === undefined ? endpoints.delete(teamId) : endpoints.set(teamId, endpoint)),
  }
}

/** The export opened on a fetch answering `answer` to each request, which it keeps. */
function opened(answer: (sent: Sent) => Promise<Response> = async () => new Response('{}', { status: 200 })) {
  const sent: Sent[] = []
  const store = memoryStore()
  const secrets = openMemorySecrets()
  const fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const one = { url: String(url), init: init ?? {} }
    sent.push(one)
    return answer(one)
  }) as typeof globalThis.fetch
  return { sending: openSending({ store, secrets, fetch }), sent, store, secrets }
}

/** The JSON body of a request sent. */
const bodyOf = ({ init }: Sent) => JSON.parse(String(init.body))

/** An OTLP attribute list as an object, each value as it was sent. */
const attributes = (list: { key: string; value: Record<string, unknown> }[] = []) =>
  Object.fromEntries(list.map(({ key, value }) => [key, Object.values(value)[0]]))

afterEach(() => {
  vi.useRealTimers()
})

describe('the switch', () => {
  test('is off until turned on, and a test while off sends nothing', async () => {
    const { sending, sent } = opened()

    expect(sending.switchOf(TEAM)).toEqual({ on: false })
    expect(await sending.test(TEAM, SET)).toMatchObject({ kind: 'off' })
    expect(sent).toEqual([])
  })

  test('turned on, keeps the endpoint in the settings and the key as the team’s named secret, and nowhere else', async () => {
    const { sending, store, secrets } = opened()

    expect(await sending.turnOn(TEAM, { endpoint: ' https://otlp.example.com/otlp ', key: KEY })).toEqual({ kind: 'on' })

    expect(sending.switchOf(TEAM)).toEqual({ on: true, endpoint: 'https://otlp.example.com/otlp' })
    expect([...store.endpoints.values()]).toEqual(['https://otlp.example.com/otlp'])
    expect(await secrets.read(TEAM, 'exportKey')).toBe(KEY)
  })

  test('turned off, forgets the endpoint and deletes the key', async () => {
    const { sending, store, secrets } = opened()
    await sending.turnOn(TEAM, { endpoint: 'https://otlp.example.com', key: KEY })

    expect(await sending.turnOff(TEAM)).toEqual({ kind: 'off' })

    expect(sending.switchOf(TEAM)).toEqual({ on: false })
    expect(store.endpoints.size).toBe(0)
    expect(await secrets.read(TEAM, 'exportKey')).toBeUndefined()
  })

  test('a keychain that won’t delete the key leaves the export on, saying so', async () => {
    const { store, secrets } = opened()
    const failing = {
      ...secrets,
      delete: async () => {
        throw new Error('The OS keychain couldn’t delete the metrics endpoint’s key for team "team".')
      },
    }
    const sending = openSending({ store, secrets: failing, fetch: globalThis.fetch })
    await sending.turnOn(TEAM, { endpoint: 'https://otlp.example.com', key: KEY })

    expect(await sending.turnOff(TEAM)).toEqual({ kind: 'notOff', why: expect.stringContaining('couldn’t delete') })
    expect(sending.switchOf(TEAM)).toEqual({ on: true, endpoint: 'https://otlp.example.com' })
  })

  test.each([
    ['no address', ''],
    ['an address with no scheme', 'otlp.example.com'],
    ['another scheme', 'ftp://otlp.example.com'],
    ['a script', 'javascript:alert(1)'],
  ])('refuses %s, giving back the endpoint as typed, and keeps nothing', async (_, endpoint) => {
    const { sending, store, secrets } = opened()

    const turned = await sending.turnOn(TEAM, { endpoint, key: KEY })

    expect(turned).toEqual({ kind: 'refused', endpoint, why: expect.stringContaining('http or https') })
    expect(sending.switchOf(TEAM)).toEqual({ on: false })
    expect(store.endpoints.size).toBe(0)
    expect(await secrets.read(TEAM, 'exportKey')).toBeUndefined()
  })

  test('refuses an address carrying a user or password, which would keep a secret in the settings', async () => {
    const { sending, store } = opened()

    const turned = await sending.turnOn(TEAM, { endpoint: 'https://user:pass@otlp.example.com', key: '' })

    expect(turned).toMatchObject({ kind: 'refused', endpoint: 'https://user:pass@otlp.example.com', why: expect.stringContaining('key') })
    expect(store.endpoints.size).toBe(0)
  })

  test('a keychain that won’t keep the key leaves the export off, saying so without the key', async () => {
    const { store, secrets } = opened()
    const failing = {
      ...secrets,
      save: async () => {
        throw new Error('The OS keychain couldn’t save the metrics endpoint’s key for team "team".')
      },
    }
    const sending = openSending({ store, secrets: failing, fetch: globalThis.fetch })

    const turned = await sending.turnOn(TEAM, { endpoint: 'https://otlp.example.com', key: KEY })

    expect(turned).toEqual({ kind: 'refused', endpoint: 'https://otlp.example.com', why: expect.stringContaining('keychain') })
    expect(JSON.stringify(turned)).not.toContain(KEY)
    expect(store.endpoints.size).toBe(0)
  })
})

describe('the test button', () => {
  test('posts JSON to the endpoint’s /v1/metrics, the key in the Authorization header alone', async () => {
    const { sending, sent } = opened()
    await sending.turnOn(TEAM, { endpoint: 'https://otlp.example.com/otlp/', key: KEY })

    expect(await sending.test(TEAM, SET)).toMatchObject({ kind: 'taken' })

    expect(sent).toHaveLength(1)
    expect(sent[0]?.url).toBe('https://otlp.example.com/otlp/v1/metrics')
    expect(sent[0]?.init.method).toBe('POST')
    expect(sent[0]?.init.headers).toEqual({ 'Content-Type': 'application/json', Authorization: KEY })
    expect(sent[0]?.init.redirect).toBe('manual')
    expect(String(sent[0]?.init.body)).not.toContain('c2VjcmV0LWtleQ')
  })

  test('with no key typed, sends no Authorization header, as a collector on the EM’s own network may want', async () => {
    const { sending, sent } = opened()
    await sending.turnOn(TEAM, { endpoint: 'http://localhost:4318', key: '' })

    await sending.test(TEAM, SET)

    expect(sent[0]?.url).toBe('http://localhost:4318/v1/metrics')
    expect(sent[0]?.init.headers).toEqual({ 'Content-Type': 'application/json' })
  })

  test('names the team and milestone as resource attributes, with the release that made the forecast', async () => {
    const { sending, sent } = opened()
    await sending.turnOn(TEAM, { endpoint: 'https://otlp.example.com', key: KEY })

    await sending.test(TEAM, SET)

    const [resourceMetrics] = bodyOf(sent[0]!).resourceMetrics
    expect(attributes(resourceMetrics.resource.attributes)).toEqual({
      'service.name': 'forecaster',
      'service.version': '6.1.0',
      'forecaster.team.name': 'Shop',
      'forecaster.milestone.name': 'Checkout v2',
    })
  })

  test('sends every figure as a gauge named from export/’s list, at the instant it was forecast', async () => {
    const { sending, sent } = opened()
    await sending.turnOn(TEAM, { endpoint: 'https://otlp.example.com', key: KEY })

    await sending.test(TEAM, SET)

    const metrics = bodyOf(sent[0]!).resourceMetrics[0].scopeMetrics[0].metrics
    expect(metrics.map(({ name, unit }: { name: string; unit: string }) => [name, unit])).toEqual([
      ['forecaster.milestone.finish_date', 's'],
      ['forecaster.milestone.tickets_remaining', '{ticket}'],
      ['forecaster.milestone.cost', 'USD'],
      ['forecaster.milestone.spent_so_far', 'USD'],
      ['forecaster.ticket.token_usage', '{token}'],
    ])
    for (const metric of metrics) expect(metric.gauge.dataPoints[0].timeUnixNano).toBe(String(BigInt(Date.parse(SET.at)) * 1_000_000n))
  })

  test('sends a finish date as Unix seconds, a count whole, and an amount to the cent, with its confidence level', async () => {
    const { sending, sent } = opened()
    await sending.turnOn(TEAM, { endpoint: 'https://otlp.example.com', key: KEY })

    await sending.test(TEAM, SET)

    const points = bodyOf(sent[0]!).resourceMetrics[0].scopeMetrics[0].metrics.map(
      ({ gauge }: { gauge: { dataPoints: { asInt?: string; asDouble?: number; attributes: never }[] } }) => {
        const [{ asInt, asDouble, attributes: list }] = gauge.dataPoints as [{ asInt?: string; asDouble?: number; attributes: never }]
        return { value: asInt ?? asDouble, attributes: attributes(list) }
      },
    )
    expect(points.slice(0, 4)).toEqual([
      { value: String(Date.parse('2027-02-02T00:00:00Z') / 1000), attributes: { 'forecaster.confidence_level': '85' } },
      { value: '30', attributes: {} },
      { value: 1585.41, attributes: { 'forecaster.confidence_level': '85' } },
      { value: 412.5, attributes: { 'forecaster.confidence_level': '85', 'forecaster.qualifier': 'estimated' } },
    ])
  })

  test('names a ticket’s figure by its key, its agent setup and its token kind as attributes', async () => {
    const { sending, sent } = opened()
    await sending.turnOn(TEAM, { endpoint: 'https://otlp.example.com', key: KEY })

    await sending.test(TEAM, SET)

    const usage = bodyOf(sent[0]!).resourceMetrics[0].scopeMetrics[0].metrics[4].gauge.dataPoints[0]
    expect(usage.asDouble).toBe(2000000)
    expect(attributes(usage.attributes)).toEqual({
      'forecaster.ticket.key': '#12',
      'forecaster.agent_setup.harness': 'claudeCode',
      'forecaster.agent_setup.model': 'claude-opus-5-5',
      'forecaster.agent_setup.effort': 'medium',
      'gen_ai.token.type': 'cache_read',
    })
  })

  test('marks a subscription’s cost beyond the horizon more_than, and its spent so far, at no level, estimated', async () => {
    const { sending, sent } = opened()
    await sending.turnOn(TEAM, { endpoint: 'https://otlp.example.com', key: KEY })
    const figures: FigureSet['figures'] = [
      { figure: 'cost', percent: 95, dollars: 1200, moreThan: true },
      { figure: 'spentSoFar', dollars: 0 },
    ]

    await sending.test(TEAM, { ...SET, figures })

    const points = bodyOf(sent[0]!)
      .resourceMetrics[0].scopeMetrics[0].metrics.flatMap(({ gauge }: { gauge: { dataPoints: never[] } }) => gauge.dataPoints)
      .map(({ attributes: list }: { attributes: never }) => attributes(list))
    expect(points).toEqual([{ 'forecaster.confidence_level': '95', 'forecaster.qualifier': 'more_than' }, { 'forecaster.qualifier': 'estimated' }])
  })

  test('gives each figure of a name its own data point under one gauge, a ticket’s price beside its usage', async () => {
    const { sending, sent } = opened()
    await sending.turnOn(TEAM, { endpoint: 'https://otlp.example.com', key: KEY })
    const setup = { harness: 'claudeCode', model: 'claude-opus-5-5', effort: 'medium' }
    const figures: FigureSet['figures'] = [
      { figure: 'ticketsFinished', count: 12 },
      { figure: 'ticketsFinishedWithUsage', count: 9 },
      { figure: 'ticketUsagePriced', ticket: '#12', setup, dollars: 3.374 },
      { figure: 'ticketUsagePriced', ticket: 'ABC-7', setup, dollars: 1 },
    ]

    await sending.test(TEAM, { ...SET, figures })

    const metrics = bodyOf(sent[0]!).resourceMetrics[0].scopeMetrics[0].metrics
    expect(
      metrics.map(({ name, gauge }: { name: string; gauge: { dataPoints: { asInt?: string; asDouble?: number }[] } }) => [
        name,
        gauge.dataPoints.map((point) => point.asInt ?? point.asDouble),
      ]),
    ).toEqual([
      ['forecaster.milestone.tickets_finished', ['12']],
      ['forecaster.milestone.tickets_finished_with_usage', ['9']],
      ['forecaster.ticket.usage_priced', [3.37, 1]],
    ])
    expect(attributes(metrics[2].gauge.dataPoints[1].attributes)).toEqual({
      'forecaster.ticket.key': 'ABC-7',
      'forecaster.agent_setup.harness': 'claudeCode',
      'forecaster.agent_setup.model': 'claude-opus-5-5',
      'forecaster.agent_setup.effort': 'medium',
    })
  })

  test('with no forecast to send, sends nothing and says so', async () => {
    const { sending, sent } = opened()
    await sending.turnOn(TEAM, { endpoint: 'https://otlp.example.com', key: KEY })

    expect(await sending.test(TEAM, undefined)).toMatchObject({ kind: 'nothingToSend' })
    expect(sent).toEqual([])
  })
})

describe('what the test says', () => {
  /** The export, turned on, tested against a fetch answering `answer`. */
  async function tested(answer: (sent: Sent) => Promise<Response>) {
    const { sending } = opened(answer)
    await sending.turnOn(TEAM, { endpoint: 'https://otlp.example.com', key: KEY })
    return sending.test(TEAM, SET)
  }

  test('the platform took the figures, counting them', async () => {
    expect(await tested(async () => new Response('{"partialSuccess":{}}', { status: 200 }))).toEqual({
      kind: 'taken',
      said: 'otlp.example.com took the 5 figures.',
    })
  })

  test('refused, with the platform’s status, and told to check the key where it refuses it', async () => {
    const result = await tested(async () => new Response('bad key', { status: 401 }))

    expect(result).toEqual({ kind: 'failed', why: 'refused', said: 'otlp.example.com refused the figures: it answered HTTP 401. Check the key.' })
  })

  test('taken, where the platform answers 2xx with a body that isn’t OTLP’s', async () => {
    expect(await tested(async () => new Response('ok', { status: 202 }))).toMatchObject({ kind: 'taken' })
  })

  test('refused in part, where the platform says it rejected some of the figures', async () => {
    const answer = async () => new Response('{"partialSuccess":{"rejectedDataPoints":"2","errorMessage":"bad"}}', { status: 200 })

    expect(await tested(answer)).toEqual({ kind: 'failed', why: 'refused', said: expect.stringContaining('refused 2 of the 5') })
  })

  test('a redirect is refused, not followed, so the key is never sent on to another address', async () => {
    expect(await tested(async () => new Response(null, { status: 307, headers: { Location: 'https://elsewhere.example.com' } }))).toMatchObject({
      kind: 'failed',
      why: 'refused',
    })
  })

  test('unreachable, without the fetch’s own error, which might quote the address or the key', async () => {
    const result = await tested(async () => {
      throw new TypeError(`fetch failed: ${KEY}`)
    })

    expect(result).toEqual({
      kind: 'failed',
      why: 'unreachable',
      said: 'Couldn’t reach otlp.example.com. Check the address, and that this computer is online.',
    })
  })

  test('no answer in 10 seconds, the request then given up', async () => {
    vi.useFakeTimers()
    let aborted = false
    const result = tested(
      ({ init }) =>
        new Promise((_, reject) =>
          init.signal?.addEventListener('abort', () => {
            aborted = true
            reject(new DOMException('aborted', 'AbortError'))
          }),
        ),
    )

    await vi.advanceTimersByTimeAsync(9_999)
    expect(aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(1)

    expect(await result).toEqual({ kind: 'failed', why: 'noAnswer', said: 'otlp.example.com didn’t answer within 10 seconds.' })
  })
})

import { describe, expect, test } from 'vitest'
import type { CatalogueModel, CostEdit, CostForecastInput } from '../../src/cost/index.js'
import { costingForTest, NOW, type CostingForTest } from './costingForTest.js'

// Prices following models.dev (spec #451, ticket #459): the catalogue fetched through a canned price source, on a
// clock the test moves; a metered setup's model's prices saved as fetched, typed over, stale, or no longer listed.

const OPUS: CatalogueModel = {
  provider: 'anthropic',
  id: 'claude-opus-5-5',
  name: 'Claude Opus 5.5',
  prices: { input: 5, output: 25, cacheWrite: 6.25, cacheRead: 0.5 },
}
const HAIKU: CatalogueModel = {
  provider: 'anthropic',
  id: 'claude-haiku-5-5',
  name: 'Claude Haiku 5.5',
  prices: { input: 1, output: 5, cacheWrite: undefined, cacheRead: undefined },
}
const listing = (...models: CatalogueModel[]) => ({ ok: true as const, models })

const ADD_OPUS: CostEdit = { kind: 'addSetup', harness: 'claudeCode', effort: 'medium', provider: '', model: '', pick: 'anthropic/claude-opus-5-5' }
const range = (low: number) => ({ low: String(low), high: String(low) })
/** $1.50 a ticket at OPUS's prices. */
const USAGE = { input: range(100_000), output: range(20_000), cacheWrite: range(0), cacheRead: range(1_000_000) }
const BLANK = { input: '', output: '', cacheWrite: '', cacheRead: '' }

const hoursAfter = (hours: number) => new Date(Date.parse(NOW) + hours * 3_600_000).toISOString().replace('.000Z', 'Z')

async function submitted(costing: CostingForTest, ...edits: CostEdit[]) {
  let last
  for (const edit of edits) last = await costing.submit(costing.context, edit)
  return last
}

const view = (costing: CostingForTest) => costing.agentSetupsView(costing.context, { setup: 1 })
const priced = async (costing: CostingForTest) => (await view(costing)).form?.pricesShown

const input = (costing: CostingForTest): CostForecastInput => ({
  context: costing.context,
  trials: [{ remaining: 10, finishPeriod: 2 }],
  seed: 1,
  startDate: '2026-12-07',
  periodDays: 7,
  maxPeriods: 9,
  percentiles: [85],
})

/** A costing whose Agent setups screen fetched OPUS and HAIKU, with setup 1 on OPUS picked from them, its usage typed, and costed. */
async function costedOnOpus() {
  const costing = costingForTest()
  costing.prices.answer = listing(OPUS, HAIKU)
  await view(costing)
  await submitted(costing, ADD_OPUS, { kind: 'setUsage', setup: 1, usage: USAGE }, { kind: 'costWith', setup: 1 })
  return costing
}

const fetched = (price: number) => ({ dollars: price, source: 'modelsDev', fetched: price, readsDifferently: false, stale: false })

describe('the model picker', () => {
  test('lists models.dev’s catalogue by provider then name, each with its provider and id, and adds the model picked', async () => {
    const costing = costingForTest()
    costing.prices.answer = listing(OPUS, HAIKU, { ...HAIKU, provider: 'amazon-bedrock' })

    expect((await view(costing)).catalogue).toEqual([
      { provider: 'anthropic', id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' },
      { provider: 'anthropic', id: 'claude-opus-5-5', name: 'Claude Opus 5.5' },
      { provider: 'amazon-bedrock', id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' },
    ])

    await submitted(costing, ADD_OPUS)
    expect((await view(costing)).form?.model).toEqual({ provider: 'anthropic', id: 'claude-opus-5-5' })
  })

  test('lists first the providers the harnesses’ records name, then the models’ makers, then the resellers, so a model’s own listing comes first (#475)', async () => {
    const costing = costingForTest()
    const listed = (provider: string, id: string, name: string): CatalogueModel => ({ ...HAIKU, provider, id, name })
    costing.prices.answer = listing(
      listed('kilo', 'anthropic/claude-opus-5-5', 'Claude Opus 5.5'),
      listed('google', 'gemini-4-pro', 'Gemini 4 Pro'),
      listed('openrouter', 'anthropic/claude-opus-5-5', 'Claude Opus 5.5'),
      listed('openai', 'gpt-6', 'GPT-6'),
      OPUS,
      listed('deepseek', 'deepseek-v4', 'DeepSeek V4'),
    )

    expect((await view(costing)).catalogue.map(({ provider, id }) => `${provider}/${id}`)).toEqual([
      'anthropic/claude-opus-5-5',
      'openai/gpt-6',
      'deepseek/deepseek-v4',
      'google/gemini-4-pro',
      'kilo/anthropic/claude-opus-5-5',
      'openrouter/anthropic/claude-opus-5-5',
    ])
  })

  test('lists each provider’s models newest first, then those with no release day, by name (#475)', async () => {
    const costing = costingForTest()
    const released = (id: string, name: string, releasedOn?: string): CatalogueModel => ({ ...OPUS, id, name, ...(releasedOn && { releasedOn }) })
    costing.prices.answer = listing(
      released('claude-haiku-3', 'Claude Haiku 3', '2024-03-07'),
      released('claude-opus-5-5', 'Claude Opus 5.5', '2026-09-22'),
      released('claude-instant', 'Claude Instant'),
      released('claude-fable-5-2', 'Claude Fable 5.2', '2026-11-09'),
    )

    expect((await view(costing)).catalogue.map(({ id }) => id)).toEqual(['claude-fable-5-2', 'claude-opus-5-5', 'claude-haiku-3', 'claude-instant'])
  })

  test('with no catalogue, as when models.dev fails, lists none, and fetches again only when due', async () => {
    const costing = costingForTest()
    costing.prices.answer = { ok: false, reason: 'models.dev answered 503' }

    const shown = await view(costing)

    expect(shown.catalogue).toEqual([])
    expect(shown.priceFetch).toEqual({ attemptedAt: NOW, failure: 'models.dev answered 503' })
    await view(costing)
    expect(costing.prices.reads).toBe(1)
  })
})

describe('fetching', () => {
  test('the Agent setups view waits for the fetch, its prices following models.dev, as of when fetched', async () => {
    const costing = await costedOnOpus()
    costing.at(hoursAfter(25))
    costing.prices.answer = listing({ ...OPUS, prices: { ...OPUS.prices, input: 6 } })
    const release = costing.prices.hold()
    let done = false

    const viewed = priced(costing).then((shown) => ((done = true), shown))
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect(done).toBe(false)
    release()

    expect(await viewed).toEqual({
      kinds: { input: fetched(6), output: fetched(25), cacheWrite: fetched(6.25), cacheRead: fetched(0.5) },
      fetchedAt: hoursAfter(25),
    })
  })

  test('the forecast starts a fetch that is due without waiting for it, costed at the prices last saved', async () => {
    const costing = await costedOnOpus()
    costing.at(hoursAfter(25))
    costing.prices.answer = listing({ ...OPUS, prices: { input: 10, output: 50, cacheWrite: 12.5, cacheRead: 1 } })
    const release = costing.prices.hold()

    const cost = await costing.costForecast(input(costing))

    expect(costing.prices.reads).toBe(2)
    expect(cost?.shown.kind === 'costed' && cost.shown.costs).toEqual([{ percent: 85, dollars: 15 }])
    release()
    await new Promise((resolve) => setTimeout(resolve, 5))
    const later = await costing.costForecast(input(costing))
    expect(later?.shown.kind === 'costed' && later.shown.costs).toEqual([{ percent: 85, dollars: 30 }])
  })

  test('is due 24 hours after the last attempt, not before', async () => {
    const costing = await costedOnOpus()

    costing.at(hoursAfter(24))
    await costing.costForecast(input(costing))
    await view(costing)
    expect(costing.prices.reads).toBe(1)

    costing.at(hoursAfter(24.1))
    await costing.costForecast(input(costing))
    expect(costing.prices.reads).toBe(2)
  })

  test('the forecast fetches nothing until the team has a metered setup', async () => {
    const costing = costingForTest()
    await submitted(
      costing,
      { kind: 'addSetup', harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5', plan: 'subscription' },
      { kind: 'setPlan', setup: 1, plan: 'subscription', seats: '4', fee: '100', feeAsOf: '2026-12-01' },
      { kind: 'costWith', setup: 1 },
    )

    await costing.costForecast(input(costing))

    expect(costing.prices.reads).toBe(0)
  })

  test('a fetch whose read rejects fails, saying why', async () => {
    const costing = costingForTest()
    costing.prices.read = async () => {
      throw new Error('offline')
    }

    expect((await view(costing)).priceFetch).toEqual({ attemptedAt: NOW, failure: 'Error: offline' })
  })

  test('the forecast costs at the prices saved when its fetch throws, and tries again at the next', async () => {
    const costing = await costedOnOpus()
    costing.at(hoursAfter(25))
    let tries = 0
    costing.prices.read = () => {
      tries += 1
      throw new Error('storage is locked')
    }

    const cost = await costing.costForecast(input(costing))
    await costing.costForecast(input(costing))

    expect(cost?.shown.kind === 'costed' && cost.shown.costs).toEqual([{ percent: 85, dollars: 15 }])
    expect(tries).toBe(2)
  })

  test('a fetch begun on a clock set back never replaces prices fetched later', async () => {
    const costing = await costedOnOpus()
    costing.at(hoursAfter(30))
    costing.prices.answer = listing({ ...OPUS, prices: { ...OPUS.prices, input: 6 } })
    await submitted(costing, { kind: 'fetchPrices', setup: 1 })
    costing.at(hoursAfter(1))
    costing.prices.answer = listing({ ...OPUS, prices: { ...OPUS.prices, input: 7 } })

    await submitted(costing, { kind: 'fetchPrices', setup: 1 })

    expect(await priced(costing)).toMatchObject({ kinds: { input: fetched(6) }, fetchedAt: hoursAfter(30) })
  })

  test('“Fetch prices again” fetches, however recent the last, and waits for it', async () => {
    const costing = await costedOnOpus()
    costing.prices.answer = listing({ ...OPUS, prices: { ...OPUS.prices, output: 30 } })

    expect(await submitted(costing, { kind: 'fetchPrices', setup: 1 })).toEqual({ saved: true, opening: { setup: 1 } })

    expect(costing.prices.reads).toBe(2)
    expect((await priced(costing))?.kinds.output).toEqual(fetched(30))
  })

  test('saves the prices of the models the team’s metered setups use, a model added later from the catalogue held', async () => {
    const costing = await costedOnOpus()

    await submitted(costing, { ...ADD_OPUS, pick: 'anthropic/claude-haiku-5-5' })

    expect(costing.prices.reads).toBe(1)
    const haiku = await costing.agentSetupsView(costing.context, { setup: 2 })
    expect(haiku.form?.pricesShown).toEqual({
      kinds: { input: fetched(1), output: fetched(5), cacheWrite: NONE, cacheRead: NONE },
      fetchedAt: NOW,
    })
    expect(haiku.form?.needs).toEqual(['usage', 'prices'])
  })
})

const NONE = { source: 'none', readsDifferently: false, stale: false }

describe('a failed fetch', () => {
  test('keeps the prices saved, and says why', async () => {
    const costing = await costedOnOpus()
    costing.at(hoursAfter(30))
    costing.prices.answer = { ok: false, reason: 'models.dev couldn’t be reached: TypeError: fetch failed' }

    const shown = await view(costing)

    expect(shown.priceFetch).toEqual({ attemptedAt: hoursAfter(30), succeededAt: NOW, failure: 'models.dev couldn’t be reached: TypeError: fetch failed' })
    expect(shown.form?.pricesShown).toEqual({
      kinds: { input: fetched(5), output: fetched(25), cacheWrite: fetched(6.25), cacheRead: fetched(0.5) },
      fetchedAt: NOW,
    })
  })
})

describe('stale prices', () => {
  test('a fetched price is stale 7 days after its last successful fetch; a typed one never is', async () => {
    const costing = await costedOnOpus()
    await submitted(costing, { kind: 'setPrices', setup: 1, prices: { ...BLANK, input: '5' } })
    costing.prices.answer = { ok: false, reason: 'models.dev answered 503' }

    costing.at(hoursAfter(7 * 24 - 1))
    expect((await priced(costing))?.kinds.output.stale).toBe(false)

    costing.at(hoursAfter(7 * 24))
    const kinds = (await priced(costing))?.kinds
    expect(kinds?.output.stale).toBe(true)
    expect(kinds?.input.stale).toBe(false)
  })

  test('are warned of on the forecast, with the failed fetch while they are stale', async () => {
    const costing = await costedOnOpus()
    costing.at(hoursAfter(8 * 24))
    costing.prices.answer = { ok: false, reason: 'models.dev answered 503' }
    await view(costing)

    const cost = await costing.costForecast(input(costing))

    expect(cost?.warnings).toEqual([
      { kind: 'stale', model: 'claude-opus-5-5', asOf: NOW },
      { kind: 'fetchFailed', reason: 'models.dev answered 503' },
    ])
  })

  test('a failed fetch while no price is stale is no warning', async () => {
    const costing = await costedOnOpus()
    costing.at(hoursAfter(25))
    costing.prices.answer = { ok: false, reason: 'models.dev answered 503' }
    await view(costing)

    expect((await costing.costForecast(input(costing)))?.warnings).toBeUndefined()
  })
})

describe('a typed price', () => {
  test('outlasts every fetch, shows when it was typed, and reads differently from models.dev’s, until it follows models.dev again', async () => {
    const costing = await costedOnOpus()
    costing.at(hoursAfter(1))
    await submitted(costing, { kind: 'setPrices', setup: 1, prices: { ...BLANK, input: '4' } })
    costing.at(hoursAfter(2))
    await submitted(costing, { kind: 'setPrices', setup: 1, prices: { ...BLANK, input: '4' } }, { kind: 'fetchPrices' })

    const typed = await view(costing)
    expect(typed.form?.prices).toEqual({ ...BLANK, input: '4' })
    expect(typed.form?.pricesShown.kinds.input).toEqual({
      dollars: 4,
      source: 'typed',
      typedAt: hoursAfter(1),
      fetched: 5,
      readsDifferently: true,
      stale: false,
    })
    const cost = await costing.costForecast(input(costing))
    expect(cost?.shown.kind === 'costed' && cost.shown.costs).toEqual([{ percent: 85, dollars: 14 }])

    expect(await submitted(costing, { kind: 'followModelsDev', setup: 1, tokenKind: 'input' })).toEqual({ saved: true, opening: { setup: 1 } })
    expect((await priced(costing))?.kinds.input).toEqual(fetched(5))
  })

  test('blanked, follows models.dev again', async () => {
    const costing = await costedOnOpus()

    await submitted(costing, { kind: 'setPrices', setup: 1, prices: { ...BLANK, input: '4' } }, { kind: 'setPrices', setup: 1, prices: BLANK })

    expect((await priced(costing))?.kinds.input).toEqual(fetched(5))
  })

  test('the same as models.dev’s doesn’t read differently', async () => {
    const costing = await costedOnOpus()
    await submitted(costing, { kind: 'setPrices', setup: 1, prices: { ...BLANK, input: '5' } })

    expect((await priced(costing))?.kinds.input.readsDifferently).toBe(false)
  })
})

describe('a model models.dev no longer lists', () => {
  test('keeps its last prices, flagged, and is warned of on the forecast', async () => {
    const costing = await costedOnOpus()
    costing.at(hoursAfter(25))
    costing.prices.answer = listing(HAIKU)

    const shown = await priced(costing)

    expect(shown).toEqual({
      kinds: { input: fetched(5), output: fetched(25), cacheWrite: fetched(6.25), cacheRead: fetched(0.5) },
      fetchedAt: NOW,
      delisted: true,
    })
    const cost = await costing.costForecast(input(costing))
    expect(cost?.shown.kind === 'costed' && cost.shown.costs).toEqual([{ percent: 85, dollars: 15 }])
    expect(cost?.warnings).toEqual([{ kind: 'delisted', model: 'claude-opus-5-5', asOf: NOW }])
  })
})

describe('a model models.dev lists again', () => {
  test('is no longer flagged; one no longer listed and stale is warned of once, as no longer listed', async () => {
    const costing = await costedOnOpus()
    costing.at(hoursAfter(8 * 24))
    costing.prices.answer = listing(HAIKU)
    await view(costing)

    expect((await costing.costForecast(input(costing)))?.warnings).toEqual([{ kind: 'delisted', model: 'claude-opus-5-5', asOf: NOW }])

    costing.prices.answer = listing(OPUS)
    await submitted(costing, { kind: 'fetchPrices' })
    expect((await priced(costing))?.delisted).toBeUndefined()
  })
})

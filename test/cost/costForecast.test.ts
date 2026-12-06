import { describe, expect, test } from 'vitest'
import type { CostEdit } from '../../src/cost/index.js'
import type { CostForecastInput, CostTrial } from '../../src/cost/index.js'
import { costingForTest, type CostingForTest } from './costingForTest.js'

// The forecast's cost (spec #451, ticket #456): the costed setup picked on the Agent setups screen, and its cost drawn
// over trials written here by hand, as the engine would keep them, each confidence level read as the cost's own percentile.

const add = (model: string): CostEdit => ({ kind: 'addSetup', harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model })
const range = (low: number, high = low) => ({ low: String(low), high: String(high) })
/** Per ticket, at these prices: input $0.50, output $0.50, cache write nothing, cache read $0.50: $1.50 a ticket. */
const FIXED_USAGE = { input: range(100_000), output: range(20_000), cacheWrite: range(0), cacheRead: range(1_000_000) }
const PRICES = { input: '5', output: '25', cacheWrite: '6.25', cacheRead: '0.5' }
/** Ranges, priced at `PRICES`: from $0 to $3 a ticket. */
const RANGED_USAGE = { input: range(0, 200_000), output: range(0, 40_000), cacheWrite: range(0, 0), cacheRead: range(0, 2_000_000) }

/** Ten trials, one beyond the horizon, with 1 to 10 tickets of grown work remaining, fractions kept. */
const TEN_TRIALS: CostTrial[] = [4, 9, 1, 7, 10, 2, 5, 8, 3, 6].map((remaining) => ({ remaining, finishPeriod: remaining === 10 ? null : remaining }))

async function submitted(costing: CostingForTest, ...edits: CostEdit[]) {
  let last
  for (const edit of edits) last = await costing.submit(costing.context, edit)
  return last
}

/** A costing with setup 1, on `claude-opus-5-5`, its usage and prices typed. */
async function withSetup(usage = FIXED_USAGE) {
  const costing = costingForTest()
  await submitted(costing, add('claude-opus-5-5'), { kind: 'setUsage', setup: 1, usage }, { kind: 'setPrices', setup: 1, prices: PRICES })
  return costing
}

const input = (costing: CostingForTest, trials: readonly CostTrial[] = TEN_TRIALS, seed = 1): CostForecastInput => ({
  context: costing.context,
  trials,
  seed,
  startDate: '2026-12-07',
  periodDays: 7,
  maxPeriods: 9,
  percentiles: [50, 85, 95],
})

const costsOf = async (costing: CostingForTest, seed = 1) => {
  const cost = await costing.costForecast(input(costing, TEN_TRIALS, seed))
  return cost?.shown.kind === 'costed' ? cost.shown.costs : undefined
}

describe('the costed setup', () => {
  test('none until the EM picks one: adding a setup costs nothing', async () => {
    const costing = await withSetup()

    expect(await costing.costForecast(input(costing))).toBeUndefined()
    expect((await costing.agentSetupsView(costing.context)).setups.map(({ costed }) => costed)).toEqual([false])
  })

  test('“Cost the forecast with this setup” picks it, marked in the list and on its form; stopping it, not another, unpicks it', async () => {
    const costing = await withSetup()
    await submitted(costing, add('claude-sonnet-5-5'))

    expect(await submitted(costing, { kind: 'costWith', setup: 2 })).toEqual({ saved: true, opening: { setup: 2 } })
    expect(await submitted(costing, { kind: 'stopCosting', setup: 1 })).toEqual({ saved: true, opening: { setup: 1 } })
    const view = await costing.agentSetupsView(costing.context, { setup: 2 })
    expect(view.setups.map(({ costed }) => costed)).toEqual([false, true])
    expect(view.form?.costed).toBe(true)

    expect(await submitted(costing, { kind: 'stopCosting', setup: 2 })).toEqual({ saved: true, opening: { setup: 2 } })
    expect((await costing.agentSetupsView(costing.context)).setups.map(({ costed }) => costed)).toEqual([false, false])
    expect(await costing.costForecast(input(costing))).toBeUndefined()
  })

  test('removing the costed setup leaves none costed, the others included', async () => {
    const costing = await withSetup()
    await submitted(costing, add('claude-sonnet-5-5'), { kind: 'costWith', setup: 1 }, { kind: 'removeSetup', setup: 1 })

    expect((await costing.agentSetupsView(costing.context)).setups.map(({ costed }) => costed)).toEqual([false])
    expect(await costing.costForecast(input(costing))).toBeUndefined()
  })

  test('a costed setup needing prices or usage says so in place of a cost, and logs nothing', async () => {
    const costing = costingForTest()
    await submitted(costing, add('claude-opus-5-5'), { kind: 'costWith', setup: 1 })

    expect(await costing.costForecast(input(costing))).toEqual({
      shown: { kind: 'needs', setup: { id: 1, name: 'Claude Code · claude-opus-5-5 · medium', plan: 'metered' }, needs: ['usage', 'prices'] },
    })
  })
})

describe('a metered setup’s cost', () => {
  test('is each trial’s grown work × usage × price, every trial counted, each level read as the cost’s own percentile', async () => {
    const costing = await withSetup()
    await submitted(costing, { kind: 'costWith', setup: 1 })

    // $1.50 a ticket over 1 to 10 tickets: $1.50 to $15, the 10-ticket trial beyond the horizon among them
    expect(await costsOf(costing)).toEqual([
      { percent: 50, dollars: 7.5 },
      { percent: 85, dollars: 13.5 },
      { percent: 95, dollars: 15 },
    ])
  })

  test('is split by token kind, the shares summing to 1, and given per ticket', async () => {
    const costing = await withSetup()
    await submitted(costing, { kind: 'costWith', setup: 1 })

    const cost = await costing.costForecast(input(costing))

    expect(cost?.shown).toMatchObject({
      kind: 'costed',
      setup: { id: 1, name: 'Claude Code · claude-opus-5-5 · medium', plan: 'metered' },
      split: [
        { kind: 'input', name: 'Input', share: expect.closeTo(1 / 3) },
        { kind: 'output', name: 'Output', share: expect.closeTo(1 / 3) },
        { kind: 'cacheWrite', name: 'Cache write', share: 0 },
        { kind: 'cacheRead', name: 'Cache read', share: expect.closeTo(1 / 3) },
      ],
      perTicket: { typical: 1.5, low: 1.5, high: 1.5 },
    })
  })

  test('per ticket, a typed range runs from its low to its high, priced', async () => {
    const costing = await withSetup(RANGED_USAGE)
    await submitted(costing, { kind: 'costWith', setup: 1 })

    const cost = await costing.costForecast(input(costing))
    const perTicket = cost?.shown.kind === 'costed' && cost.shown.billing === 'metered' ? cost.shown.perTicket : undefined

    expect(perTicket).toMatchObject({ low: 0, high: 3 })
    expect(perTicket?.typical).toBeGreaterThan(0)
    expect(perTicket?.typical).toBeLessThan(3)
  })

  test('draws one usage per trial, shared by the kinds and by every setup: prices twice as high cost twice as much at every level', async () => {
    const costing = await withSetup(RANGED_USAGE)
    const doubled = { input: '10', output: '50', cacheWrite: '12.5', cacheRead: '1' }
    await submitted(
      costing,
      add('claude-sonnet-5-5'),
      { kind: 'setUsage', setup: 2, usage: RANGED_USAGE },
      { kind: 'setPrices', setup: 2, prices: doubled },
      { kind: 'costWith', setup: 1 },
    )
    const once = await costsOf(costing)
    await submitted(costing, { kind: 'costWith', setup: 2 })

    expect((await costsOf(costing))?.map(({ dollars }) => dollars)).toEqual(once?.map(({ dollars }) => dollars * 2))
  })

  test('draws from its own stream, seeded from the case’s seed: the same seed gives the same cost, another seed another', async () => {
    const costing = await withSetup(RANGED_USAGE)
    await submitted(costing, { kind: 'costWith', setup: 1 })

    expect(await costsOf(costing, 7)).toEqual(await costsOf(costing, 7))
    expect(await costsOf(costing, 8)).not.toEqual(await costsOf(costing, 7))
  })
})

describe('a logged cost', () => {
  test('re-runs on the same trials to the same cost, with none of the setup, its usage or its prices still kept', async () => {
    const costing = await withSetup(RANGED_USAGE)
    await submitted(costing, { kind: 'costWith', setup: 1 })
    const logged = await costing.costForecast(input(costing))
    const costs = logged?.shown.kind === 'costed' ? logged.shown.costs : []
    await submitted(costing, { kind: 'removeSetup', setup: 1 })

    expect(await costing.rerunCost(logged?.log ?? '', TEN_TRIALS)).toEqual({ kind: 'rerun', costs, same: true })
  })

  test('re-run on other trials, is not the cost logged', async () => {
    const costing = await withSetup()
    await submitted(costing, { kind: 'costWith', setup: 1 })
    const logged = await costing.costForecast(input(costing))

    const rerun = await costing.rerunCost(
      logged?.log ?? '',
      TEN_TRIALS.map((trial) => ({ ...trial, remaining: trial.remaining * 2 })),
    )

    expect(rerun).toMatchObject({ kind: 'rerun', same: false })
  })

  test('of another version is refused, naming both versions', async () => {
    const costing = await withSetup()
    await submitted(costing, { kind: 'costWith', setup: 1 })
    const logged = await costing.costForecast(input(costing))
    const later = JSON.stringify({ ...JSON.parse(logged?.log ?? '{}'), version: 2 })

    expect(await costing.rerunCost(later, TEN_TRIALS)).toEqual({ kind: 'otherVersion', loggedWith: '2', running: '1' })
  })

  test.each([
    ['not JSON', 'not JSON'],
    ['JSON that isn’t an object', '5'],
    ['a version-1 log of another shape', '{"version":1,"seed":"one"}'],
  ])('%s is refused as of an unknown version', async (_, logged) => {
    expect(await costingForTest().rerunCost(logged, TEN_TRIALS)).toEqual({ kind: 'otherVersion', loggedWith: 'unknown', running: '1' })
  })

  test('re-run on no trials, costs nothing at every level', async () => {
    const costing = await withSetup()
    await submitted(costing, { kind: 'costWith', setup: 1 })
    const logged = await costing.costForecast(input(costing))

    expect(await costing.rerunCost(logged?.log ?? '', [])).toEqual({
      kind: 'rerun',
      costs: [50, 85, 95].map((percent) => ({ percent, dollars: 0 })),
      same: false,
    })
  })
})

describe('the other setups, beside the costed one (ticket #457)', () => {
  const othersOf = async (costing: CostingForTest) => {
    const cost = await costing.costForecast(input(costing))
    return cost?.shown.kind === 'costed' ? cost.shown.others.setups : undefined
  }

  test('none but the costed setup: none listed', async () => {
    const costing = await withSetup()
    await submitted(costing, { kind: 'costWith', setup: 1 })

    expect(await othersOf(costing)).toEqual([])
    expect((await costing.costForecast(input(costing)))?.shown).toMatchObject({ others: { percent: 85 } })
  })

  test('each is how much more or less it bills at 85% than the costed setup, with its plan', async () => {
    const costing = await withSetup()
    const halved = { input: '2.5', output: '12.5', cacheWrite: '3.125', cacheRead: '0.25' }
    const doubled = { input: '10', output: '50', cacheWrite: '12.5', cacheRead: '1' }
    await submitted(
      costing,
      add('claude-sonnet-5-5'),
      { kind: 'setUsage', setup: 2, usage: FIXED_USAGE },
      { kind: 'setPrices', setup: 2, prices: halved },
      add('claude-fable-5-2'),
      { kind: 'setUsage', setup: 3, usage: FIXED_USAGE },
      { kind: 'setPrices', setup: 3, prices: doubled },
      { kind: 'costWith', setup: 1 },
    )

    // the costed setup bills $13.50 at 85%: half as dear bills $6.75 less, twice as dear $13.50 more
    expect(await othersOf(costing)).toEqual([
      { kind: 'differs', setup: { id: 2, name: 'Claude Code · claude-sonnet-5-5 · medium', plan: 'metered' }, dollars: -6.75 },
      { kind: 'differs', setup: { id: 3, name: 'Claude Code · claude-fable-5-2 · medium', plan: 'metered' }, dollars: 13.5 },
    ])
  })

  test('drawn on the costed setup’s draws: prices a factor apart bill that factor apart, however wide the ranges', async () => {
    const costing = await withSetup(RANGED_USAGE)
    const tripled = { input: '15', output: '75', cacheWrite: '18.75', cacheRead: '1.5' }
    await submitted(
      costing,
      add('claude-sonnet-5-5'),
      { kind: 'setUsage', setup: 2, usage: RANGED_USAGE },
      { kind: 'setPrices', setup: 2, prices: tripled },
      { kind: 'costWith', setup: 1 },
    )
    const cost = await costing.costForecast(input(costing))
    const at85 = cost?.shown.kind === 'costed' ? cost.shown.costs.find(({ percent }) => percent === 85)?.dollars : undefined

    expect(at85).toBeGreaterThan(0)
    expect(await othersOf(costing)).toEqual([expect.objectContaining({ kind: 'differs', dollars: expect.closeTo(2 * (at85 ?? 0), 9) })])
  })

  test('compared at 85% even when the forecast gives no 85% level', async () => {
    const costing = await withSetup()
    await submitted(
      costing,
      add('claude-sonnet-5-5'),
      { kind: 'setUsage', setup: 2, usage: FIXED_USAGE },
      { kind: 'setPrices', setup: 2, prices: { input: '10', output: '50', cacheWrite: '12.5', cacheRead: '1' } },
      { kind: 'costWith', setup: 1 },
    )
    const cost = await costing.costForecast({ ...input(costing), percentiles: [50] })

    expect(cost?.shown.kind === 'costed' && cost.shown.others).toEqual({ percent: 85, setups: [expect.objectContaining({ dollars: 13.5 })] })
  })

  test('one needing prices or usage is listed with what it needs instead of a difference', async () => {
    const costing = await withSetup()
    await submitted(
      costing,
      add('claude-sonnet-5-5'),
      add('claude-fable-5-2'),
      { kind: 'setUsage', setup: 3, usage: FIXED_USAGE },
      { kind: 'costWith', setup: 1 },
    )

    expect(await othersOf(costing)).toEqual([
      { kind: 'needs', setup: { id: 2, name: 'Claude Code · claude-sonnet-5-5 · medium', plan: 'metered' }, needs: ['usage', 'prices'] },
      { kind: 'needs', setup: { id: 3, name: 'Claude Code · claude-fable-5-2 · medium', plan: 'metered' }, needs: ['prices'] },
    ])
  })

  test('change nothing the costed setup bills, nor its log', async () => {
    const costing = await withSetup(RANGED_USAGE)
    await submitted(costing, { kind: 'costWith', setup: 1 })
    const alone = await costing.costForecast(input(costing))
    await submitted(costing, add('claude-sonnet-5-5'), { kind: 'setUsage', setup: 2, usage: RANGED_USAGE }, { kind: 'setPrices', setup: 2, prices: PRICES })

    const beside = await costing.costForecast(input(costing))

    expect(beside?.log).toBe(alone?.log)
    expect(beside?.shown).toEqual({ ...alone?.shown, others: { percent: 85, setups: [expect.objectContaining({ kind: 'differs', dollars: 0 })] } })
  })
})

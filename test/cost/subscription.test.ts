import { describe, expect, test } from 'vitest'
import type { CostEdit, CostForecastInput, CostTrial } from '../../src/cost/index.js'
import { costingForTest, type CostingForTest } from './costingForTest.js'

// Subscription plans (spec #451, ticket #458): a setup billed as seats × a fee per seat a month, over the months from
// the start date to the end of the period each trial finishes in, a month being 365.25 / 12 days, part months by their
// days; a trial beyond the horizon costed to the horizon, "more than".

const add = (model: string, provider = 'anthropic'): CostEdit => ({ kind: 'addSetup', harness: 'claudeCode', effort: 'medium', provider, model })
const subscription = (setup: number, seats: string, fee: string, feeAsOf = '2026-12-01'): CostEdit => ({
  kind: 'setPlan',
  setup,
  plan: 'subscription',
  seats,
  fee,
  feeAsOf,
})
const metered = (setup: number): CostEdit => ({ kind: 'setPlan', setup, plan: 'metered', seats: '', fee: '', feeAsOf: '' })

/** A fee of a month's days in dollars: one seat bills a dollar a day, so a trial bills its days. */
const DAY_A_DOLLAR = String(365.25 / 12)

/** Ten trials of a week's periods, finishing in periods 1 to 9, one beyond the 9-period horizon. */
const TEN_TRIALS: CostTrial[] = [4, 9, 1, 7, 10, 2, 5, 8, 3, 6].map((remaining) => ({ remaining, finishPeriod: remaining === 10 ? null : remaining }))

async function submitted(costing: CostingForTest, ...edits: CostEdit[]) {
  let last
  for (const edit of edits) last = await costing.submit(costing.context, edit)
  return last
}

const view = (costing: CostingForTest, opening = {}) => costing.agentSetupsView(costing.context, opening)

const input = (costing: CostingForTest, trials: readonly CostTrial[] = TEN_TRIALS, startDate = '2026-11-06'): CostForecastInput => ({
  context: costing.context,
  trials,
  seed: 1,
  startDate,
  periodDays: 7,
  maxPeriods: 9,
  percentiles: [50, 85, 95],
})

/** A costing whose setup 1 is a subscription of `seats` seats at a dollar a day each, costed. */
async function costedSubscription(seats = '4') {
  const costing = costingForTest()
  await submitted(costing, add('claude-opus-5-5'), subscription(1, seats, DAY_A_DOLLAR), { kind: 'costWith', setup: 1 })
  return costing
}

describe('a setup’s pricing plan', () => {
  test('a subscription takes seats, a fee per seat a month and its as-of date, linking the provider’s plan page, and asks for no prices', async () => {
    const costing = costingForTest()
    await submitted(costing, add('claude-opus-5-5'))

    expect(await submitted(costing, subscription(1, '4', '100'))).toEqual({ saved: true, opening: { setup: 1 } })
    const shown = await view(costing)

    expect(shown.setups).toEqual([expect.objectContaining({ id: 1, plan: 'subscription · 4 seats × $100/mo, prorated', usageTyped: false, needs: [] })])
    expect(shown.form).toMatchObject({
      plan: 'subscription',
      subscription: { seats: '4', fee: '100', feeAsOf: '2026-12-01', planPage: 'https://claude.com/pricing' },
      needs: [],
    })
  })

  test('links OpenAI’s plan page for an OpenAI model, and none for a provider it doesn’t know', async () => {
    const costing = costingForTest()
    await submitted(costing, add('gpt-6', 'openai'), add('local-1', 'acme'))

    expect((await view(costing, { setup: 1 })).form?.subscription.planPage).toBe('https://chatgpt.com/pricing')
    expect((await view(costing, { setup: 2 })).form?.subscription).not.toHaveProperty('planPage')
  })

  test('a subscription with no seats or fee yet needs them', async () => {
    const costing = costingForTest()
    await submitted(costing, add('claude-opus-5-5'), subscription(1, '', '', ''))

    expect((await view(costing)).form).toMatchObject({ plan: 'subscription', needs: ['seatsAndFee'] })
  })

  test('a fee typed with no as-of date is as of today', async () => {
    const costing = costingForTest()
    await submitted(costing, add('claude-opus-5-5'), subscription(1, '2', '25.5', ''))

    expect((await view(costing)).form?.subscription).toMatchObject({ fee: '25.5', feeAsOf: '2026-12-06' })
  })

  test('seats typed with no fee have no as-of date, and need the fee', async () => {
    const costing = costingForTest()
    await submitted(costing, add('claude-opus-5-5'), subscription(1, '2', '', ''))

    expect((await view(costing)).form).toMatchObject({ subscription: { seats: '2', fee: '', feeAsOf: '' }, needs: ['seatsAndFee'] })
  })

  test('back to metered, it needs usage and prices again, its subscription kept for switching back', async () => {
    const costing = costingForTest()
    await submitted(costing, add('claude-opus-5-5'), subscription(1, '4', '100'), metered(1))

    expect((await view(costing)).form).toMatchObject({
      plan: 'metered',
      subscription: { seats: '4', fee: '100', feeAsOf: '2026-12-01' },
      needs: ['usage', 'prices'],
    })
    expect((await view(costing)).setups[0]?.plan).toBe('metered')
  })

  test('switched back to a subscription, its fields not shown while metered, its seats, fee and as-of date come back', async () => {
    const costing = costingForTest()
    await submitted(costing, add('claude-opus-5-5'), subscription(1, '4', '100'), metered(1), subscription(1, '', '', ''))

    expect((await view(costing)).form).toMatchObject({ plan: 'subscription', subscription: { seats: '4', fee: '100', feeAsOf: '2026-12-01' }, needs: [] })
  })

  test.each([
    ['seats that aren’t whole', subscription(1, '2.5', '100'), 'Seats must be a whole number, 0 or more.'],
    ['seats below 0', subscription(1, '-1', '100'), 'Seats must be a whole number, 0 or more.'],
    ['a fee that isn’t a number', subscription(1, '4', 'lots'), 'The fee must be a number of dollars, 0 or more.'],
    ['a fee below 0', subscription(1, '4', '-5'), 'The fee must be a number of dollars, 0 or more.'],
    ['an as-of date that isn’t one', subscription(1, '4', '100', '2026-13-45'), 'The fee’s as-of date must be a date.'],
    ['an as-of month with no day', subscription(1, '4', '100', '2026-12'), 'The fee’s as-of date must be a date.'],
    [
      'a plan that isn’t one',
      { kind: 'setPlan', setup: 1, plan: 'barter', seats: '', fee: '', feeAsOf: '' } as const,
      'Pick the plan: metered or subscription.',
    ],
  ])('refuses %s, keeping what was typed', async (_, edit, error) => {
    const costing = costingForTest()
    await submitted(costing, add('claude-opus-5-5'))

    const refused = await submitted(costing, edit)

    expect(refused).toMatchObject({ saved: false, view: { form: { id: 1, refused: { section: 'plan', error } } } })
    if (edit.kind === 'setPlan' && edit.plan === 'subscription' && refused && !refused.saved)
      expect(refused.view.form?.subscription).toMatchObject({ seats: edit.seats, fee: edit.fee, feeAsOf: edit.feeAsOf })
    expect((await view(costing)).form?.plan).toBe('metered')
  })
})

describe('two setups on the same harness, model and effort', () => {
  test('are allowed when their plans differ, either switched to the other plan or added on it', async () => {
    const costing = costingForTest()
    await submitted(costing, add('claude-opus-5-5'), subscription(1, '4', '100'))

    expect(await submitted(costing, add('claude-opus-5-5'))).toEqual({ saved: true, opening: { setup: 2 } })
    await submitted(costing, { kind: 'removeSetup', setup: 1 })
    expect(await submitted(costing, { ...add('claude-opus-5-5'), plan: 'subscription' } as CostEdit)).toEqual({ saved: true, opening: { setup: 3 } })
    expect((await view(costing, { setup: 3 })).form).toMatchObject({ plan: 'subscription', needs: ['seatsAndFee'] })
  })

  test('on the same plan are refused, naming the one it repeats', async () => {
    const costing = costingForTest()
    await submitted(costing, add('claude-opus-5-5'), subscription(1, '4', '100'), add('claude-opus-5-5'))

    expect(await submitted(costing, subscription(2, '1', '20'))).toMatchObject({
      saved: false,
      view: {
        form: {
          id: 2,
          plan: 'subscription',
          subscription: { seats: '1', fee: '20' },
          refused: { section: 'plan', error: 'Claude Code · claude-opus-5-5 · medium on a subscription is already a setup.' },
        },
      },
    })
    expect(await submitted(costing, { ...add('claude-opus-5-5'), plan: 'subscription' } as CostEdit)).toMatchObject({
      saved: false,
      view: { adding: { plan: 'subscription', error: 'Claude Code · claude-opus-5-5 · medium on a subscription is already a setup.' } },
    })
  })
})

describe('a subscription’s cost', () => {
  test('is seats × fee × the months to the end of the period each trial finishes in, prorated by days; beyond the horizon, costed to it and “more than”', async () => {
    const costing = await costedSubscription('4')

    const cost = await costing.costForecast(input(costing))

    // a dollar a day a seat: periods of 7 days, the 50th percentile finishing in period 5, the 85th in 9, the 95th beyond
    expect(cost?.shown).toMatchObject({
      kind: 'costed',
      billing: 'subscription',
      setup: { id: 1, plan: 'subscription · 4 seats × $30.44/mo, prorated' },
    })
    const shown = cost?.shown.kind === 'costed' ? cost.shown : undefined
    expect(shown?.costs.map(({ percent, dollars, moreThan }) => ({ percent, dollars: round(dollars), moreThan }))).toEqual([
      { percent: 50, dollars: 4 * 35, moreThan: undefined },
      { percent: 85, dollars: 4 * 63, moreThan: undefined },
      { percent: 95, dollars: 4 * 63, moreThan: true },
    ])
  })

  test('a metered setup beside it, its 85% finish beyond the horizon, is compared only to the horizon', async () => {
    const costing = await costedSubscription('4')
    const usage = {
      input: { low: '1000', high: '1000' },
      output: { low: '0', high: '0' },
      cacheWrite: { low: '0', high: '0' },
      cacheRead: { low: '0', high: '0' },
    }
    const prices = { input: '1', output: '1', cacheWrite: '1', cacheRead: '1' }
    await submitted(costing, add('claude-sonnet-5-5'), { kind: 'setUsage', setup: 2, usage }, { kind: 'setPrices', setup: 2, prices })
    const beyond = TEN_TRIALS.map((trial) => (trial.remaining > 5 ? { ...trial, finishPeriod: null } : trial))

    const shown = (await costing.costForecast(input(costing, beyond)))?.shown

    expect(shown?.kind === 'costed' && shown.others.setups).toEqual([
      { kind: 'differs', setup: expect.objectContaining({ id: 2, plan: 'metered' }), dollars: expect.any(Number), toHorizon: true },
    ])
  })

  test('a month is 365.25 / 12 days, so a part month counts by its days', async () => {
    const costing = costingForTest()
    await submitted(costing, add('claude-opus-5-5'), subscription(1, '1', '100'), { kind: 'costWith', setup: 1 })

    const cost = await costing.costForecast({ ...input(costing, [{ remaining: 3, finishPeriod: 2 }]), periodDays: 14, percentiles: [85] })

    // 28 days: 0.92 of a month
    expect(cost?.shown.kind === 'costed' && cost.shown.costs[0]?.dollars).toBeCloseTo((100 * 28 * 12) / 365.25, 9)
  })

  test('shows its seats, fee and the months to the 85% finish, and what has been spent from the start date to today', async () => {
    const costing = await costedSubscription('4')

    const shown = (await costing.costForecast(input(costing, TEN_TRIALS, '2026-11-06')))?.shown

    expect(shown).toMatchObject({ seats: 4, fee: 365.25 / 12, feeAsOf: '2026-12-01', months: { percent: 85 } })
    if (shown?.kind !== 'costed' || shown.billing !== 'subscription') throw new Error('not a subscription')
    expect(shown.months.months).toBeCloseTo((63 * 12) / 365.25, 9)
    expect(shown.months.moreThan).toBeUndefined()
    // 6 Nov to 6 Dec: 30 days, 4 seats at a dollar a day
    expect(shown.spent).toBeCloseTo(120, 9)
  })

  test('the months to the 85% finish beyond the horizon are to the horizon, and “more than”', async () => {
    const costing = await costedSubscription('4')
    const beyond = TEN_TRIALS.map((trial) => (trial.remaining > 5 ? { ...trial, finishPeriod: null } : trial))

    const shown = (await costing.costForecast(input(costing, beyond)))?.shown

    expect(shown?.kind === 'costed' && shown.billing === 'subscription' && shown.months).toEqual({ percent: 85, months: (63 * 12) / 365.25, moreThan: true })
  })

  test('has spent nothing before its start date', async () => {
    const costing = await costedSubscription('4')

    const shown = (await costing.costForecast(input(costing, TEN_TRIALS, '2026-12-20')))?.shown

    expect(shown?.kind === 'costed' && shown.billing === 'subscription' && shown.spent).toBe(0)
  })

  test('keeps its seats whatever the work: only when each trial finishes changes it', async () => {
    const costing = await costedSubscription('4')
    const moreWork = TEN_TRIALS.map((trial) => ({ ...trial, remaining: trial.remaining * 3 }))

    const costs = async (trials: CostTrial[]) => {
      const shown = (await costing.costForecast(input(costing, trials)))?.shown
      return shown?.kind === 'costed' ? shown.costs : undefined
    }

    expect(await costs(moreWork)).toEqual(await costs(TEN_TRIALS))
  })

  test('needing seats or a fee says so in place of a cost', async () => {
    const costing = costingForTest()
    await submitted(costing, add('claude-opus-5-5'), subscription(1, '4', ''), { kind: 'costWith', setup: 1 })

    expect(await costing.costForecast(input(costing))).toEqual({
      shown: { kind: 'needs', setup: { id: 1, name: 'Claude Code · claude-opus-5-5 · medium', plan: 'subscription' }, needs: ['seatsAndFee'] },
    })
  })

  test('re-runs from its log on the same trials to the same cost, and on others to another', async () => {
    const costing = await costedSubscription('4')
    const cost = await costing.costForecast(input(costing))
    await submitted(costing, { kind: 'removeSetup', setup: 1 })

    expect(await costing.rerunCost(cost?.log ?? '', TEN_TRIALS)).toEqual({
      kind: 'rerun',
      costs: cost?.shown.kind === 'costed' && cost.shown.costs,
      same: true,
    })
    expect(
      await costing.rerunCost(
        cost?.log ?? '',
        TEN_TRIALS.map((trial) => ({ ...trial, finishPeriod: 1 })),
      ),
    ).toMatchObject({ kind: 'rerun', same: false })
  })
})

describe('beside a metered costed setup', () => {
  test('a subscription whose 85% finish lands beyond the horizon is compared only to the horizon', async () => {
    const costing = await costedSubscription('4')
    await submitted(costing, add('claude-sonnet-5-5'), subscription(2, '1', DAY_A_DOLLAR, ''))
    const beyond = TEN_TRIALS.map((trial) => (trial.remaining > 5 ? { ...trial, finishPeriod: null } : trial))

    const shown = (await costing.costForecast(input(costing, beyond)))?.shown

    expect(shown?.kind === 'costed' && shown.others.setups[0]).toMatchObject({ kind: 'differs', toHorizon: true })
    expect((await costing.costForecast(input(costing)))?.shown).toMatchObject({ others: { setups: [{ kind: 'differs' }] } })
    const within = (await costing.costForecast(input(costing)))?.shown
    expect(within?.kind === 'costed' && within.others.setups[0]).not.toHaveProperty('toHorizon')
  })

  test('a subscription is compared at its own 85th percentile, labelled with its seats and fee, prorated', async () => {
    const costing = costingForTest()
    const range = (value: number) => ({ low: String(value), high: String(value) })
    await submitted(
      costing,
      add('claude-opus-5-5'),
      // $1.50 a ticket
      { kind: 'setUsage', setup: 1, usage: { input: range(100_000), output: range(20_000), cacheWrite: range(0), cacheRead: range(1_000_000) } },
      { kind: 'setPrices', setup: 1, prices: { input: '5', output: '25', cacheWrite: '6.25', cacheRead: '0.5' } },
      { kind: 'costWith', setup: 1 },
      { ...add('claude-opus-5-5'), plan: 'subscription' } as CostEdit,
      subscription(2, '4', DAY_A_DOLLAR),
    )

    const shown = (await costing.costForecast(input(costing)))?.shown

    // metered at 85%: 9 tickets × $1.50; the subscription: 4 seats × 63 days
    expect(shown?.kind === 'costed' && shown.others.setups).toEqual([
      {
        kind: 'differs',
        setup: { id: 2, name: 'Claude Code · claude-opus-5-5 · medium', plan: 'subscription · 4 seats × $30.44/mo, prorated' },
        dollars: expect.any(Number),
      },
    ])
    if (shown?.kind !== 'costed' || shown.others.setups[0]?.kind !== 'differs') throw new Error('not compared')
    expect(shown.others.setups[0].dollars).toBeCloseTo(4 * 63 - 9 * 1.5, 9)
  })
})

const round = (dollars: number): number => Math.round(dollars * 1e9) / 1e9

import { describe, expect, test } from 'vitest'
import type { CostShown } from '../../../src/forecast/index.js'
import { all, allByRole, byRole, hasRole, one, text } from '../dom.js'
import { dateSaid, drawn, entered, forecast, headline } from './milestoneForecastScreenHarness.js'

// The Milestone forecast screen's cost with a subscription costed (spec #451, ticket #458): prorated, assuming usage
// fits the plan's limits, "more than" beyond the horizon, and its seats, fee and months in place of the split; drawn
// from a forecast Seam B gives, its cost written here as a costing would give it.

const SETUP = { id: 2, name: 'Claude Code · claude-opus-5-5 · medium', plan: 'subscription · 4 seats × $100/mo, prorated' }
/** What the subscription bills at each level, and as the screen says it: 95% lands beyond the horizon. */
const BILLS: Record<number, [number, string]> = {
  50: [1_200, 'no more than $1,200'],
  70: [1_400, 'no more than $1,400'],
  85: [1_600, 'no more than $1,600'],
  95: [1_800, 'more than $1,800'],
}
const SUBSCRIPTION: CostShown = {
  kind: 'costed',
  billing: 'subscription',
  setup: SETUP,
  costs: Object.entries(BILLS).map(([percent, [dollars]]) => ({ percent: Number(percent), dollars, ...(percent === '95' && { moreThan: true as const }) })),
  seats: 4,
  fee: 100,
  feeAsOf: '2026-12-01',
  months: { percent: 85, months: 4.04 },
  spent: 309.5,
  others: {
    percent: 85,
    setups: [{ kind: 'differs', setup: { id: 1, name: 'Claude Code · claude-opus-5-5 · medium', plan: 'metered' }, dollars: -412 }],
  },
}

/** Checkout v2's forecast, 100 tickets at 4–8 a week from 1 Sep 2026, with `cost` as the costing gave it. */
async function costedForecast(cost: CostShown) {
  const view = forecast(await (await entered('100', ['4', '8'])).milestoneForecastView())
  return { view, page: drawn({ ...view, cost }) }
}

describe('with a subscription costed', () => {
  test('the lede says it is prorated and assumes usage fits the plan’s limits', async () => {
    const { view, page } = await costedForecast(SUBSCRIPTION)

    expect(text(one(page, 'h1'))).toBe(`Starting 1 Sep 2026: 85% confident of finishing by ${headline(view)}, for no more than $1,600`)
    expect(text(one(page, 'header'))).toContain(
      'Costed with Claude Code · claude-opus-5-5 · medium, subscription · 4 seats × $100/mo, prorated. Assumes usage fits the plan’s limits. AI spend only. In US dollars.',
    )
  })

  test('a date row landing beyond the horizon bills “more than”', async () => {
    const { view, page } = await costedForecast(SUBSCRIPTION)

    expect(all(byRole(page, 'region', { name: 'Forecast' }), 'li').map(text)).toEqual(
      view.dates.map(({ percent, date }) => `${percent}% confident by ${dateSaid(date)} and bills ${BILLS[percent]?.[1]}`),
    )
  })

  test('the Agent setup section shows its seats, fee and the months to the 85% finish in place of the split, and spent so far, estimated', async () => {
    const { page } = await costedForecast(SUBSCRIPTION)
    const section = byRole(page, 'region', { name: 'Agent setup' })

    expect(hasRole(section, 'img')).toBe(false)
    expect(text(one(section, '.subscription'))).toBe('4 seats × $100 a seat a month (as of 1 Dec 2026) × 4.0 months to the 85% finish, prorated')
    expect(text(one(section, '.spent'))).toBe('Spent so far: $310, estimated')
    expect(text(section)).not.toContain('a ticket')
  })

  test('the months to a finish beyond the horizon are “more than”', async () => {
    const { page } = await costedForecast({ ...SUBSCRIPTION, months: { percent: 85, months: 6.2, moreThan: true } } as CostShown)

    expect(text(one(byRole(page, 'region', { name: 'Agent setup' }), '.subscription'))).toContain('× more than 6.2 months to the 85% finish')
  })

  test('another setup on a subscription is labelled with its seats and fee, prorated', async () => {
    const { spent: _, ...subscription } = SUBSCRIPTION
    const { page } = await costedForecast({
      ...subscription,
      billing: 'metered',
      setup: { ...SETUP, plan: 'metered' },
      split: [],
      perTicket: { typical: 1, low: 1, high: 1 },
      others: { percent: 85, setups: [{ kind: 'differs', setup: SETUP, dollars: 1_020.4 }] },
    } as CostShown)
    const others = byRole(byRole(page, 'region', { name: 'Agent setup' }), 'list', { name: 'Other setups at 85%' })

    expect(allByRole(others, 'listitem').map(text)).toEqual(['Claude Code · claude-opus-5-5 · medium · subscription · 4 seats × $100/mo, prorated +$1,020'])
  })

  test('a difference billed only to the horizon says so', async () => {
    const { page } = await costedForecast({
      ...SUBSCRIPTION,
      others: { percent: 85, setups: [{ kind: 'differs', setup: { id: 1, name: 'Codex · gpt-6 · high', plan: 'metered' }, dollars: -412, toHorizon: true }] },
    })
    const others = byRole(byRole(page, 'region', { name: 'Agent setup' }), 'list', { name: 'Other setups at 85%' })

    expect(allByRole(others, 'listitem').map(text)).toEqual(['Codex · gpt-6 · high · metered −$412 to the horizon'])
  })
})

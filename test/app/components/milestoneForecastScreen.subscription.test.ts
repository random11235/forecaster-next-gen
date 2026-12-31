import { describe, expect, test } from 'vitest'
import type { CostShown } from '../../../src/forecast/index.js'
import { all, allByRole, byRole, hasRole, one, text } from '../dom.js'
import { drawn, entered, forecast, withCost } from './milestoneForecastScreenHarness.js'

// The Milestone forecast screen's cost with a subscription costed (spec #451, ticket #458; ticket #703): prorated,
// assuming usage fits the plan's limits, "more than" beyond the horizon in the Cost section, and its seats, fee and
// months in place of the split, all in the Cost section (ticket #704); drawn from a forecast Seam B gives, its cost written here as a costing would give it.

const SETUP = { id: 2, name: 'Claude Code · claude-opus-5-5 · medium', plan: 'subscription · 4 seats × $100/mo, prorated' }
/** What the subscription bills at each level: 95% lands beyond the horizon. */
const BILLS: Record<number, number> = { 50: 1_200, 70: 1_400, 85: 1_600, 95: 1_800 }
const SUBSCRIPTION: CostShown = {
  kind: 'costed',
  billing: 'subscription',
  setup: SETUP,
  costs: Object.entries(BILLS).map(([percent, dollars]) => ({ percent: Number(percent), dollars, ...(percent === '95' && { moreThan: true as const }) })),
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
  return { view, page: drawn(withCost(view, cost)) }
}

describe('with a subscription costed', () => {
  test('the Cost section names the plan, prorated, assumes usage fits its limits, and is in US dollars; the lede says none of it', async () => {
    const { page } = await costedForecast(SUBSCRIPTION)

    expect(all(byRole(page, 'region', { name: 'Cost' }), 'p').map(text)).toEqual(
      expect.arrayContaining([
        'Costed with Claude Code · claude-opus-5-5 · medium, subscription · 4 seats × $100/mo, prorated. Change',
        'Assumes usage fits the plan’s limits. In US dollars.',
      ]),
    )
    expect(text(one(page, 'header'))).not.toMatch(/\$|plan’s limits/)
  })

  test('a figure beyond the horizon is said as “more than” in the Cost section’s heading', async () => {
    const beyond = {
      ...SUBSCRIPTION,
      costs: [
        { percent: 50, dollars: 1_200 },
        { percent: 85, dollars: 1_600, moreThan: true as const },
      ],
    }
    const { page } = await costedForecast(beyond)

    expect(text(one(byRole(page, 'region', { name: 'Cost' }), 'h2'))).toBe('Cost: likely $1,200, up to more than $1,600')
  })

  test('the Cost section says, in order, spent so far, the costed setup, the other setups and the seats, fee and months', async () => {
    const { page } = await costedForecast(SUBSCRIPTION)
    const section = byRole(page, 'region', { name: 'Cost' })

    expect(
      all(section, ':scope > p, :scope > ul')
        .map((part) => part.getAttribute('aria-label') ?? text(part))
        .slice(1),
    ).toEqual([
      'Spent so far: $310, estimated',
      'Costed with Claude Code · claude-opus-5-5 · medium, subscription · 4 seats × $100/mo, prorated. Change',
      'Assumes usage fits the plan’s limits. In US dollars.',
      'Other setups at 85%, against the costed one:',
      'Other setups at 85%',
      '4 seats × $100 a seat a month (as of 1 Dec 2026) × 4.0 months to the 85% finish, prorated',
    ])
    expect(byRole(section, 'link', { name: 'Change' }).getAttribute('href')).toBe('/agent-setups?setup=2')
  })

  test('the Cost section shows its seats, fee and the months to the 85% finish in place of the split, and spent so far, estimated', async () => {
    const { page } = await costedForecast(SUBSCRIPTION)
    const section = byRole(page, 'region', { name: 'Cost' })

    expect(hasRole(section, 'img')).toBe(false)
    expect(text(one(section, '.subscription'))).toBe('4 seats × $100 a seat a month (as of 1 Dec 2026) × 4.0 months to the 85% finish, prorated')
    expect(text(one(section, '.spent'))).toBe('Spent so far: $310, estimated')
    expect(text(section)).not.toContain('a ticket')
  })

  test('the months to a finish beyond the horizon are “more than”', async () => {
    const { page } = await costedForecast({ ...SUBSCRIPTION, months: { percent: 85, months: 6.2, moreThan: true } } as CostShown)

    expect(text(one(byRole(page, 'region', { name: 'Cost' }), '.subscription'))).toContain('× more than 6.2 months to the 85% finish')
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
    const others = byRole(byRole(page, 'region', { name: 'Cost' }), 'list', { name: 'Other setups at 85%' })

    expect(allByRole(others, 'listitem').map(text)).toEqual(['Claude Code · claude-opus-5-5 · medium · subscription · 4 seats × $100/mo, prorated +$1,020'])
  })

  test('a difference billed only to the horizon says so', async () => {
    const { page } = await costedForecast({
      ...SUBSCRIPTION,
      others: { percent: 85, setups: [{ kind: 'differs', setup: { id: 1, name: 'Codex · gpt-6 · high', plan: 'metered' }, dollars: -412, toHorizon: true }] },
    })
    const others = byRole(byRole(page, 'region', { name: 'Cost' }), 'list', { name: 'Other setups at 85%' })

    expect(allByRole(others, 'listitem').map(text)).toEqual(['Codex · gpt-6 · high · metered −$412 to the horizon'])
  })
})

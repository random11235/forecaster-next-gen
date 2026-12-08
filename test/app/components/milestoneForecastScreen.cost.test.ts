import type { Document, Element } from 'happy-dom'
import { describe, expect, test } from 'vitest'
import type { CostShown } from '../../../src/forecast/index.js'
import { all, allByRole, byRole, hasRole, one, text } from '../dom.js'
import { dateSaid, drawn, entered, forecast, headline } from './milestoneForecastScreenHarness.js'

// The Milestone forecast screen's cost (spec #451, ticket #456, variant B): the costed setup's bill in the headline and
// beside each date, its setup under the headline, and the side column's Agent setup section; drawn from a forecast Seam
// B gives, its cost written here as a costing would give it.

const SETUP = { id: 2, name: 'Claude Code · claude-opus-5-5 · medium', plan: 'metered' }
/** What the setup bills at each level, and as the screen says it. */
const BILLS: Record<number, [number, string]> = { 50: [412.4, '$412'], 70: [497, '$497'], 85: [584.2, '$584'], 95: [1_203.5, '$1,204'] }
const COSTED: CostShown = {
  kind: 'costed',
  billing: 'metered',
  setup: SETUP,
  costs: Object.entries(BILLS).map(([percent, [dollars]]) => ({ percent: Number(percent), dollars })),
  split: [
    { kind: 'input', name: 'Input', share: 0.2 },
    { kind: 'output', name: 'Output', share: 0.3 },
    { kind: 'cacheWrite', name: 'Cache write', share: 0 },
    { kind: 'cacheRead', name: 'Cache read', share: 0.5 },
  ],
  perTicket: { typical: 2.1, low: 1.2, high: 3.4 },
  others: { percent: 85, setups: [] },
}
/** The team's other setups, as the costing compares them with the costed one at 85%. */
const OTHERS: CostShown = {
  ...COSTED,
  others: {
    percent: 85,
    setups: [
      { kind: 'differs', setup: { id: 1, name: 'Claude Code · claude-sonnet-5-5 · medium', plan: 'metered' }, dollars: -231.6 },
      { kind: 'differs', setup: { id: 3, name: 'Codex · gpt-5 · high', plan: 'metered' }, dollars: 1_020.4 },
      { kind: 'differs', setup: { id: 4, name: 'Claude Code · claude-opus-5-5 · high', plan: 'metered' }, dollars: -0.004 },
      { kind: 'needs', setup: { id: 5, name: 'Claude Code · claude-haiku-5-5 · low', plan: 'metered' }, needs: ['usage', 'prices'] },
    ],
  },
}

/** What each kind of token is, as the split's tooltips say it: Input, Output, Cache write, Cache read. */
const MEANINGS = [
  'tokens the model reads afresh, such as the prompt, files and tool results',
  'tokens the model writes, its replies, tool calls and thinking',
  'input tokens stored in the prompt cache for later calls to reuse, usually billed above input',
  'input tokens reused from the prompt cache, billed well below input',
]

/** The text of what describes `trigger`, which must be a tooltip. */
function described(page: Document, trigger: Element): string {
  const tooltip = page.getElementById(trigger.getAttribute('aria-describedby') ?? '')
  if (tooltip?.getAttribute('role') !== 'tooltip') throw new Error(`Expected ${trigger.outerHTML} to be described by a tooltip`)
  return text(tooltip)
}

/** Each style rule of `page`'s stylesheets: its selector, and its declarations as the stylesheet reads them. */
const styleRules = (page: Document) =>
  [...page.styleSheets].flatMap((sheet) =>
    [...sheet.cssRules].flatMap((rule) =>
      'selectorText' in rule ? [{ selector: String(rule.selectorText), style: String((rule as unknown as { style: { cssText: string } }).style.cssText) }] : [],
    ),
  )

/** Checkout v2's forecast, 100 tickets at 4–8 a week from 1 Sep 2026, with `cost` as the costing gave it. */
async function costedForecast(cost?: CostShown) {
  const view = forecast(await (await entered('100', ['4', '8'])).milestoneForecastView())
  return { view, page: drawn(cost ? { ...view, cost } : view) }
}

describe('with a costed setup', () => {
  test('the headline gives the date and the cost as one answer, and the lede names the setup, its plan and what the cost covers', async () => {
    const { view, page } = await costedForecast(COSTED)

    expect(text(one(page, 'h1'))).toBe(`Starting 1 Sep 2026: 85% confident of finishing by ${headline(view)}, for no more than $584`)
    expect(text(one(page, 'header'))).toContain('Costed with Claude Code · claude-opus-5-5 · medium, metered. AI spend only. In US dollars.')
  })

  test('each date row adds what the setup bills by it', async () => {
    const { view, page } = await costedForecast(COSTED)

    expect(all(byRole(page, 'region', { name: 'Forecast' }), 'li').map(text)).toEqual(
      view.dates.map(({ percent, date }) => `${percent}% confident by ${dateSaid(date)} and bills no more than ${BILLS[percent]?.[1]}`),
    )
  })

  test('a date beyond the horizon still says what the setup bills there, as metered cost counts every trial', async () => {
    const { view } = await costedForecast()
    const beyond = { ...view, dates: view.dates.map((date) => (date.percent === 95 ? { ...date, date: null } : date)), cost: COSTED }

    expect(
      all(byRole(drawn(beyond), 'region', { name: 'Forecast' }), 'li')
        .map(text)
        .at(-1),
    ).toBe(`95% confident: later than ${dateSaid(view.horizonDate)} and bills no more than $1,204`)
  })

  test('the Agent setup section changes it on Agent setups, and shows its split by token kind, every kind named, and its cost per ticket', async () => {
    const { page } = await costedForecast(COSTED)
    const section = byRole(page, 'region', { name: 'Agent setup' })

    expect(byRole(section, 'link', { name: 'Change' }).getAttribute('href')).toBe('/agent-setups?setup=2')
    expect(byRole(section, 'img').getAttribute('aria-label')).toBe('Cost by token kind: Input 20%, Output 30%, Cache write 0%, Cache read 50%')
    expect(all(one(section, '.split-legend'), 'li').map(text)).toEqual(['Input 20%', 'Output 30%', 'Cache write 0%', 'Cache read 50%'])
    expect(text(section)).toContain('$2.10 a ticket, typically; $1.20–$3.40')
  })

  test('hovering or focusing a token kind in the split legend shows what that kind of token is, as its description', async () => {
    const { page } = await costedForecast(COSTED)
    const items = all(one(page, '.split-legend'), 'li')

    expect(items.map((item) => item.getAttribute('tabindex'))).toEqual(['0', '0', '0', '0'])
    expect(items.map((item) => described(page, item))).toEqual(MEANINGS)
    expect(items.map((item) => item.getAttribute('title'))).toEqual([null, null, null, null])
  })

  test('hovering a segment of the split shows its kind, its share and what that kind of token is', async () => {
    const { page } = await costedForecast(COSTED)
    const segments = all(byRole(page, 'region', { name: 'Agent setup' }), '.split .segment')

    expect(segments.map((segment) => text(one(segment, '[role="tooltip"]')))).toEqual([
      `Input, 20%: ${MEANINGS[0]}`,
      `Output, 30%: ${MEANINGS[1]}`,
      `Cache read, 50%: ${MEANINGS[3]}`,
    ])
    expect(segments.map((segment) => segment.getAttribute('title'))).toEqual([null, null, null])
  })

  test('a tooltip is hidden until its trigger is hovered or focused, and the bar clips none', async () => {
    const { page } = await costedForecast(COSTED)
    const rules = styleRules(page)
    const tooltip = rules.find(({ selector }) => selector === '.has-tooltip > .tooltip')

    expect(tooltip?.style).toContain('visibility: hidden')
    expect(rules.find(({ selector }) => selector.includes('.has-tooltip:hover > .tooltip'))).toEqual({
      selector: '.has-tooltip:hover > .tooltip, .has-tooltip:focus-visible > .tooltip, .has-tooltip:focus > .tooltip',
      style: 'visibility: visible;',
    })
    for (const segment of all(page, '.split .segment')) expect(segment.classList.contains('has-tooltip')).toBe(true)
    for (const item of all(page, '.split-legend li')) expect(item.classList.contains('has-tooltip')).toBe(true)
    expect(rules.find(({ selector }) => selector === '.agent-setup .split')?.style).not.toContain('overflow')
  })

  test('measured usage says how many tickets its cost per ticket is measured from', async () => {
    const { page } = await costedForecast({ ...COSTED, measured: { tickets: 12 } } as CostShown)

    expect(text(byRole(page, 'region', { name: 'Agent setup' }))).toContain('$2.10 a ticket, typically; $1.20–$3.40, measured from 12 tickets')
  })
})

describe('a metered setup’s spent so far', () => {
  test('is said at 85%, estimated, with how many finished tickets it comes from and how many of them are measured', async () => {
    const spent = {
      finished: 12,
      measured: 4,
      costs: [
        { percent: 50, dollars: 1_100 },
        { percent: 85, dollars: 1_240.4 },
      ],
    }
    const { page } = await costedForecast({ ...COSTED, spent } as CostShown)

    expect(text(one(byRole(page, 'region', { name: 'Agent setup' }), '.spent'))).toBe(
      'Spent so far: no more than $1,240 at 85%, estimated from 12 finished tickets, 4 of them measured',
    )
  })
})

describe('the other setups, beside the costed one', () => {
  test('each says how much more or less it would bill at 85%, with its plan', async () => {
    const { page } = await costedForecast(OTHERS)
    const others = byRole(byRole(page, 'region', { name: 'Agent setup' }), 'list', { name: 'Other setups at 85%' })

    expect(allByRole(others, 'listitem').map(text)).toEqual([
      'Claude Code · claude-sonnet-5-5 · medium · metered −$232',
      'Codex · gpt-5 · high · metered +$1,020',
      'Claude Code · claude-opus-5-5 · high · metered ±$0.00',
      'Claude Code · claude-haiku-5-5 · low · metered needs usage per ticket and prices',
    ])
    expect(text(byRole(page, 'region', { name: 'Agent setup' }))).toContain('Other setups at 85%, against the costed one')
  })

  test('a setup that needs prices or usage links to its form on Agent setups', async () => {
    const { page } = await costedForecast(OTHERS)
    const others = byRole(byRole(page, 'region', { name: 'Agent setup' }), 'list', { name: 'Other setups at 85%' })

    expect(byRole(others, 'link', { name: 'needs usage per ticket and prices' }).getAttribute('href')).toBe('/agent-setups?setup=5')
  })

  test('with no other setup, none are listed', async () => {
    const { page } = await costedForecast(COSTED)

    expect(hasRole(page, 'list', { name: 'Other setups at 85%' })).toBe(false)
  })
})

describe('with a costed setup that needs prices or usage', () => {
  test('says so in place of a cost, linking to the setup on Agent setups, and bills nothing', async () => {
    const { view, page } = await costedForecast({ kind: 'needs', setup: SETUP, needs: ['usage', 'prices'] })

    expect(text(one(page, 'h1'))).toBe(`Starting 1 Sep 2026: 85% confident of finishing by ${headline(view)}`)
    expect(text(one(page, 'header'))).toContain(
      'Claude Code · claude-opus-5-5 · medium, the costed setup, needs usage per ticket and prices before the forecast can be costed',
    )
    expect(byRole(one(page, 'header'), 'link', { name: 'Agent setups' }).getAttribute('href')).toBe('/agent-setups?setup=2')
    expect(text(one(page, 'main'))).not.toContain('bills')
  })
})

describe('with no cost', () => {
  test('the screen is as it is without cost: no bill, no lede on cost, and no Agent setup section', async () => {
    const { page } = await costedForecast()

    expect(text(one(page, 'main'))).not.toMatch(/bills|AI spend|\$/)
    expect(hasRole(page, 'region', { name: 'Agent setup' })).toBe(false)
  })
})

describe('warnings about prices', () => {
  test('stale prices, a model models.dev no longer lists, and a failed fetch show in Warnings, with “Fetch prices again”', async () => {
    const view = forecast(await (await entered('100', ['4', '8'])).milestoneForecastView())
    const page = drawn({
      ...view,
      cost: COSTED,
      costWarnings: [
        { kind: 'stale', model: 'claude-opus-5-5', asOf: '2026-11-20T09:00:00Z' },
        { kind: 'delisted', model: 'claude-opus-5-5', asOf: '2026-11-20T09:00:00Z' },
        { kind: 'fetchFailed', reason: 'models.dev answered 503' },
      ],
    })
    const warnings = byRole(page, 'region', { name: 'Warnings' })

    expect(all(warnings, 'p.warning').map(text)).toEqual([
      '⚠ Prices: claude-opus-5-5’s prices are stale, last fetched from models.dev on 20 Nov 2026.',
      '⚠ Prices: models.dev no longer lists claude-opus-5-5; prices as of 20 Nov 2026.',
      '⚠ Prices: they couldn’t be fetched again: models.dev answered 503.',
    ])
    expect(one(warnings, 'form').getAttribute('action')).toBe('/agent-setups/fetch-prices')
    expect(text(byRole(warnings, 'button'))).toBe('Fetch prices again')
  })

  test('none, with prices fresh', async () => {
    const { page } = await costedForecast(COSTED)

    expect(all(page, 'form[action="/agent-setups/fetch-prices"]')).toEqual([])
  })
})

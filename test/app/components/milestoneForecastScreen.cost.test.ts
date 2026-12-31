import { CSSStyleRule, type Document, type Element } from 'happy-dom'
import { describe, expect, test } from 'vitest'
import type { CostShown } from '../../../src/forecast/index.js'
import { all, allByRole, byRole, hasRole, one, text } from '../dom.js'
import { COSTED, SETUP, dateSaid, drawn, entered, forecast, half, headline, withCost } from './milestoneForecastScreenHarness.js'

// The Milestone forecast screen's cost (spec #451; spec #701, ticket #703): the date alone in the headline and the
// rows, and the Cost section below them, which holds all of Cost (ticket #704); drawn from a forecast Seam B gives,
// its cost written here as a costing would give it.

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

/** A metered setup's spent so far, as the costing gives it: from 12 finished tickets, 4 of them measured. */
const SPENT = {
  finished: 12,
  measured: 4,
  costs: [
    { percent: 50, dollars: 1_100 },
    { percent: 85, dollars: 1_240.4 },
  ],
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
    [...sheet.cssRules].flatMap((rule) => (rule instanceof CSSStyleRule ? [{ selector: rule.selectorText, style: rule.style.cssText }] : [])),
  )

/** Checkout v2's forecast, 100 tickets at 4–8 a week from 1 Sep 2026, with `cost` as the costing gave it. */
async function costedForecast(cost?: CostShown) {
  const view = forecast(await (await entered('100', ['4', '8'])).milestoneForecastView())
  return { view, page: drawn(cost ? withCost(view, cost) : view) }
}

describe('with a costed setup', () => {
  test('the headline gives the start, the confidence and the date alone, with no Cost', async () => {
    const { view, page } = await costedForecast(COSTED)

    expect(text(one(page, 'h1'))).toBe(`Starting 1 Sep 2026: 85% confident of finishing by ${headline(view)}`)
  })

  test('the lede gives the 50% date, the tickets left and the pace, and nothing of Cost', async () => {
    const { view, page } = await costedForecast(COSTED)

    expect(text(one(page, '.lede'))).toBe(`Half the simulations finish by ${half(view)}. 100 tickets are left. Pace: 4–8 tickets per week (range).`)
    expect(text(one(page, 'header'))).not.toMatch(/\$|Costed with|US dollars|AI spend/)
  })

  test('a 50% date beyond the horizon is said in the lede as the rows say it, later than the horizon', async () => {
    const { view } = await costedForecast()
    const beyond = { ...view, dates: view.dates.map((date) => (date.percent === 50 ? { ...date, date: null } : date)) }

    expect(text(one(drawn(withCost(beyond, COSTED)), '.lede'))).toContain(`Half the simulations finish later than ${dateSaid(view.horizonDate)}.`)
  })

  test('each date row is a confidence level and a date, a date beyond the horizon included, with no Cost', async () => {
    const { view } = await costedForecast()
    const beyond = { ...view, dates: view.dates.map((date) => (date.percent === 95 ? { ...date, date: null } : date)) }
    const rows = all(byRole(drawn(withCost(beyond, COSTED)), 'region', { name: 'Forecast' }), 'li').map(text)

    expect(rows).toEqual([
      ...view.dates.slice(0, -1).map(({ percent, date }) => `${percent}% confident by ${dateSaid(date)}`),
      `95% confident: later than ${dateSaid(view.horizonDate)}`,
    ])
  })

  test('with capacity compared, each row is a confidence level and its dates, with no Cost', async () => {
    const { view } = await costedForecast()
    const comparison = view.dates.map(({ percent, date }) => ({ percent, withCapacity: date, atUsual: date, shift: { periods: 0, words: 'no change' } }))
    const page = drawn(withCost({ ...view, comparison }, COSTED))

    expect(all(byRole(page, 'region', { name: 'Forecast' }), 'tbody tr').map(text)).toEqual(
      view.dates.map(({ percent, date }) => `${percent}% confident by ${dateSaid(date)} ${dateSaid(date)} no change`),
    )
  })
})

describe('the Cost section', () => {
  test('holds all of Cost: the page has no Agent setup region, and the side column holds Pace and Capacity alone', async () => {
    const { page } = await costedForecast(OTHERS)
    const side = byRole(page, 'complementary', { name: 'Pace' })

    expect(hasRole(page, 'region', { name: 'Agent setup' })).toBe(false)
    expect(all(side, 'h2, summary .title').map(text)).toEqual(['Pace', 'Capacity'])
    expect(text(side)).not.toContain('$')
  })

  test('follows When it could finish, outside the side column, headed with the likely and up to figures', async () => {
    const { page } = await costedForecast(COSTED)
    const regions = allByRole(page, 'region').map((region) => region.getAttribute('aria-label'))
    const section = byRole(page, 'region', { name: 'Cost' })

    expect(regions.indexOf('Cost')).toBeGreaterThan(regions.indexOf('Forecast'))
    expect(section.closest('aside')).toBeNull()
    expect(text(one(section, 'h2'))).toBe('Cost: likely $412, up to $584')
  })

  test('says, in order, what likely and up to mean, spent so far, the costed setup, the other setups, the split and the Cost for each ticket left', async () => {
    const { page } = await costedForecast({ ...OTHERS, spent: SPENT, measured: { tickets: 4 } } as CostShown)
    const section = byRole(page, 'region', { name: 'Cost' })

    expect(all(section, ':scope > p, :scope > ul, :scope > [role="img"]').map((part) => part.getAttribute('aria-label') ?? text(part))).toEqual([
      'Likely is the 50% figure and up to is the 85% one. Cost is what the agents bill, not people’s time, and each is read on its own: 85% for the date and 85% for the Cost is not 85% for both.',
      'Spent so far: an estimated $1,240 or less (85% confident), from 12 finished tickets, 4 of them measured.',
      'Costed with Claude Code · claude-opus-5-5 · medium, metered. Change',
      'In US dollars.',
      'Other setups at 85%, against the costed one:',
      'Other setups at 85%',
      'Cost by token kind: Input 20%, Output 30%, Cache write 0%, Cache read 50%',
      'Input 20% Output 30% Cache write 0% Cache read 50%',
      '$2.10 a ticket, typically; $1.20–$3.40, measured from 4 tickets',
    ])
  })

  test('compares Cost with no amount', async () => {
    const { page } = await costedForecast(COSTED)

    expect(text(byRole(page, 'region', { name: 'Cost' }))).not.toMatch(/\b(over|within|agreed|budget)\b/i)
  })
})

describe('the costed setup and the split by token kind', () => {
  test('changes it on Agent setups, and shows its split by token kind, every kind named, and its cost per ticket', async () => {
    const { page } = await costedForecast(COSTED)
    const section = byRole(page, 'region', { name: 'Cost' })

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
    const segments = all(byRole(page, 'region', { name: 'Cost' }), '.split .segment')

    expect(segments.map((segment) => text(one(segment, '[role="tooltip"]')))).toEqual([
      `Input, 20%: ${MEANINGS[0]}`,
      `Output, 30%: ${MEANINGS[1]}`,
      `Cache read, 50%: ${MEANINGS[3]}`,
    ])
    expect(segments.map((segment) => segment.getAttribute('title'))).toEqual([null, null, null])
  })

  test('a tooltip is hidden until its trigger, each segment and legend item, is hovered or focused', async () => {
    const { page } = await costedForecast(COSTED)
    const rules = styleRules(page)
    const revealing = rules.find(({ selector }) => selector.split(', ').includes('.has-tooltip:hover > .tooltip'))

    expect(rules.find(({ selector }) => selector === '.has-tooltip > .tooltip')?.style).toContain('visibility: hidden')
    expect(revealing?.selector.split(', ')).toEqual(expect.arrayContaining(['.has-tooltip:hover > .tooltip', '.has-tooltip:focus-visible > .tooltip']))
    expect(revealing?.style).toBe('visibility: visible;')
    expect(all(page, '.split .segment, .split-legend li').filter((trigger) => !trigger.classList.contains('has-tooltip'))).toEqual([])
  })

  test('the bar clips nothing, so no segment’s tooltip is cut off', async () => {
    const { page } = await costedForecast(COSTED)

    expect(styleRules(page).find(({ selector }) => selector === '.cost-section .split')?.style).not.toContain('overflow')
  })

  test('measured usage says how many tickets its cost per ticket is measured from', async () => {
    const { page } = await costedForecast({ ...COSTED, measured: { tickets: 12 } } as CostShown)

    expect(text(byRole(page, 'region', { name: 'Cost' }))).toContain('$2.10 a ticket, typically; $1.20–$3.40, measured from 12 tickets')
  })
})

describe('a metered setup’s spent so far', () => {
  const spent = SPENT

  test('is an estimate, 85% confident, from how many finished tickets, and how many are measured', async () => {
    const { page } = await costedForecast({ ...COSTED, spent } as CostShown)

    expect(text(one(byRole(page, 'region', { name: 'Cost' }), '.spent'))).toBe(
      'Spent so far: an estimated $1,240 or less (85% confident), from 12 finished tickets, 4 of them measured.',
    )
  })

  test('hovering or focusing it says how it is estimated, in a tooltip', async () => {
    const { page } = await costedForecast({ ...COSTED, spent } as CostShown)
    const line = one(byRole(page, 'region', { name: 'Cost' }), '.spent')

    expect(line.classList.contains('has-tooltip')).toBe(true)
    expect(line.getAttribute('tabindex')).toBe('0')
    expect(described(page, line)).toBe(
      'This is an estimate as unmeasured finished tickets are estimated from the forecast’s cost per ticket, and measured ones are priced from their usage records.',
    )
  })

  test('with shared usage not yet spread says how much, over how many of its tickets, and how it is priced', async () => {
    const { page } = await costedForecast({ ...COSTED, spent: { ...spent, shared: { tickets: 3, dollars: 42 } } } as CostShown)
    const line = one(byRole(page, 'region', { name: 'Cost' }), '.spent')

    expect(text(line)).toBe(
      'Spent so far: an estimated $1,240 or less (85% confident), from 12 finished tickets, 4 of them measured. This includes $42.00 of shared usage from parent tickets, split over 3 of this milestone’s tickets.',
    )
    expect(described(page, line)).toContain('Until one of the parent’s tickets finishes, the cost is split evenly over all of them.')
  })
})

describe('the other setups, beside the costed one', () => {
  test('each says how much more or less it would bill at 85%, with its plan', async () => {
    const { page } = await costedForecast(OTHERS)
    const others = byRole(byRole(page, 'region', { name: 'Cost' }), 'list', { name: 'Other setups at 85%' })

    expect(allByRole(others, 'listitem').map(text)).toEqual([
      'Claude Code · claude-sonnet-5-5 · medium · metered −$232',
      'Codex · gpt-5 · high · metered +$1,020',
      'Claude Code · claude-opus-5-5 · high · metered ±$0.00',
      'Claude Code · claude-haiku-5-5 · low · metered needs usage per ticket and prices',
    ])
    expect(text(byRole(page, 'region', { name: 'Cost' }))).toContain('Other setups at 85%, against the costed one')
  })

  test('a setup that needs prices or usage links to its form on Agent setups', async () => {
    const { page } = await costedForecast(OTHERS)
    const others = byRole(byRole(page, 'region', { name: 'Cost' }), 'list', { name: 'Other setups at 85%' })

    expect(byRole(others, 'link', { name: 'needs usage per ticket and prices' }).getAttribute('href')).toBe('/agent-setups?setup=5')
  })

  test('with no other setup, none are listed', async () => {
    const { page } = await costedForecast(COSTED)

    expect(hasRole(page, 'list', { name: 'Other setups at 85%' })).toBe(false)
  })
})

describe('with a costed setup that needs prices or usage', () => {
  test('the Cost section says so under its heading alone, with no figure, linking to the setup on Agent setups', async () => {
    const { page } = await costedForecast({ kind: 'needs', setup: SETUP, needs: ['usage', 'prices'] })
    const section = byRole(page, 'region', { name: 'Cost' })

    expect(text(one(section, 'h2'))).toBe('Cost')
    expect(all(section, 'p').map(text)).toEqual([
      '⚠ Claude Code · claude-opus-5-5 · medium, the costed setup, needs usage per ticket and prices before the forecast can be costed: Agent setups.',
    ])
    expect(byRole(section, 'link', { name: 'Agent setups' }).getAttribute('href')).toBe('/agent-setups?setup=2')
    expect(text(section)).not.toContain('$')
  })

  test('the header holds no warning, and the date, chart and table are as with a costed setup', async () => {
    const needs = (await costedForecast({ kind: 'needs', setup: SETUP, needs: ['usage'] })).page
    const costed = (await costedForecast(COSTED)).page
    const shown = (on: typeof needs) => [text(one(on, 'header')), ...['Forecast', 'Finish graph'].map((name) => text(byRole(on, 'region', { name })))]

    expect(shown(needs)).toEqual(shown(costed))
    expect(text(one(needs, 'header'))).not.toMatch(/⚠|needs/)
  })
})

describe('with no cost', () => {
  test('the headline, lede and rows are as with one, and there is no Cost section and no Agent setup section', async () => {
    const { page } = await costedForecast()
    const costed = (await costedForecast(COSTED)).page
    const shown = (on: typeof page) => [text(one(on, 'header')), text(byRole(on, 'region', { name: 'Forecast' }))]

    expect(shown(page)).toEqual(shown(costed))
    expect(text(one(page, 'main'))).not.toContain('$')
    expect(hasRole(page, 'region', { name: 'Cost' })).toBe(false)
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

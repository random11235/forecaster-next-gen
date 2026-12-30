import { describe, expect, test } from 'vitest'
import { renderAgentSetupsScreen } from '../../../src/app/agentSetupsScreen.js'
import type { AgentSetupForm, AgentSetupsView } from '../../../src/forecast/index.js'
import type { Element } from 'happy-dom'
import { accessibleName, all, allByRole, around, byRole, one, postsTo, render, text } from '../dom.js'

/** The values of the fields `selector` finds in `scope`, as the page sets them. */
const values = (scope: Element, selector: string): (string | null)[] => all(scope, selector).map((field) => field.getAttribute('value'))

const HARNESSES = [
  { harness: 'claudeCode', name: 'Claude Code', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], provider: 'anthropic' },
  { harness: 'codex', name: 'Codex', efforts: ['minimal', 'low', 'medium', 'high', 'xhigh'], provider: 'openai' },
]
const BLANK = { low: '', high: '' }
const fetched = (dollars: number) => ({ dollars, source: 'modelsDev', fetched: dollars, readsDifferently: false, stale: false }) as const
const NONE = { source: 'none', readsDifferently: false, stale: false } as const
const OPUS: AgentSetupForm = {
  id: 1,
  name: 'Claude Code · claude-opus-5-5 · medium',
  harness: 'Claude Code',
  model: { provider: 'anthropic', id: 'claude-opus-5-5' },
  effort: 'medium',
  plan: 'metered',
  subscription: { seats: '', fee: '', feeAsOf: '', planPage: 'https://claude.com/pricing' },
  usage: { input: { low: '20000', high: '60000' }, output: BLANK, cacheWrite: BLANK, cacheRead: BLANK },
  usageSource: 'typed',
  prices: { input: '4', output: '', cacheWrite: '', cacheRead: '' },
  pricesShown: {
    kinds: {
      input: { dollars: 4, source: 'typed', typedAt: '2026-12-03T10:00:00Z', fetched: 5, readsDifferently: true, stale: false },
      output: { ...fetched(25), stale: true },
      cacheWrite: NONE,
      cacheRead: fetched(0.5),
    },
    fetchedAt: '2026-11-20T09:00:00Z',
  },
  sharingPrices: ['Claude Code · claude-opus-5-5 · high'],
  costed: false,
  needs: ['usage', 'prices'],
}
const WITH_SETUPS: AgentSetupsView = {
  setups: [
    { id: 1, name: OPUS.name, plan: 'metered', usageTyped: false, usageSource: 'typed', picked: true, costed: false, needs: ['usage', 'prices'] },
    { id: 2, name: 'Claude Code · claude-opus-5-5 · high', plan: 'metered', usageTyped: true, usageSource: 'measured', picked: false, costed: true, needs: [] },
  ],
  form: OPUS,
  harnesses: HARNESSES,
  catalogue: [],
  priceFetch: { attemptedAt: '2026-12-06T09:00:00Z', succeededAt: '2026-11-20T09:00:00Z', failure: 'models.dev answered 503' },
}
const NO_SETUPS: AgentSetupsView = { setups: [], adding: { harness: '', effort: '', provider: '', model: '' }, harnesses: HARNESSES, catalogue: [] }

describe('the Agent setups screen', () => {
  test('each section saving as it changes has a message place, for the script’s "Saved" and "Not saved" (#646); Add a setup, posting on its button, has none', () => {
    const page = render(renderAgentSetupsScreen(WITH_SETUPS))

    const places = allByRole(page, 'status').map((place) => [accessibleName(around(place, 'section')), text(place)])
    expect(places.length).toBeGreaterThan(0)
    expect(places.every(([, said]) => said === '')).toBe(true)
    expect(all(page, 'section.input:not(.submits)').map((section) => byRole(section, 'status'))).toHaveLength(places.length)
    expect(byRole(render(renderAgentSetupsScreen(NO_SETUPS)), 'region', { name: 'Add a setup' }).querySelector('[role=status]')).toBeNull()
  })

  test('with no setups, says so, and offers Add a setup: the harnesses, and each one’s own efforts', () => {
    const page = render(renderAgentSetupsScreen(NO_SETUPS))

    expect(text(one(page, 'h1'))).toBe('No agent setups yet.')
    const add = byRole(page, 'region', { name: 'Add a setup' })
    expect(postsTo(one(add, 'form'))).toBe('/agent-setups/add')
    expect(all(add, 'select[name=harness] option').map(text)).toEqual(['Pick one', 'Claude Code', 'Codex'])
    expect(all(add, 'select[name=effort] optgroup').map((group) => [group.getAttribute('label'), all(group, 'option').map(text)])).toEqual([
      ['Claude Code', ['low', 'medium', 'high', 'xhigh', 'max']],
      ['Codex', ['minimal', 'low', 'medium', 'high', 'xhigh']],
    ])
  })

  test('adding refused, keeps what was typed and says why', () => {
    const adding = {
      harness: 'codex',
      effort: 'max',
      provider: 'openai',
      model: 'gpt-6',
      error: 'Codex’s effort is one of minimal, low, medium, high or xhigh.',
    }
    const add = byRole(render(renderAgentSetupsScreen({ ...NO_SETUPS, adding })), 'region', { name: 'Add a setup' })

    expect(text(byRole(add, 'alert'))).toBe(adding.error)
    expect(all(add, 'option[selected]').map(text)).toEqual(['Codex'])
    expect(values(add, 'input[type=text]')).toEqual(['openai', 'gpt-6'])
  })

  test('lists each setup by name with its plan and what it needs, the picked one marked, the costed one badged, and Add a setup', () => {
    const list = byRole(render(renderAgentSetupsScreen(WITH_SETUPS)), 'region', { name: 'Agent setups' })

    expect(allByRole(list, 'listitem').map(text)).toEqual([
      'Claude Code · claude-opus-5-5 · medium metered · Needs usage per ticket · Needs prices',
      'Claude Code · claude-opus-5-5 · high Costs the forecast metered · usage measured',
    ])
    expect(one(list, '[aria-current]').getAttribute('href')).toBe('/agent-setups?setup=1')
    expect(byRole(list, 'link', { name: 'Add a setup' }).getAttribute('href')).toBe('/agent-setups?add')
  })

  test('shows the picked setup’s form in numbered sections, its usage and prices as saved, posting with the setup', () => {
    const page = render(renderAgentSetupsScreen(WITH_SETUPS))

    expect(all(page, 'section.input').map((section) => text(one(section, '.number')) + ' ' + text(one(section, 'h2')))).toEqual([
      '01 Harness and model',
      '02 Pricing plan',
      '03 Usage per ticket',
      '04 Prices',
    ])
    const usage = byRole(page, 'region', { name: 'Usage per ticket' })
    expect(text(usage)).toContain('Each range is the milestone’s average per ticket, so a single ticket can fall outside it. Thinking counts as output')
    expect(text(usage)).toContain('Cache reads are usually the biggest number, often several million a ticket.')
    expect(text(usage)).toContain('Needs usage per ticket.')
    expect(values(usage, 'input[type=number]').slice(0, 2)).toEqual(['20000', '60000'])
    expect(postsTo(one(usage, 'form'))).toBe('/agent-setups/usage')
    const prices = byRole(page, 'region', { name: 'Prices' })
    expect(text(prices)).toContain('in US dollars')
    expect(text(prices)).toContain('Shared with Claude Code · claude-opus-5-5 · high.')
    expect(values(prices, 'input[type=number]')).toEqual(['4', '', '', ''])
    expect(postsTo(around(byRole(page, 'button', { name: `Remove ${OPUS.name}` }), 'form'))).toBe('/agent-setups/remove')
  })

  test('a change refused shows why in its section, keeping what was typed', () => {
    const form = {
      ...OPUS,
      usage: { ...OPUS.usage, input: { low: '9', high: '2' } },
      refused: { section: 'usage', error: 'Input’s low is above its high.' },
    } as const
    const usage = byRole(render(renderAgentSetupsScreen({ ...WITH_SETUPS, form })), 'region', { name: 'Usage per ticket' })

    expect(text(byRole(usage, 'alert'))).toBe('Input’s low is above its high.')
    expect(values(usage, 'input[type=number]')[0]).toBe('9')
  })
})

describe('a setup’s pricing plan', () => {
  test('metered, chooses between metered and subscription, saving the plan as it changes', () => {
    const plan = byRole(render(renderAgentSetupsScreen(WITH_SETUPS)), 'region', { name: 'Pricing plan' })

    expect(postsTo(one(plan, 'form'))).toBe('/agent-setups/plan')
    expect(all(plan, 'input[type=radio]').map((radio) => [radio.getAttribute('value'), radio.hasAttribute('checked')])).toEqual([
      ['metered', true],
      ['subscription', false],
    ])
    expect(all(plan, 'input[name=seats]')).toEqual([])
  })

  test('a subscription takes seats, a fee per seat a month and its as-of date, with the annual ÷ 12 hint and the provider’s plan page, and shows no prices', () => {
    const form: AgentSetupForm = {
      ...OPUS,
      plan: 'subscription',
      subscription: { seats: '4', fee: '100', feeAsOf: '2026-12-01', planPage: 'https://claude.com/pricing' },
      needs: [],
    }
    const page = render(renderAgentSetupsScreen({ ...WITH_SETUPS, form }))
    const plan = byRole(page, 'region', { name: 'Pricing plan' })

    expect(values(plan, 'input[name=seats], input[name=fee], input[name=feeAsOf]')).toEqual(['4', '100', '2026-12-01'])
    expect(text(plan)).toContain('On an annual plan, type the annual fee ÷ 12.')
    expect(text(plan)).toContain('The fee is as of 1 Dec 2026, as typed.')
    expect(text(plan)).not.toMatch(/stale/i)
    expect(byRole(plan, 'link', { name: 'the provider’s plan page' }).getAttribute('href')).toBe('https://claude.com/pricing')
    expect(all(page, 'section.input:not([hidden])').map((section) => text(one(section, 'h2')))).toEqual([
      'Harness and model',
      'Pricing plan',
      'Usage per ticket',
    ])
    expect(all(page, 'input[name=input]')).toEqual([])
  })

  test('a subscription needing its seats and fee says so, and the list names its plan', () => {
    const form: AgentSetupForm = { ...OPUS, plan: 'subscription', subscription: { seats: '', fee: '', feeAsOf: '' }, needs: ['seatsAndFee'] }
    const setups = [{ ...WITH_SETUPS.setups[0]!, plan: 'subscription', needs: ['seatsAndFee'] as const }]
    const page = render(renderAgentSetupsScreen({ ...WITH_SETUPS, setups, form }))

    expect(text(byRole(page, 'region', { name: 'Pricing plan' }))).toContain('Needs seats and a fee.')
    expect(text(byRole(page, 'region', { name: 'Agent setups' }))).toContain('subscription · Needs seats and a fee')
  })

  test('a plan refused shows why, keeping what was typed', () => {
    const form: AgentSetupForm = {
      ...OPUS,
      plan: 'subscription',
      subscription: { seats: '2.5', fee: '100', feeAsOf: '' },
      refused: { section: 'plan', error: 'Seats must be a whole number, 0 or more.' },
    }
    const plan = byRole(render(renderAgentSetupsScreen({ ...WITH_SETUPS, form })), 'region', { name: 'Pricing plan' })

    expect(text(byRole(plan, 'alert'))).toBe('Seats must be a whole number, 0 or more.')
    expect(values(plan, 'input[name=seats]')).toEqual(['2.5'])
  })

  test('Add a setup offers either plan, metered unless chosen', () => {
    const page = render(renderAgentSetupsScreen(NO_SETUPS))

    expect(all(page, 'input[name=plan]').map((radio) => [radio.getAttribute('value'), radio.hasAttribute('checked')])).toEqual([
      ['metered', true],
      ['subscription', false],
    ])
  })
})

describe('prices following models.dev', () => {
  const CATALOGUE = [
    { provider: 'anthropic', id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' },
    { provider: 'anthropic', id: 'claude-opus-5-5', name: 'Claude Opus 5.5' },
    { provider: 'openai', id: 'gpt-6', name: 'GPT-6' },
    { provider: 'kilo', id: 'anthropic/claude-opus-5-5', name: 'Claude Opus 5.5' },
  ]

  test('Add a setup’s model picker lists the catalogue by name, provider and id, by provider in its order, with adding by name beside it', () => {
    const add = byRole(render(renderAgentSetupsScreen({ ...NO_SETUPS, catalogue: CATALOGUE })), 'region', { name: 'Add a setup' })

    expect(all(add, 'select[name=pick] optgroup').map((group) => [group.getAttribute('label'), all(group, 'option').map(text)])).toEqual([
      ['anthropic', ['Claude Haiku 5.5 · anthropic · claude-haiku-5-5', 'Claude Opus 5.5 · anthropic · claude-opus-5-5']],
      ['openai', ['GPT-6 · openai · gpt-6']],
      ['kilo', ['Claude Opus 5.5 · kilo · anthropic/claude-opus-5-5']],
    ])
    expect(all(add, 'option[value="anthropic/claude-opus-5-5"]')).toHaveLength(1)
    expect(all(add, 'input[name=provider], input[name=model]').map((field) => field.hasAttribute('required'))).toEqual([false, false])
  })

  test('Add a setup offers a box to find a model in the picker, which its script shows', () => {
    const add = byRole(render(renderAgentSetupsScreen({ ...NO_SETUPS, catalogue: CATALOGUE })), 'region', { name: 'Add a setup' })
    const find = one(add, 'input[type=search]')

    expect(text(around(find, 'label'))).toBe('Find a model')
    expect(find.hasAttribute('name')).toBe(false)
    expect(around(find, 'label').hasAttribute('hidden')).toBe(true)
  })

  test('with no catalogue, only adding by name is offered', () => {
    const add = byRole(render(renderAgentSetupsScreen(NO_SETUPS)), 'region', { name: 'Add a setup' })

    expect(all(add, 'select[name=pick]')).toEqual([])
    expect(all(add, 'input[name=provider], input[name=model]').map((field) => field.hasAttribute('required'))).toEqual([true, true])
  })

  test('says when prices were last fetched, why the last fetch failed, and offers “Fetch prices again”', () => {
    const page = render(renderAgentSetupsScreen(WITH_SETUPS))
    const fetch = around(byRole(page, 'button', { name: 'Fetch prices again' }), 'form')

    expect(postsTo(fetch)).toBe('/agent-setups/fetch-prices')
    expect(text(fetch)).toContain('Prices last fetched from models.dev on 20 Nov 2026.')
    expect(text(fetch)).toContain('The fetch on 6 Dec 2026 failed: models.dev answered 503. Saved prices are kept.')
  })

  test('shows the prices read-only, each from models.dev or typed, stale flagged, with “Override prices” holding the typed fields', () => {
    const prices = byRole(render(renderAgentSetupsScreen({ ...WITH_SETUPS, form: { ...OPUS, needs: [] } })), 'region', { name: 'Prices' })

    expect(
      all(prices, 'table.prices tbody tr').map((row) =>
        all(row, 'td')
          .slice(0, 2)
          .map(text)
          .concat(text(all(row, 'td')[2]!).split(' models.dev reads')[0]!),
      ),
    ).toEqual([
      ['Input', '$4.00', 'typed 3 Dec 2026'],
      ['Output', '$25.00', 'models.dev, fetched 20 Nov 2026 stale'],
      ['Cache write', '—', 'no price yet'],
      ['Cache read', '$0.50', 'models.dev, fetched 20 Nov 2026'],
    ])
    const override = one(prices, 'details.override')
    expect(text(one(override, 'summary'))).toBe('Override prices')
    expect(override.hasAttribute('open')).toBe(false)
    expect(postsTo(one(override, 'form'))).toBe('/agent-setups/prices')
  })

  test('a typed price models.dev reads differently carries the chip, whose “Follow models.dev” posts that kind', () => {
    const page = render(renderAgentSetupsScreen(WITH_SETUPS))
    const chip = one(byRole(page, 'region', { name: 'Prices' }), 'details.reads-differently')

    expect(text(one(chip, 'summary'))).toBe('models.dev reads differently')
    expect(text(chip)).toContain('models.dev lists $5.00 per million tokens.')
    expect(text(one(chip, 'button[form]'))).toBe('Follow models.dev')
    const follow = page.querySelector(`#${one(chip, 'button[form]').getAttribute('form')}`) as unknown as Element
    expect(postsTo(follow)).toBe('/agent-setups/follow-models-dev')
    expect(values(follow, 'input[type=hidden]')).toEqual(['1', 'input'])
  })

  test('a model models.dev no longer lists is flagged, with the date its prices are as of', () => {
    const form = { ...OPUS, pricesShown: { ...OPUS.pricesShown, delisted: true as const } }
    const prices = byRole(render(renderAgentSetupsScreen({ ...WITH_SETUPS, form })), 'region', { name: 'Prices' })

    expect(text(prices)).toContain('models.dev no longer lists claude-opus-5-5; prices as of 20 Nov 2026.')
  })
})

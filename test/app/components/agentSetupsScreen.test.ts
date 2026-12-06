import { describe, expect, test } from 'vitest'
import { renderAgentSetupsScreen } from '../../../src/app/agentSetupsScreen.js'
import type { AgentSetupForm, AgentSetupsView } from '../../../src/forecast/index.js'
import type { Element } from 'happy-dom'
import { all, allByRole, around, byRole, one, postsTo, render, text } from '../dom.js'

/** The values of the fields `selector` finds in `scope`, as the page sets them. */
const values = (scope: Element, selector: string): (string | null)[] => all(scope, selector).map((field) => field.getAttribute('value'))

const HARNESSES = [
  { harness: 'claudeCode', name: 'Claude Code', efforts: ['low', 'medium', 'high', 'xhigh', 'max'] },
  { harness: 'codex', name: 'Codex', efforts: ['minimal', 'low', 'medium', 'high', 'xhigh'] },
]
const BLANK = { low: '', high: '' }
const OPUS: AgentSetupForm = {
  id: 1,
  name: 'Claude Code · claude-opus-5-5 · medium',
  harness: 'Claude Code',
  model: { provider: 'anthropic', id: 'claude-opus-5-5' },
  effort: 'medium',
  plan: 'metered',
  subscription: { seats: '', fee: '', feeAsOf: '', planPage: 'https://claude.com/pricing' },
  usage: { input: { low: '20000', high: '60000' }, output: BLANK, cacheWrite: BLANK, cacheRead: BLANK },
  prices: { input: '5', output: '25', cacheWrite: '', cacheRead: '0.5' },
  sharingPrices: ['Claude Code · claude-opus-5-5 · high'],
  costed: false,
  needs: ['usage', 'prices'],
}
const WITH_SETUPS: AgentSetupsView = {
  setups: [
    { id: 1, name: OPUS.name, plan: 'metered', usageTyped: false, picked: true, costed: false, needs: ['usage', 'prices'] },
    { id: 2, name: 'Claude Code · claude-opus-5-5 · high', plan: 'metered', usageTyped: true, picked: false, costed: true, needs: [] },
  ],
  form: OPUS,
  harnesses: HARNESSES,
}

describe('the Agent setups screen', () => {
  test('with no setups, says so, and offers Add a setup: the harnesses, and each one’s own efforts', () => {
    const page = render(renderAgentSetupsScreen({ setups: [], adding: { harness: '', effort: '', provider: '', model: '' }, harnesses: HARNESSES }))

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
    const add = byRole(render(renderAgentSetupsScreen({ setups: [], adding, harnesses: HARNESSES })), 'region', { name: 'Add a setup' })

    expect(text(byRole(add, 'alert'))).toBe(adding.error)
    expect(all(add, 'option[selected]').map(text)).toEqual(['Codex'])
    expect(values(add, 'input[type=text]')).toEqual(['openai', 'gpt-6'])
  })

  test('lists each setup by name with its plan and what it needs, the picked one marked, the costed one badged, and Add a setup', () => {
    const list = byRole(render(renderAgentSetupsScreen(WITH_SETUPS)), 'region', { name: 'Agent setups' })

    expect(allByRole(list, 'listitem').map(text)).toEqual([
      'Claude Code · claude-opus-5-5 · medium metered · Needs usage per ticket · Needs prices',
      'Claude Code · claude-opus-5-5 · high Costs the forecast metered · usage typed',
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
    expect(text(usage)).toContain('Each range is the milestone’s average per ticket, not any one ticket’s. Thinking counts as output')
    expect(text(usage)).toContain('Needs usage per ticket.')
    expect(values(usage, 'input[type=number]').slice(0, 2)).toEqual(['20000', '60000'])
    expect(postsTo(one(usage, 'form'))).toBe('/agent-setups/usage')
    const prices = byRole(page, 'region', { name: 'Prices' })
    expect(text(prices)).toContain('in US dollars')
    expect(text(prices)).toContain('Shared with Claude Code · claude-opus-5-5 · high.')
    expect(values(prices, 'input[type=number]')).toEqual(['5', '25', '', '0.5'])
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
    const page = render(renderAgentSetupsScreen({ setups: [], adding: { harness: '', effort: '', provider: '', model: '' }, harnesses: HARNESSES }))

    expect(all(page, 'input[name=plan]').map((radio) => [radio.getAttribute('value'), radio.hasAttribute('checked')])).toEqual([
      ['metered', true],
      ['subscription', false],
    ])
  })
})

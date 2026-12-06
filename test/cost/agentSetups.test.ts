import { describe, expect, test } from 'vitest'
import type { CostEdit, TokenKind } from '../../src/cost/index.js'
import { costingForTest, type CostingForTest } from './costingForTest.js'

// The Agent setups screen and its edits (spec #451, ticket #455): setups added, their usage per ticket and their
// model's prices typed, and removed; each change saved, or refused keeping what was typed.

const OPUS_MEDIUM = { kind: 'addSetup', harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5' } as const
const BLANK_RANGE = { low: '', high: '' }
const BLANK_USAGE = { input: BLANK_RANGE, output: BLANK_RANGE, cacheWrite: BLANK_RANGE, cacheRead: BLANK_RANGE }
const USAGE = {
  input: { low: '20000', high: '60000' },
  output: { low: '8000', high: '30000' },
  cacheWrite: { low: '50000', high: '150000' },
  cacheRead: { low: '600000', high: '1500000' },
}
const PRICES = { input: '5', output: '25', cacheWrite: '6.25', cacheRead: '0.5' }
const NO_PRICES = { input: undefined, output: undefined, cacheWrite: undefined, cacheRead: undefined }
/** A kind's price, neither typed nor fetched. */
const NONE = { source: 'none', readsDifferently: false, stale: false }

async function submitted(costing: CostingForTest, ...edits: CostEdit[]) {
  let last
  for (const edit of edits) last = await costing.submit(costing.context, edit)
  return last
}

const view = (costing: CostingForTest, opening = {}) => costing.agentSetupsView(costing.context, opening)

describe('with no setups', () => {
  test('lists none, and offers Add a setup with each harness’s own efforts and models.dev’s catalogue, fetched for its picker', async () => {
    const costing = costingForTest()
    costing.prices.answer = { ok: true, models: [{ provider: 'anthropic', id: 'claude-opus-5-5', name: 'Claude Opus 5.5', prices: NO_PRICES }] }

    expect(await view(costing)).toEqual({
      setups: [],
      adding: { harness: '', effort: '', provider: '', model: '' },
      harnesses: [
        { harness: 'claudeCode', name: 'Claude Code', efforts: ['low', 'medium', 'high', 'xhigh', 'max'] },
        { harness: 'codex', name: 'Codex', efforts: ['minimal', 'low', 'medium', 'high', 'xhigh'] },
      ],
      catalogue: [{ provider: 'anthropic', id: 'claude-opus-5-5', name: 'Claude Opus 5.5' }],
      priceFetch: { attemptedAt: '2026-12-06T09:00:00Z', succeededAt: '2026-12-06T09:00:00Z' },
      records: { unmatched: 0, unmatchedSetups: [], unreadable: { count: 0, tickets: [] } },
    })
    expect(costing.prices.reads).toBe(1)
  })
})

describe('adding a setup', () => {
  test('saves it, named harness · model · effort, metered, needing usage and prices, and opens its form', async () => {
    const costing = costingForTest()

    expect(await submitted(costing, OPUS_MEDIUM)).toEqual({ saved: true, opening: { setup: 1 } })
    const shown = await view(costing, { setup: 1 })

    expect(shown.setups).toEqual([
      {
        id: 1,
        name: 'Claude Code · claude-opus-5-5 · medium',
        plan: 'metered',
        usageTyped: false,
        usageSource: 'typed',
        picked: true,
        costed: false,
        needs: ['usage', 'prices'],
      },
    ])
    expect(shown.adding).toBeUndefined()
    expect(shown.form).toEqual({
      id: 1,
      name: 'Claude Code · claude-opus-5-5 · medium',
      harness: 'Claude Code',
      model: { provider: 'anthropic', id: 'claude-opus-5-5' },
      effort: 'medium',
      plan: 'metered',
      subscription: { seats: '', fee: '', feeAsOf: '', planPage: 'https://claude.com/pricing' },
      usage: BLANK_USAGE,
      usageSource: 'typed',
      measured: { tickets: 0, offeredFrom: 5, fallsBack: false, readsDifferently: false },
      prices: { input: '', output: '', cacheWrite: '', cacheRead: '' },
      pricesShown: { kinds: { input: NONE, output: NONE, cacheWrite: NONE, cacheRead: NONE } },
      sharingPrices: [],
      costed: false,
      needs: ['usage', 'prices'],
    })
  })

  test('shows the first setup’s form unless another is asked for, and Add a setup’s when adding', async () => {
    const costing = costingForTest()
    await submitted(costing, OPUS_MEDIUM, { ...OPUS_MEDIUM, effort: 'high' })

    expect((await view(costing)).form?.id).toBe(1)
    expect((await view(costing, { setup: 2 })).setups.map(({ picked }) => picked)).toEqual([false, true])
    const adding = await view(costing, { adding: true })
    expect([adding.form, adding.adding?.harness]).toEqual([undefined, ''])
  })

  test.each([
    ['an unknown harness', { harness: 'cursor' }, 'Pick the harness: Claude Code or Codex.'],
    ['an effort the harness hasn’t', { harness: 'codex', effort: 'max' }, 'Codex’s effort is one of minimal, low, medium, high or xhigh.'],
    ['no model id', { model: ' ' }, 'Type the model’s provider and id, such as anthropic and claude-opus-5-5.'],
    [
      'a model found by part of its name, none picked',
      { pick: 'opus', model: '' },
      'Pick the model from the list its name finds, or add it by its provider and id.',
    ],
    [
      'a provider and id typed in the picker, listed by no provider',
      { pick: 'anthropic/claude-opus', model: '' },
      'Pick the model from the list its name finds, or add it by its provider and id.',
    ],
    ['a plan that isn’t one, the model picked', { pick: 'anthropic/claude-opus-5-5', plan: 'barter' }, 'Pick the plan: metered or subscription.'],
  ])('with %s, is refused, keeping what was typed and saying why', async (_, typed, error) => {
    const costing = costingForTest()
    costing.prices.answer = { ok: true, models: [{ provider: 'anthropic', id: 'claude-opus-5-5', name: 'Claude Opus 5.5', prices: NO_PRICES }] }
    await view(costing)
    const { kind: _kind, ...edit } = { ...OPUS_MEDIUM, ...typed }

    const refused = await submitted(costing, { kind: 'addSetup', ...edit })

    expect(refused).toEqual({ saved: false, view: expect.objectContaining({ setups: [] }) })
    expect(refused?.saved === false && refused.view.adding).toEqual({ ...edit, error })
  })

  test('identical to one already there, is refused, naming the one it repeats', async () => {
    const costing = costingForTest()

    const refused = await submitted(costing, OPUS_MEDIUM, { ...OPUS_MEDIUM, model: ' claude-opus-5-5 ' })

    expect(refused?.saved === false && refused.view.adding?.error).toBe('Claude Code · claude-opus-5-5 · medium on the metered plan is already a setup.')
    expect((await view(costing)).setups).toHaveLength(1)
  })

  test('past 20 setups, is refused', async () => {
    const costing = costingForTest()
    for (let n = 1; n <= 20; n++) await submitted(costing, { ...OPUS_MEDIUM, model: `model-${n}` })

    const refused = await submitted(costing, OPUS_MEDIUM)

    expect(refused?.saved === false && refused.view.adding?.error).toBe('The team has 20 agent setups, the most it can have: remove one to add another.')
  })
})

describe('usage per ticket', () => {
  test('saves the four ranges, and the setup no longer needs usage', async () => {
    const costing = costingForTest()

    expect(await submitted(costing, OPUS_MEDIUM, { kind: 'setUsage', setup: 1, usage: USAGE })).toEqual({ saved: true, opening: { setup: 1 } })

    expect((await view(costing)).form).toMatchObject({ usage: USAGE, needs: ['prices'] })
  })

  test('a range half typed is kept, and the setup still needs usage', async () => {
    const costing = costingForTest()
    const usage = { ...USAGE, cacheRead: { low: '600000', high: '' } }

    await submitted(costing, OPUS_MEDIUM, { kind: 'setUsage', setup: 1, usage })

    expect((await view(costing)).form).toMatchObject({ usage, needs: ['usage', 'prices'] })
  })

  test.each([
    ['a low above its high', { output: { low: '9000', high: '800' } }, 'Output’s low is above its high.'],
    ['a fraction', { cacheRead: { low: '1', high: '2.5' } }, 'Cache read’s high must be a whole number of tokens, 0 or more.'],
    ['a number below 0', { input: { low: '-1', high: '5' } }, 'Input’s low must be a whole number of tokens, 0 or more.'],
    ['not a number', { cacheWrite: { low: 'lots', high: '5' } }, 'Cache write’s low must be a whole number of tokens, 0 or more.'],
  ])('with %s, is refused, keeping what was typed, saying why, and saving nothing', async (_, typed, error) => {
    const costing = costingForTest()
    const usage = { ...USAGE, ...typed }

    const refused = await submitted(costing, OPUS_MEDIUM, { kind: 'setUsage', setup: 1, usage })

    expect(refused?.saved === false && refused.view.form).toMatchObject({ id: 1, usage, refused: { section: 'usage', error } })
    expect((await view(costing)).form?.usage).toEqual(BLANK_USAGE)
  })
})

describe('a change refused on a setup other than the first', () => {
  test('shows that setup’s form again, as typed', async () => {
    const costing = costingForTest()
    const usage = { ...USAGE, input: { low: '5', high: '1' } }

    const refused = await submitted(costing, OPUS_MEDIUM, { ...OPUS_MEDIUM, effort: 'high' }, { kind: 'setUsage', setup: 2, usage })

    expect(refused?.saved === false && refused.view.form).toMatchObject({ id: 2, usage, refused: { section: 'usage' } })
  })
})

describe('prices', () => {
  test('are saved for the model, so every setup on it shares them, and none needs prices', async () => {
    const costing = costingForTest()
    await submitted(costing, OPUS_MEDIUM, { ...OPUS_MEDIUM, effort: 'high' }, { ...OPUS_MEDIUM, model: 'claude-haiku-5-5' })

    expect(await submitted(costing, { kind: 'setPrices', setup: 1, prices: PRICES })).toEqual({ saved: true, opening: { setup: 1 } })

    expect((await view(costing, { setup: 2 })).form).toMatchObject({
      prices: PRICES,
      sharingPrices: ['Claude Code · claude-opus-5-5 · medium'],
      needs: ['usage'],
    })
    expect((await view(costing)).setups.map(({ needs }) => needs)).toEqual([['usage'], ['usage'], ['usage', 'prices']])
  })

  test('one price missing, the setup still needs prices', async () => {
    const costing = costingForTest()

    await submitted(costing, OPUS_MEDIUM, { kind: 'setPrices', setup: 1, prices: { ...PRICES, cacheWrite: '' } })

    expect((await view(costing)).form).toMatchObject({ prices: { ...PRICES, cacheWrite: '' }, needs: ['usage', 'prices'] })
  })

  test.each([
    ['below 0', '-0.5', 'Output’s price must be a number of dollars, 0 or more.'],
    ['not finite', '1e400', 'Output’s price must be a number of dollars, 0 or more.'],
  ])('one %s is refused, keeping what was typed, saying why', async (_, price, error) => {
    const costing = costingForTest()
    const prices = { ...PRICES, output: price }

    const refused = await submitted(costing, OPUS_MEDIUM, { kind: 'setPrices', setup: 1, prices })

    expect(refused?.saved === false && refused.view.form).toMatchObject({ prices, refused: { section: 'prices', error } })
    expect((await view(costing)).form?.prices.input).toBe('')
  })

  test('following models.dev for a kind of token there isn’t keeps every price typed', async () => {
    const costing = costingForTest()
    const follow = { kind: 'followModelsDev', setup: 1, tokenKind: 'gas' as TokenKind } as const

    expect(await submitted(costing, OPUS_MEDIUM, { kind: 'setPrices', setup: 1, prices: PRICES }, follow)).toEqual({ saved: true, opening: { setup: 1 } })

    expect((await view(costing)).form?.prices).toEqual(PRICES)
  })
})

describe('an edit of a setup the team no longer has', () => {
  test.each<CostEdit>([
    { kind: 'setUsage', setup: 1, usage: USAGE },
    { kind: 'setUsageSource', setup: 1, source: 'typed' },
    { kind: 'setPrices', setup: 1, prices: PRICES },
    { kind: 'followModelsDev', setup: 1, tokenKind: 'input' },
    { kind: 'setPlan', setup: 1, plan: 'metered', seats: '', fee: '', feeAsOf: '' },
    { kind: 'costWith', setup: 1 },
  ])('$kind saves nothing, opening the screen as it opens', async (edit) => {
    const costing = costingForTest()
    await submitted(costing, OPUS_MEDIUM, { kind: 'removeSetup', setup: 1 })

    expect(await submitted(costing, edit)).toEqual({ saved: true, opening: {} })

    expect(await view(costing)).toMatchObject({ setups: [], adding: { harness: '' } })
  })
})

describe('removing a setup', () => {
  test('stops listing it, opening the list at the first setup left', async () => {
    const costing = costingForTest()
    await submitted(costing, OPUS_MEDIUM, { ...OPUS_MEDIUM, effort: 'high' })

    expect(await submitted(costing, { kind: 'removeSetup', setup: 1 })).toEqual({ saved: true, opening: {} })

    expect((await view(costing)).setups.map(({ name }) => name)).toEqual(['Claude Code · claude-opus-5-5 · high'])
  })

  test('never gives its number to a setup added after it', async () => {
    const costing = costingForTest()
    await submitted(costing, OPUS_MEDIUM, { ...OPUS_MEDIUM, effort: 'high' }, { kind: 'removeSetup', setup: 2 })

    expect(await submitted(costing, { ...OPUS_MEDIUM, effort: 'max' })).toEqual({ saved: true, opening: { setup: 3 } })
  })
})

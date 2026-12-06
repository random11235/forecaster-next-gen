import { describe, expect, test } from 'vitest'
import type { CostStorage, StoredAgentSetup } from '../../src/cost/costStorage.js'
import { openWebStorage } from '../../src/storage/webStorage.js'
import { memoryStore } from '../memoryStore.js'
import { TEAM, temporarySqliteFiles } from './storageContractFixtures.js'

// The Storage contract's cost store (spec #451): what cost/ keeps, the team's agent setups and its models' typed prices,
// in both storages, kept through a relaunch or a reload.

const sqliteFile = temporarySqliteFiles()

const NONE = { low: undefined, high: undefined }
const OPUS = { provider: 'anthropic', id: 'claude-opus-5-5' }
/** Usage typed for every kind, one range half typed. */
const SETUP: StoredAgentSetup = {
  id: 1,
  harness: 'claudeCode',
  model: OPUS,
  effort: 'medium',
  plan: 'metered',
  usage: { input: { low: 20000, high: 60000 }, output: { low: 8000, high: undefined }, cacheWrite: NONE, cacheRead: { low: 0, high: 1500000 } },
  subscription: { seats: undefined, fee: undefined, feeAsOf: undefined },
  usageSource: 'typed',
}
/** On a subscription, its fee typed to the cent, as of a date. */
const CODEX: StoredAgentSetup = {
  ...SETUP,
  id: 2,
  harness: 'codex',
  model: { provider: 'openai', id: 'gpt-6' },
  effort: 'minimal',
  plan: 'subscription',
  subscription: { seats: 4, fee: 25.5, feeAsOf: '2026-12-01' },
  usageSource: 'measured',
}

/** A cost store to test, on a storage holding the team, and a way to open it again on the same data. */
const kinds: [string, () => { store: CostStorage; reopen: () => CostStorage }][] = [
  [
    'SQLite',
    () => {
      const { storage, reopen } = sqliteFile()
      storage.saveTeam(TEAM)
      return { store: storage.costStore(), reopen: () => reopen().costStore() }
    },
  ],
  [
    'browser',
    () => {
      const items = memoryStore()
      return { store: openWebStorage(items).costStore(), reopen: () => openWebStorage(items).costStore() }
    },
  ],
]

describe.each(kinds)('%s storage’s cost store', (_, opened) => {
  test('keeps the team’s agent setups, numbered in the order added, each replaced by its id, through a reopen', () => {
    const { store, reopen } = opened()
    const { id: _, ...setup } = SETUP

    expect(store.addAgentSetup(TEAM.id, { ...setup, usage: { ...SETUP.usage, cacheWrite: { low: 1, high: 2 } } })).toMatchObject({ id: 1 })
    expect(
      store.addAgentSetup(TEAM.id, {
        ...setup,
        harness: 'codex',
        model: CODEX.model,
        effort: 'minimal',
        plan: 'subscription',
        subscription: CODEX.subscription,
        usageSource: 'measured',
      }),
    ).toStrictEqual(CODEX)
    store.saveAgentSetup(TEAM.id, SETUP)

    expect(reopen().agentSetups(TEAM.id)).toStrictEqual([SETUP, CODEX])
    expect(reopen().agentSetups('another team')).toStrictEqual([])
  })

  test('removes a setup, whose number no setup added later is given, through a reopen', () => {
    const { store, reopen } = opened()
    const { id: _, ...setup } = SETUP
    store.addAgentSetup(TEAM.id, setup)
    store.addAgentSetup(TEAM.id, setup)

    store.removeAgentSetup(TEAM.id, 2)

    expect(reopen().addAgentSetup(TEAM.id, setup).id).toBe(3)
    expect(
      reopen()
        .agentSetups(TEAM.id)
        .map(({ id }) => id),
    ).toStrictEqual([1, 3])
  })

  test('keeps a model’s prices, typed and fetched, none until saved, replaced whole, through a reopen', () => {
    const { store, reopen } = opened()
    const blank = { typed: undefined, typedAt: undefined, fetched: undefined }
    const none = { prices: { input: blank, output: blank, cacheWrite: blank, cacheRead: blank }, fetchedAt: undefined, delisted: false }
    expect(store.modelPrices(TEAM.id, OPUS)).toStrictEqual(none)
    const fetched = (price: number) => ({ typed: undefined, typedAt: undefined, fetched: price })

    store.saveModelPrices(TEAM.id, OPUS, {
      prices: { input: fetched(5), output: fetched(25), cacheWrite: fetched(6.25), cacheRead: fetched(0.5) },
      fetchedAt: '2026-12-01T09:00:00Z',
      delisted: false,
    })
    const saved = {
      prices: { input: { typed: 4, typedAt: '2026-12-02T10:00:00Z', fetched: 5 }, output: fetched(25), cacheWrite: blank, cacheRead: fetched(0) },
      fetchedAt: '2026-12-03T09:00:00Z',
      delisted: true,
    }
    store.saveModelPrices(TEAM.id, OPUS, saved)

    expect(reopen().modelPrices(TEAM.id, OPUS)).toStrictEqual(saved)
    expect(reopen().modelPrices(TEAM.id, { provider: 'openai', id: 'claude-opus-5-5' })).toStrictEqual(none)
  })

  test('keeps the team’s last fetch of prices, none until saved, replaced whole, through a reopen', () => {
    const { store, reopen } = opened()
    expect(store.priceFetch(TEAM.id)).toBeUndefined()

    store.savePriceFetch(TEAM.id, { attemptedAt: '2026-12-01T09:00:00Z', succeededAt: '2026-12-01T09:00:00Z', failure: undefined })
    const failed = { attemptedAt: '2026-12-02T09:00:00Z', succeededAt: '2026-12-01T09:00:00Z', failure: 'models.dev answered 503' }
    store.savePriceFetch(TEAM.id, failed)

    expect(reopen().priceFetch(TEAM.id)).toStrictEqual(failed)
    expect(reopen().priceFetch('another team')).toBeUndefined()
  })

  test('keeps the setup the team costs with, none until saved and none once cleared, through a reopen', () => {
    const { store, reopen } = opened()
    expect(store.costedSetup(TEAM.id)).toBeUndefined()

    store.saveCostedSetup(TEAM.id, 2)
    expect(reopen().costedSetup(TEAM.id)).toBe(2)
    expect(reopen().costedSetup('another team')).toBeUndefined()

    reopen().saveCostedSetup(TEAM.id, undefined)
    expect(reopen().costedSetup(TEAM.id)).toBeUndefined()
  })
})

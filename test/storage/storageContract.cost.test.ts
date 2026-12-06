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
}
const CODEX: StoredAgentSetup = { ...SETUP, id: 2, harness: 'codex', model: { provider: 'openai', id: 'gpt-6' }, effort: 'minimal' }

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
  test('keeps the team’s agent setups in the order added, each replaced by its id, through a reopen', () => {
    const { store, reopen } = opened()

    store.saveAgentSetup(TEAM.id, CODEX)
    store.saveAgentSetup(TEAM.id, { ...SETUP, usage: { ...SETUP.usage, cacheWrite: { low: 1, high: 2 } } })
    store.saveAgentSetup(TEAM.id, SETUP)

    expect(reopen().agentSetups(TEAM.id)).toStrictEqual([SETUP, CODEX])
    expect(reopen().agentSetups('another team')).toStrictEqual([])
  })

  test('removes a setup', () => {
    const { store, reopen } = opened()
    store.saveAgentSetup(TEAM.id, SETUP)
    store.saveAgentSetup(TEAM.id, CODEX)

    store.removeAgentSetup(TEAM.id, 1)

    expect(reopen().agentSetups(TEAM.id)).toStrictEqual([CODEX])
  })

  test('keeps a model’s prices, none typed until saved, replaced whole, through a reopen', () => {
    const { store, reopen } = opened()
    const none = { input: undefined, output: undefined, cacheWrite: undefined, cacheRead: undefined }
    expect(store.modelPrices(TEAM.id, OPUS)).toStrictEqual(none)

    store.saveModelPrices(TEAM.id, OPUS, { input: 5, output: 25, cacheWrite: 6.25, cacheRead: 0.5 })
    store.saveModelPrices(TEAM.id, OPUS, { input: 5, output: 25, cacheWrite: undefined, cacheRead: 0 })

    expect(reopen().modelPrices(TEAM.id, OPUS)).toStrictEqual({ input: 5, output: 25, cacheWrite: undefined, cacheRead: 0 })
    expect(reopen().modelPrices(TEAM.id, { provider: 'openai', id: 'claude-opus-5-5' })).toStrictEqual(none)
  })
})

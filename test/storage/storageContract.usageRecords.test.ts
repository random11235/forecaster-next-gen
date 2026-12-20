import { describe, expect, test } from 'vitest'
import type { CostStorage, StoredUsageRecords } from '../../src/cost/costStorage.js'
import { openWebStorage } from '../../src/storage/webStorage.js'
import { memoryStore } from '../memoryStore.js'
import { TEAM, temporarySqliteFiles } from './storageContractFixtures.js'

// The Storage contract's cost store, its usage records (ticket #461): the team's records as last read from the
// tracker, their fields only, of either version, a parent's with its leaves, in both storages, kept through a relaunch or a reload.

const sqliteFile = temporarySqliteFiles()

const READ: StoredUsageRecords = {
  readAt: '2026-12-06T09:00:00Z',
  tickets: [
    {
      id: 'I_3',
      url: 'https://github.com/shop-team/shop/issues/3',
      finishedAt: '2026-11-03T10:00:00Z',
      records: [
        {
          version: 1,
          runId: 'run-1',
          timestamp: '2026-11-03T09:00:00Z',
          harness: 'claudeCode',
          harnessVersion: '2.1.0',
          effort: 'medium',
          models: [{ provider: 'anthropic', id: 'claude-opus-5-5', tokens: { input: 1, output: 2, cacheWrite: 3, cacheRead: 4 } }],
        },
        // a comment exported from a ledger names its ticket, and may name no effort
        {
          version: 2,
          runId: `${'a'.repeat(64)}/0f8e6a52-3c1d-4b7e-9a2f-5d6c7b8a9e01`,
          ticket: { tracker: 'github', project: 'shop-team/shop', ref: '3' },
          timestamp: '2026-11-03T09:30:00Z',
          harness: 'claudeCode',
          harnessVersion: '2.1.331',
          effort: null,
          models: [{ provider: 'anthropic', id: 'claude-opus-5-5', tokens: { input: 5, output: 6, cacheWrite: 7, cacheRead: 8 } }],
        },
      ],
      unreadable: 1,
    },
    // a parent, open, with its leaves, finished or not
    {
      id: 'I_10',
      url: 'https://github.com/shop-team/shop/issues/10',
      records: [],
      unreadable: 0,
      leaves: [{ id: 'I_3', finishedAt: '2026-11-03T10:00:00Z' }, { id: 'I_4' }],
    },
  ],
  failed: undefined,
}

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
  test('keeps the team’s usage records as last read, none until saved, through a reopen', () => {
    const { store, reopen } = opened()
    expect(store.usageRecords(TEAM.id)).toBeUndefined()

    store.saveUsageRecords(TEAM.id, READ)

    expect(reopen().usageRecords(TEAM.id)).toStrictEqual(READ)
    expect(reopen().usageRecords('another team')).toBeUndefined()
  })

  test('replaces them whole, a failed read kept with the read before it', () => {
    const { store, reopen } = opened()
    store.saveUsageRecords(TEAM.id, READ)
    const failed = { ...READ, failed: { at: '2026-12-07T09:00:00Z', reason: 'the tracker refused the token' } }

    store.saveUsageRecords(TEAM.id, failed)
    expect(reopen().usageRecords(TEAM.id)).toStrictEqual(failed)

    const none: StoredUsageRecords = { readAt: undefined, tickets: [], failed: failed.failed }
    reopen().saveUsageRecords(TEAM.id, none)
    expect(reopen().usageRecords(TEAM.id)).toStrictEqual(none)
  })
})

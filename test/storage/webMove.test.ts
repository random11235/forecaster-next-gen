import { describe, expect, test } from 'vitest'
import { dataToMove, forgetMovedData, openWebStorage, takerOfMovedData } from '../../src/storage/webStorage.js'
import { memoryStore } from '../memoryStore.js'
import { FORECAST, LAUNCH, TEAM } from './storageContractFixtures.js'

// The move from the Pages site (#542): the EM's data, as the old address's browser storage holds it, handed to the new
// address's, which takes it only into storage that was empty as its page opened, and only as it reads its own.

/** Browser storage holding a team, its milestone and a logged forecast, as the old address's does. */
function oldAddress(): ReturnType<typeof memoryStore> {
  const store = memoryStore()
  const storage = openWebStorage(store)
  storage.saveTeam(TEAM)
  storage.saveMilestoneInputs(LAUNCH)
  storage.saveForecastLog(FORECAST)
  return store
}

describe('the data handed over from the old address', () => {
  test('is every key the web build keeps, and none for empty storage or storage the browser refuses', () => {
    const old = oldAddress()
    old.setItem('another-site', 'theirs')

    expect(Object.keys(dataToMove(old) ?? {}).sort()).toEqual(['forecaster', 'forecaster.ledger'])
    expect(dataToMove(memoryStore())).toBeUndefined()
    expect(dataToMove(undefined)).toBeUndefined()
  })

  test('taken into empty storage, reads back as the old address read it', () => {
    const store = memoryStore()

    expect(takerOfMovedData(store)(dataToMove(oldAddress()))).toEqual({ moved: true })
    const storage = openWebStorage(store)
    expect(storage.teams()).toEqual([TEAM])
    expect(storage.milestoneInputs(TEAM.id)?.name).toBe(LAUNCH.name)
    expect(storage.forecastLogs(TEAM.id)).toHaveLength(1)
  })

  test('replaces what the new page saved itself once open, the team its first screen opens on', () => {
    const store = memoryStore()
    const take = takerOfMovedData(store)
    openWebStorage(store).saveTeam({ ...TEAM, id: 'opened-on', name: 'Opened on' })

    expect(take(dataToMove(oldAddress()))).toEqual({ moved: true })
    expect(openWebStorage(store).teams()).toEqual([TEAM])
  })

  test('is refused by storage holding any data of its own as the page opened, which it leaves as it was', () => {
    const store = memoryStore()
    store.setItem('forecaster.ledger', '{}')

    expect(takerOfMovedData(store)(dataToMove(oldAddress()))).toEqual({ refused: expect.stringContaining('already holds') })
    expect([...store.items]).toEqual([['forecaster.ledger', '{}']])
  })

  test.each([
    ['text that isn’t JSON', { forecaster: '{' }, "text that isn't JSON"],
    ['a shape it doesn’t know', { 'forecaster.ledger': '[1]' }, 'shape'],
    ['a key it doesn’t keep', { 'forecaster.other': '{}' }, '"forecaster.other"'],
    ['a value that isn’t text', { forecaster: {} }, 'can’t read'],
  ])('holding %s beside the EM’s data is refused, and nothing is taken', (_, data, reason) => {
    const store = memoryStore()

    expect(takerOfMovedData(store)({ ...dataToMove(oldAddress()), ...data })).toEqual({ refused: expect.stringContaining(reason) })
    expect(store.items.size).toBe(0)
  })

  test.each([
    ['nothing', {}, 'nothing'],
    ['no object', 'forecaster', 'can’t read'],
  ])('handing over %s is refused', (_, data, reason) => {
    expect(takerOfMovedData(memoryStore())(data)).toEqual({ refused: expect.stringContaining(reason) })
  })

  test('forgotten at the old address once moved, leaving other sites’ keys', () => {
    const old = oldAddress()
    old.setItem('another-site', 'theirs')

    forgetMovedData(old)
    expect([...old.items.keys()]).toEqual(['another-site'])
  })
})

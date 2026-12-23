import { describe, expect, test } from 'vitest'
import type { Storage } from '../../src/storage/storage.js'
import { writeStraight } from './sqliteStraight.js'
import { browserStorage, FORECAST, TEAM, temporarySqliteFiles } from './storageContractFixtures.js'

// The forecast ledger's logs read one by one, for the export's history (#631): a log whose case or result this version
// can't read is counted, not read, and refuses none of the others, as `forecastLogs` refuses them all.

const sqliteFile = temporarySqliteFiles()
const LATER = { ...FORECAST, milestoneName: 'Launch, later' }

/** Two forecasts logged in `storage`, the first's case then made `unreadable` by `damage`. */
function logged(storage: Storage, damage: () => void) {
  storage.saveTeam(TEAM)
  storage.saveForecastLog(FORECAST)
  storage.saveForecastLog(LATER)
  damage()
}

describe('the team’s logs, read one by one', () => {
  test('in the SQLite file, give the logs it reads, oldest first, and count one whose case it can’t', () => {
    const { file, storage, reopen } = sqliteFile()
    logged(storage, () => writeStraight(file, 'UPDATE forecast_logs SET simulation_case = ? WHERE id = 1', '{"engineVersion":3}'))

    const read = reopen().readableForecastLogs('team')
    expect({ names: read.logs.map(({ milestoneName }) => milestoneName), unreadable: read.unreadable }).toEqual({ names: ['Launch, later'], unreadable: 1 })
  })

  test('in browser storage, give the logs it reads, and count one whose result it can’t', () => {
    const { items, storage, reopen } = browserStorage()
    logged(storage, () => {
      const ledger = JSON.parse(items.get('forecaster.ledger') ?? '{}')
      ledger.team.logs[0].result = { caseHash: 'abc' }
      items.set('forecaster.ledger', JSON.stringify(ledger))
    })

    const read = reopen().readableForecastLogs('team')
    expect({ names: read.logs.map(({ milestoneName }) => milestoneName), unreadable: read.unreadable }).toEqual({ names: ['Launch, later'], unreadable: 1 })
  })

  test('in browser storage it can’t read at all, throw, naming the key', () => {
    const { items, reopen } = browserStorage()
    items.set('forecaster.ledger', 'not json')

    expect(() => reopen().readableForecastLogs('team')).toThrow('"forecaster.ledger"')
  })

  test('of a team with none logged, are none', () => {
    expect(sqliteFile().storage.readableForecastLogs('team')).toEqual({ logs: [], unreadable: 0 })
  })
})

import { describe, expect, test } from 'vitest'
import { TEAM, temporarySqliteFiles } from './storageContractFixtures.js'

// The export's settings (#633): the metrics endpoint a team's export sends to, kept by the SQLite file alone, as only
// the local server build sends. The endpoint's key is a secret, kept in secrets/, never here.

const sqliteFile = temporarySqliteFiles()
const OTHER = { ...TEAM, id: 'other', name: 'Other team' }

describe('the export’s endpoint', () => {
  test('a team has none until one is saved, which reads back after a relaunch', () => {
    const { storage, reopen } = sqliteFile()
    storage.saveTeam(TEAM)

    expect(storage.exportEndpoint(TEAM.id)).toBeUndefined()
    storage.saveExportEndpoint(TEAM.id, 'https://otlp.example.com/otlp')

    expect(reopen().exportEndpoint(TEAM.id)).toBe('https://otlp.example.com/otlp')
  })

  test('saving another replaces it, and saving none forgets it, leaving another team’s', () => {
    const { storage } = sqliteFile()
    storage.saveTeam(TEAM)
    storage.saveTeam(OTHER)
    storage.saveExportEndpoint(OTHER.id, 'https://other.example.com')
    storage.saveExportEndpoint(TEAM.id, 'https://one.example.com')
    storage.saveExportEndpoint(TEAM.id, 'https://two.example.com')

    expect(storage.exportEndpoint(TEAM.id)).toBe('https://two.example.com')
    storage.saveExportEndpoint(TEAM.id, undefined)

    expect(storage.exportEndpoint(TEAM.id)).toBeUndefined()
    expect(storage.exportEndpoint(OTHER.id)).toBe('https://other.example.com')
  })
})

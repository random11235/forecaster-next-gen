import { describe, expect, test } from 'vitest'
import { open, versionOf, writeFile } from './migrationsHarness.js'
import { TEAM, VERSION_24_SCHEMA } from './pastSchemas.js'

// Opening a data file an earlier release left: see migrationsHarness.ts.

describe('step 25: a data file from schema version 24, from before the export sent', () => {
  test('keeps the team’s inputs, and has no export endpoint, which it then keeps', () => {
    const file = writeFile('v24.db', VERSION_24_SCHEMA, 24)

    const opened = open(file)

    expect(opened.milestoneInputs(TEAM)).toMatchObject({ name: 'Launch' })
    expect(opened.exportEndpoint(TEAM)).toBeUndefined()
    opened.saveExportEndpoint(TEAM, 'https://otlp.example.com')
    expect(open(file).exportEndpoint(TEAM)).toBe('https://otlp.example.com')
    expect(versionOf(file)).toBe(25)
  })
})

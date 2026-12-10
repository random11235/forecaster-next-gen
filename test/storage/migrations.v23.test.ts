import { describe, expect, test } from 'vitest'
import { open, versionOf, writeFile } from './migrationsHarness.js'
import { TEAM, VERSION_23_SCHEMA } from './pastSchemas.js'

// Opening a data file an earlier release left: see migrationsHarness.ts.

describe('step 24: a data file from schema version 23, from before read tickets kept their choices', () => {
  test('keeps its reads’ tickets with no choices said, its saved read outdated, and the next read’s choices, which survive reopening', () => {
    const file = writeFile('v23.db', VERSION_23_SCHEMA, 23)
    const query = { teamId: TEAM, query: 'milestone:"Launch"' }

    const opened = open(file)
    expect(opened.savedRead(query)?.outdated).toBe(true)
    expect(opened.previousRead(query)?.outdated).toBe(true)
    expect(opened.savedRead(query)?.tickets).toStrictEqual([{ id: 'I_1', finishedAt: '2026-10-27T10:00:00Z' }, { id: 'I_2' }])
    expect(opened.previousRead(query)?.tickets).toStrictEqual([{ id: 'I_1' }])
    const next = {
      tickets: [{ id: 'I_2', choices: ['milestone:"Launch"'] }],
      incomplete: false,
      readAt: '2026-12-01T09:00:00Z',
      finishedSince: '2026-09-01T09:00:00Z',
    }
    opened.saveRead(query, next)

    expect(open(file).savedRead(query)).toStrictEqual(next)
    expect(versionOf(file)).toBe(24)
  })

  test('keeps an open setup draft’s reads outdated too, so “Use these” saves them outdated', () => {
    const draft = `
INSERT INTO setup_drafts (team_id, milestone_query, milestone_picks) VALUES ('${TEAM}', 'milestone:"Beta"', '[]');
INSERT INTO setup_draft_reads VALUES ('${TEAM}', 'milestone:"Beta"', 0, '2026-10-28T09:05:00Z', '2026-09-02T09:05:00.000Z');
`
    const file = writeFile('v23.db', `${VERSION_23_SCHEMA}${draft}`, 23)

    expect(open(file).setupDraft(TEAM)?.reads).toStrictEqual([
      {
        query: 'milestone:"Beta"',
        read: { tickets: [], incomplete: false, readAt: '2026-10-28T09:05:00Z', finishedSince: '2026-09-02T09:05:00.000Z', outdated: true },
      },
    ])
  })
})

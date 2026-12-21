import { readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { assistantLine, GITHUB_TEAM, NOW, recordingForTest, SESSION } from './recordingForTest.ts'

// The recording folder (spec #489, "What the folder holds"), on a real temp folder: the ledger appended to, never
// rewritten; `sessions/` and `teams.json` written whole, through a temporary name, with their own version, read
// strictly, a newer or unreadable one stopping a read before it writes anything; and each read in a turn of its own.
const at = recordingForTest()

/** Every file under the folder, by its path in it. */
const filesIn = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(dir.length + 1))
    .sort()

describe('files written whole', () => {
  test('a read leaves its session’s cursor and the teams, each with version 1, and no temporary file', async () => {
    await at.open().setTeams([GITHUB_TEAM])
    const path = at.transcript('one', [assistantLine()])

    await at.open().record(at.session(path))

    expect(filesIn(at.folder)).toEqual([`sessions/${SESSION}.json`, 'teams.json', 'usage/2026-12.jsonl'])
    expect(JSON.parse(at.read(`sessions/${SESSION}.json`))).toEqual({ version: 1, transcripts: [{ path, lines: 1 }], lost: 0 })
    expect(JSON.parse(at.read('teams.json'))).toEqual({ version: 1, teams: [GITHUB_TEAM] })
  })

  test.each([
    ['teams.json', { version: 2, teams: [] }, 'newer'],
    [`sessions/${SESSION}.json`, { version: 2 }, 'newer'],
    ['teams.json', { version: 1, teams: [{ id: 'x', tracker: 'gitlab' }] }, 'unreadable'],
    [`sessions/${SESSION}.json`, { version: 1, transcripts: [], lost: -1 }, 'unreadable'],
    [`sessions/${SESSION}.json`, { version: 0, transcripts: [], lost: 0 }, 'unreadable'],
  ])('a %s of %j stops the read, %s, writing nothing', async (file, fields, why) => {
    at.write(file, JSON.stringify(fields))

    const recorded = await at.open().record(at.session(at.transcript('one', [assistantLine()])))

    expect(recorded).toEqual({ status: 'stopped', why, file: join(at.folder, file) })
    expect(filesIn(at.folder)).toEqual([file])
  })

  test('a file that isn’t JSON stops the read as unreadable', async () => {
    at.write('teams.json', '{"version": 1, "tea')

    expect(await at.open().record(at.session(at.transcript('one', [assistantLine()])))).toMatchObject({ status: 'stopped', why: 'unreadable' })
  })
})

describe('the ledger', () => {
  test('a ledger line of a newer version stops the read, writing nothing', async () => {
    const newer = JSON.stringify({ 'forecaster.record.version': 2 })
    at.write('usage/2026-11.jsonl', `${newer}\n`)

    const recorded = await at.open().record(at.session(at.transcript('one', [assistantLine()])))

    expect(recorded).toEqual({ status: 'stopped', why: 'newer', file: join(at.folder, 'usage/2026-11.jsonl') })
    expect(at.read('usage/2026-11.jsonl')).toBe(`${newer}\n`)
  })

  test('a second session is appended after the first’s lines, which stay byte for byte', async () => {
    await at.open().record(at.session(at.transcript('one', [assistantLine()])))
    const first = at.read('usage/2026-12.jsonl')
    const other = (JSON.parse(assistantLine()) as { message: object }).message

    await at.open().record(at.session(at.transcript('two', [assistantLine({ message: { ...other, id: 'msg_2' } })]), 'other-session'))

    expect(at.read('usage/2026-12.jsonl').startsWith(first)).toBe(true)
    expect(await at.open().lines()).toHaveLength(2)
  })

  test('a line a killed write cut off counts nowhere, and the next line starts on a line of its own', async () => {
    at.write('usage/2026-12.jsonl', '{"forecaster.record.version": 1, "forecas')

    await at.open().record(at.session(at.transcript('one', [assistantLine()])))

    expect(await at.open().lines()).toHaveLength(1)
  })
})

describe('turns at the folder', () => {
  test.each([
    ['taken more than 10 s ago, left by a killed hook', JSON.stringify({ takenAt: '2026-12-20T08:59:49.000Z' })],
    ['naming no time it was taken', '{"takenAt'],
  ])('a lock %s no longer holds', async (_, lock) => {
    at.write('lock', lock)

    expect(await at.open().record(at.session(at.transcript('one', [assistantLine()])))).toMatchObject({ status: 'recorded', written: 1 })
    expect(filesIn(at.folder)).not.toContain('lock')
  })

  test('a lock another reader holds is waited for, and the read runs once it is given back', async () => {
    at.write('lock', JSON.stringify({ takenAt: NOW }))
    setTimeout(() => rmSync(join(at.folder, 'lock')), 200)

    expect(await at.open().record(at.session(at.transcript('one', [assistantLine()])))).toMatchObject({ status: 'recorded', written: 1 })
  })

  test('two reads of one session at once write each response once', async () => {
    const path = at.transcript('one', [assistantLine()])

    const both = await Promise.all([at.open().record(at.session(path)), at.open().record(at.session(path))])

    expect(both.map((recorded) => (recorded.status === 'recorded' ? recorded.written : -1)).sort()).toEqual([0, 1])
    expect(await at.open().lines()).toHaveLength(1)
  })

  test('five sessions’ reads at once, each with a copy of the same 3 responses, write each response once', async () => {
    const other = (JSON.parse(assistantLine()) as { message: object }).message
    const lines = ['msg_1', 'msg_2', 'msg_3'].map((id) => assistantLine({ message: { ...other, id } }))
    const sessions = Array.from({ length: 5 }, (_, i) => at.session(at.transcript(`copy-${i}`, lines), `session-${i}`))

    const all = await Promise.all(sessions.map((session) => at.open().record(session)))

    expect(all.map((recorded) => (recorded.status === 'recorded' ? recorded.written : -1)).sort()).toEqual([0, 0, 0, 0, 3])
    expect(await at.open().lines()).toHaveLength(3)
  })

  test('a session id that can’t name a file is refused', async () => {
    await expect(at.open().record(at.session(at.transcript('one', [assistantLine()]), '../escape'))).rejects.toThrow('session id')
  })
})

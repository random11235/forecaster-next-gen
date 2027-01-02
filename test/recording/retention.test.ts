import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import type { UsageRecord } from '../../src/recording/recording.js'
import { assistantLine, GITHUB_TEAM, recordingForTest, SESSION } from './recordingForTest.ts'

// Retention (spec #489, "Retention"; #607): the ledger keeps whole months, 12 by default, a setting the app and the
// hook both read. Pruning deletes each month past it with its export log, but never one holding a line on a connected
// team's ticket not yet exported, and never touches the queue. No writer records a response from a month past it. A
// session's file goes once none of its transcripts' paths exists.
const at = recordingForTest()

const PAT = 'github_pat_11AAAAAAA0abcdefghijklmnopqrstuvwxyz'

/** A ledger line of `month`, on no ticket unless one is given. */
function ledgerLine(month: string, id: string, ticket?: string): string {
  const record: UsageRecord = {
    'forecaster.record.version': 1,
    'forecaster.record.id': `claudeCode:${id.padStart(64, '0')}`,
    'forecaster.record.kind': 'response',
    'forecaster.recorder': 'hook',
    time: `${month}-15T09:00:00.000Z`,
    'forecaster.recorded_at': `${month}-15T09:00:00.000Z`,
    'forecaster.harness.name': 'claudeCode',
    'forecaster.harness.version': '2.1.331',
    'gen_ai.provider.name': 'anthropic',
    'gen_ai.response.model': 'claude-opus-5-5',
    'gen_ai.request.reasoning.level': 'high',
    'gen_ai.conversation.id': SESSION,
    'gen_ai.usage.input_tokens': 1102,
    'gen_ai.usage.cache_read.input_tokens': 1000,
    'gen_ai.usage.cache_write.input_tokens': 100,
    'gen_ai.usage.output_tokens': 50,
    ...(ticket && { 'forecaster.ticket': { tracker: 'github', project: 'acme/shop', ref: ticket } }),
  }
  return `${JSON.stringify(record)}\n`
}

/** Each month from `from` to `to`, as `2025-11`. */
function months(from: string, to: string): string[] {
  const all: string[] = []
  for (let at_ = new Date(`${from}-01T00:00:00Z`); at_.toISOString().slice(0, 7) <= to; at_.setUTCMonth(at_.getUTCMonth() + 1))
    all.push(at_.toISOString().slice(0, 7))
  return all
}

/** A month file, and an export log beside it, for each month from 2025-06 to 2026-12, each line on no ticket. */
function aYearAndAHalf() {
  for (const month of months('2025-06', '2026-12')) {
    at.write(`usage/${month}.jsonl`, ledgerLine(month, month.replace('-', '')))
    at.write(`usage/${month}.exports.jsonl`, '')
  }
}

const keepMonths = (months: number) => at.write('retention.json', JSON.stringify({ version: 1, months }))
const usage = () => readdirSync(join(at.folder, 'usage')).sort()
const monthFiles = (list: readonly string[]) => list.map((month) => `${month}.jsonl`)

describe('pruning, with a clock at 2026-12-20', () => {
  test('by default, 12 months: 2025-11 and older go with their export logs, and 2025-12 to 2026-12 stay', async () => {
    aYearAndAHalf()

    const pruned = await at.open().prune()

    expect(pruned).toMatchObject({ status: 'pruned', deleted: months('2025-06', '2025-11'), kept: [] })
    expect(usage()).toEqual(months('2025-12', '2026-12').flatMap((month) => [`${month}.exports.jsonl`, `${month}.jsonl`]))
    expect(await at.open().keptMonths()).toBe(12)
  })

  test('set at 3, 2026-09 to 2026-12 stay; set back to 12, the deleted months stay gone', async () => {
    aYearAndAHalf()
    keepMonths(3)

    await at.open().prune()
    expect(usage().filter((name) => !name.includes('exports'))).toEqual(monthFiles(months('2026-09', '2026-12')))

    keepMonths(12)
    await at.open().prune()
    expect(usage().filter((name) => !name.includes('exports'))).toEqual(monthFiles(months('2026-09', '2026-12')))
    expect(await at.open().keptMonths()).toBe(12)
  })

  test('set at 1, last month and this one stay', async () => {
    aYearAndAHalf()
    keepMonths(1)

    await at.open().prune()

    expect(usage().filter((name) => !name.includes('exports'))).toEqual(monthFiles(['2026-11', '2026-12']))
    expect(await at.open().keptMonths()).toBe(1)
  })

  test('an old month with only its ledger file, or only its export log, goes, and so do those after it', async () => {
    at.write('usage/2025-08.jsonl', ledgerLine('2025-08', '1'))
    at.write('usage/2025-09.exports.jsonl', '')
    at.write('usage/2025-10.jsonl', ledgerLine('2025-10', '2'))

    expect(await at.open().prune()).toMatchObject({ deleted: ['2025-08', '2025-09', '2025-10'] })
    expect(usage()).toEqual([])
  })

  // chmod takes no write permission away on Windows, so the month is deleted
  test.skipIf(process.platform === 'win32')('a month that can’t be deleted is an error, never said to be deleted', async () => {
    at.write('usage/2025-08.jsonl', ledgerLine('2025-08', '1'))
    const folder = join(at.folder, 'usage')
    chmodSync(folder, 0o555)
    try {
      await expect(at.open().prune()).rejects.toThrow('EACCES')
    } finally {
      chmodSync(folder, 0o755)
    }
    expect(usage()).toEqual(['2025-08.jsonl'])
  })

  test('a month past the cutoff holding a line on a connected team’s ticket, never exported, is kept', async () => {
    await at.open().setTeams([GITHUB_TEAM])
    at.write('usage/2025-10.jsonl', ledgerLine('2025-10', '1') + ledgerLine('2025-10', '2', '214'))
    at.write('usage/2025-09.jsonl', ledgerLine('2025-09', '3', '214'))
    at.write('usage/2025-09.exports.jsonl', `${JSON.stringify({ version: 1, runId: 'r', ids: [`claudeCode:${'3'.padStart(64, '0')}`] })}\n`)

    expect(await at.open().prune()).toMatchObject({ deleted: ['2025-09'], kept: ['2025-10'] })
    expect(usage()).toEqual(['2025-10.jsonl'])
  })

  test('a line on a ticket of a team not connected now, never exported, holds its month back too', async () => {
    at.write('usage/2025-10.jsonl', ledgerLine('2025-10', '2', '214'))

    expect(await at.open().prune()).toMatchObject({ deleted: [], kept: ['2025-10'] })
  })
})

describe('a month whose ticket line waits to post', () => {
  /** A session on #214 ended in 2025-10, its comment refused by the ticket and so still queued; the clock then at 2026-12-20. */
  async function refusedIn2025() {
    at.remote('https://github.com/acme/shop.git')
    await at.open().setTeams([GITHUB_TEAM])
    await at.open().saveToken({ team: GITHUB_TEAM.id, token: PAT })
    at.setNow('2025-10-20T09:00:00.000Z')
    at.answer(async () => new Response('{"message":"Not Found"}', { status: 404 }))
    await at.open().record(at.session(at.transcript('old', [assistantLine({ timestamp: '2025-10-15T09:00:00.000Z' })])))
    at.setNow('2026-12-20T09:00:00.000Z')
    const [queued] = readdirSync(join(at.folder, 'queue'))
    return (JSON.parse(at.read(`queue/${queued}`)) as { runId: string }).runId
  }

  const queue = () => readdirSync(join(at.folder, 'queue')).map((name) => at.read(`queue/${name}`))

  test('is kept while its comment waits, the queue left as it was; posted, it goes at the next pruning', async () => {
    const runId = await refusedIn2025()
    const before = queue()

    expect(await at.open().prune()).toMatchObject({ deleted: [], kept: ['2025-10'] })
    expect(queue()).toEqual(before)

    at.answer(async () => new Response('{"id":1}', { status: 201 }))
    await at.open().postAgain(runId)
    expect(await at.open().prune()).toMatchObject({ deleted: ['2025-10'] })
    expect(usage()).toEqual([])
  })

  test('removed from the page, it goes at the next pruning', async () => {
    const runId = await refusedIn2025()
    await at.open().remove(runId)

    expect(await at.open().prune()).toMatchObject({ deleted: ['2025-10'] })
  })

  test('pruning never touches a comment still queued, even from a month it deletes', async () => {
    await refusedIn2025()
    const before = queue()
    keepMonths(1)

    await at.open().prune()

    expect(queue()).toEqual(before)
  })
})

describe('writers', () => {
  test('a transcript’s response dated in a month past the cutoff records no line, and isn’t read again', async () => {
    const path = at.transcript('kept-long', [
      assistantLine({ timestamp: '2025-11-30T23:00:00.000Z', requestId: 'req_old' }, {}),
      assistantLine({ timestamp: '2025-12-01T00:00:00.000Z', requestId: 'req_new' }, {}).replace('"msg_1"', '"msg_2"'),
    ])

    expect(await at.open().record(at.session(path))).toMatchObject({ status: 'recorded', written: 1 })
    expect(usage()).toEqual(['2025-12.jsonl'])
    expect(await at.open().record(at.session(path))).toMatchObject({ written: 0 })
  })
})

describe('sessions’ files', () => {
  const sessionFile = () => join(at.folder, 'sessions', `${SESSION}.json`)

  test('a session’s file stays while any of its transcripts exists, and goes once none does', async () => {
    const path = at.transcript(SESSION, [assistantLine()])
    const subagent = at.subagent(path, 'a1', [assistantLine({ requestId: 'req_2' }).replace('"msg_1"', '"msg_2"')], {})
    await at.open().record(at.session(path))

    rmSync(path)
    expect(await at.open().prune()).toMatchObject({ sessions: 0 })
    expect(existsSync(sessionFile())).toBe(true)

    rmSync(subagent)
    expect(await at.open().prune()).toMatchObject({ sessions: 1 })
    expect(existsSync(sessionFile())).toBe(false)
  })

  test('a session’s file that can’t be read is left as it is', async () => {
    at.write(`sessions/${SESSION}.json`, '{"version":1}')

    expect(await at.open().prune()).toMatchObject({ sessions: 0 })
    expect(existsSync(sessionFile())).toBe(true)
  })

  test('judged by its transcripts’ own paths, not by where the sweep looks', async () => {
    const elsewhere = join(at.repo, 'elsewhere')
    mkdirSync(elsewhere)
    const path = join(elsewhere, `${SESSION}.jsonl`)
    writeFileSync(path, `${assistantLine()}\n`)
    await at.open().record(at.session(path))

    await at.open().sweep({ projects: join(at.repo, 'nowhere') })
    await at.open().prune()

    expect(existsSync(sessionFile())).toBe(true)
    // as JSON text holds the path: on Windows, each `\\` doubled
    expect(readFileSync(sessionFile(), 'utf8')).toContain(JSON.stringify(path))
  })
})

describe('what stops pruning', () => {
  test.each([
    ['the setting unreadable', 'retention.json', '{"version":1,"months":"twelve"}', 'unreadable'],
    ['the setting newer', 'retention.json', '{"version":2,"months":12}', 'newer'],
    ['teams.json unreadable', 'teams.json', '{"version":1}', 'unreadable'],
    ['an export log’s line newer', 'usage/2026-12.exports.jsonl', '{"version":2}\n', 'newer'],
    ['a queued comment unreadable', 'queue/00000000-0000-4000-8000-00000000000f.json', '{"version":1}', 'unreadable'],
  ])('%s: it deletes nothing', async (_, file, text, why) => {
    aYearAndAHalf()
    at.write(file, text)

    expect(await at.open().prune()).toEqual({ status: 'stopped', why, file: join(at.folder, file) })
    expect(usage()).toContain('2025-06.jsonl')
  })

  test('an unreadable setting stops recording too, and the page’s figure falls back to the default', async () => {
    at.write('retention.json', '{"version":1,"months":0}')

    expect(await at.open().record(at.session(at.transcript(SESSION, [assistantLine()])))).toMatchObject({ status: 'stopped', why: 'unreadable' })
    expect(await at.open().keptMonths()).toBe(12)
  })
})

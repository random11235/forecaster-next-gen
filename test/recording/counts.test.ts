import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { assistantLine, GITHUB_TEAM, JIRA_TEAM, recordingForTest, SESSION, userLine } from './recordingForTest.ts'

// recording/'s counts (spec #489, story 36; #608): what wasn't recorded, the turns held by the Claude Code version that
// wrote them and the lines lost, read from the session files and the transcripts still on disk; and, apart from those,
// the ledger's lines naming no ticket, those from a checkout whose origin no team connects among them.
const at = recordingForTest()

const OTHER = '00000000-0000-4000-8000-000000000002'
const THIRD = '00000000-0000-4000-8000-000000000003'

/** An assistant entry of its own response, `n`: its message id and request id are `n`'s. */
const response = (n: number, fields: Record<string, unknown> = {}): string => {
  const entry = JSON.parse(assistantLine({ requestId: `req_${n}`, ...fields })) as { message: Record<string, unknown> }
  entry.message.id = `msg_${n}`
  return JSON.stringify(entry)
}

describe('what wasn’t recorded', () => {
  test('a folder that recorded nothing counts nothing', async () => {
    expect(await at.open().counts()).toEqual({ status: 'counted', held: [], lost: 0, noTicket: { lines: 0, unconnected: 0 } })
  })

  test('held turns are counted by the Claude Code version that wrote them, a held line naming none apart', async () => {
    const held = at.transcript('held', [response(1), response(2, { requestId: undefined, version: '2.2.0' }), response(3, { version: '2.2.0' })])
    const unnamed = at.transcript('unnamed', [response(9, { version: undefined })])
    await at.open().record(at.session(held))
    await at.open().record(at.session(unnamed, OTHER))

    const counts = await at.open().counts()

    expect(counts).toMatchObject({ status: 'counted', held: [{ version: '2.2.0', turns: 2 }, { turns: 1 }] })
  })

  test('a held turn read once its fields are there is no longer counted', async () => {
    const path = at.transcript('held', [assistantLine({ requestId: undefined })])
    await at.open().record(at.session(path))
    at.transcript('held', [assistantLine()])
    await at.open().record(at.session(path))

    expect(await at.open().counts()).toMatchObject({ held: [] })
  })

  test('a subagent whose meta file can’t say its worktree holds its turns, counted by their version', async () => {
    const path = at.transcript(SESSION, [assistantLine()])
    at.subagent(path, 'a1', [response(5, { version: '2.1.400' })], undefined)
    await at.open().record(at.session(path))

    expect(await at.open().counts()).toMatchObject({ held: [{ version: '2.1.400', turns: 1 }] })
  })

  test('lines lost are summed over every session read', async () => {
    const one = at.transcript('one', ['{"type":"assistant", oops', userLine(), response(1)])
    const two = at.transcript('two', ['not json', 'nor this', response(2)])
    await at.open().record(at.session(one))
    await at.open().record(at.session(two, OTHER))

    expect(await at.open().counts()).toMatchObject({ lost: 3 })
  })
})

describe('lines with no ticket', () => {
  test('lines naming no ticket are counted apart, those from a repo no team connects among them', async () => {
    await at.open().setTeams([GITHUB_TEAM])
    at.remote('git@github.com:acme/shop.git')
    const other = join(at.folder, '..', 'other')
    mkdirSync(other)
    execFileSync('git', ['init', '-q'], { cwd: other })
    execFileSync('git', ['config', 'remote.origin.url', 'git@github.com:acme/other.git'], { cwd: other })
    const unconnected = at.transcript('unconnected', [response(1, { cwd: other }), response(2, { cwd: other, gitBranch: 'main' })])
    const onMain = at.transcript('main', [response(3, { cwd: at.repo, gitBranch: 'main', sessionId: OTHER })])
    const onTicket = at.transcript('ticket', [response(4, { cwd: at.repo, sessionId: THIRD })])
    await at.open().record({ transcript: { sessionId: SESSION, path: unconnected, cwd: other } })
    await at.open().record(at.session(onMain, OTHER))
    await at.open().record(at.session(onTicket, THIRD))

    expect(await at.open().counts()).toMatchObject({ noTicket: { lines: 3, unconnected: 2 } })
  })

  test('a line from the repo a second team connects isn’t from a repo no team connects', async () => {
    at.remote('https://github.com/acme/shop.git')
    await at.open().setTeams([JIRA_TEAM, GITHUB_TEAM])
    await at.open().record(at.session(at.transcript('main', [response(1, { cwd: at.repo, gitBranch: 'main' })])))

    expect(await at.open().counts()).toMatchObject({ noTicket: { lines: 1, unconnected: 0 } })
  })

  test('with no team connected, every line naming no ticket is from a repo no team connects', async () => {
    const path = at.transcript('alone', [response(1, { cwd: at.repo }), response(2, { cwd: at.repo })])
    await at.open().record(at.session(path))

    expect(await at.open().counts()).toMatchObject({ noTicket: { lines: 2, unconnected: 2 } })
  })

  test('a line whose session’s transcripts are gone is counted with no ticket, its repo untold', async () => {
    const path = at.transcript('gone', [response(1, { cwd: at.repo })])
    await at.open().record(at.session(path))
    rmSync(path)

    expect(await at.open().counts()).toMatchObject({ noTicket: { lines: 1, unconnected: 0 } })
  })

  // chmod takes no read permission away on Windows, so the transcript still opens
  test.skipIf(process.platform === 'win32')('a transcript that can’t be opened hides no count, its lines’ repo untold until it can be', async () => {
    const path = at.transcript('closed', [response(1, { cwd: at.repo })])
    await at.open().record(at.session(path))
    const recording = at.open()
    chmodSync(path, 0o000)
    try {
      expect(await recording.counts()).toMatchObject({ status: 'counted', noTicket: { lines: 1, unconnected: 0 } })
    } finally {
      chmodSync(path, 0o644)
    }

    expect(await recording.counts()).toMatchObject({ noTicket: { lines: 1, unconnected: 1 } })
  })
})

test('held turns of as many versions are said by version, in order', async () => {
  await at.open().record(at.session(at.transcript('one', [response(1, { requestId: undefined, version: '2.3.0' })])))
  await at.open().record(at.session(at.transcript('two', [response(2, { requestId: undefined, version: '2.2.0' })]), OTHER))

  expect(await at.open().counts()).toMatchObject({
    held: [
      { version: '2.2.0', turns: 1 },
      { version: '2.3.0', turns: 1 },
    ],
  })
})

test('a line whose checkout is gone is counted with no ticket, its repo untold', async () => {
  const gone = join(at.folder, '..', 'gone')
  mkdirSync(gone)
  const path = at.transcript('gone', [response(1, { cwd: gone })])
  await at.open().record({ transcript: { sessionId: SESSION, path, cwd: gone } })
  rmSync(gone, { recursive: true })

  expect(await at.open().counts()).toMatchObject({ noTicket: { lines: 1, unconnected: 0 } })
})

test('a line from a removed worktree of Claude Code’s own is told by the repo it was in', async () => {
  const path = at.transcript('gone', [response(1, { cwd: join(at.repo, '.claude/worktrees/a') })])
  await at.open().record(at.session(path))

  expect(await at.open().counts()).toMatchObject({ noTicket: { lines: 1, unconnected: 1 } })
})

test('a held turn naming no version comes after those naming one, held as often', async () => {
  await at.open().record(at.session(at.transcript('one', [response(1, { version: undefined })])))
  await at.open().record(at.session(at.transcript('two', [response(2, { requestId: undefined, version: '2.2.0' })]), OTHER))

  expect(await at.open().counts()).toMatchObject({ held: [{ version: '2.2.0', turns: 1 }, { turns: 1 }] })
})

test('turns this app reads, waiting behind a held one, count under the held turn’s version, each response once', async () => {
  const path = at.transcript('behind', [
    response(1, { requestId: undefined, version: '2.3.0' }),
    response(2, { version: '2.2.0' }),
    response(2, { version: '2.2.0', timestamp: '2026-12-20T05:39:40.000Z' }),
  ])
  await at.open().record(at.session(path))

  expect(await at.open().counts()).toMatchObject({ held: [{ version: '2.3.0', turns: 2 }] })
})

test('a page shown again reads a session’s transcripts again once they change', async () => {
  const path = at.transcript('held', [response(1, { requestId: undefined, version: '2.3.0' })])
  await at.open().record(at.session(path))
  const recording = at.open()
  expect(await recording.counts()).toMatchObject({ held: [{ version: '2.3.0', turns: 1 }] })

  at.append(path, [response(2, { version: '2.3.0' })])

  expect(await recording.counts()).toMatchObject({ held: [{ version: '2.3.0', turns: 2 }] })
})

test('a session file that can’t be read, or names no transcript of the session’s own, counts nothing of its own', async () => {
  const path = at.transcript('own', [response(1, { cwd: at.repo })])
  await at.open().record(at.session(path))
  at.write(
    `sessions/${SESSION}.json`,
    JSON.stringify({ version: 1, transcripts: [{ path: `${path.slice(0, -6)}/subagents/agent-a.jsonl`, lines: 0 }], lost: 0 }),
  )
  at.write(`sessions/${OTHER}.json`, 'not json')

  expect(await at.open().counts()).toEqual({ status: 'counted', held: [], lost: 0, noTicket: { lines: 1, unconnected: 0 } })
})

test('an unreadable teams.json stops the count', async () => {
  at.write('teams.json', 'not json')

  expect(await at.open().counts()).toEqual({ status: 'stopped', why: 'unreadable', file: expect.stringContaining('teams.json') })
})

test('a file newer than this app reads stops the count', async () => {
  at.write('teams.json', '{"version":99}')

  expect(await at.open().counts()).toEqual({ status: 'stopped', why: 'newer', file: expect.stringContaining('teams.json') })
})

// chmod takes no read permission away on Windows, so every transcript and folder is read
test.skipIf(process.platform === 'win32')(
  'a session whose own or a subagent’s transcript can’t be read counts as unread once, as does a folder that can’t be listed',
  async () => {
    const [own, beneath, readable] = [SESSION, OTHER, THIRD].map((id) => at.transcript(id, [response(1)]))
    if (!own || !beneath || !readable) throw new Error('no transcripts')
    const subagents = ['a1', 'a2'].map((id) => at.subagent(beneath, id, [response(2)], {}))
    const projects = dirname(dirname(own))
    const closed = join(projects, 'closed')
    mkdirSync(closed)
    expect(await at.open().counts({ projects })).not.toHaveProperty('unread')

    const locked = [own, ...subagents, closed]
    for (const path of locked) chmodSync(path, 0o000)
    try {
      expect(await at.open().counts({ projects })).toMatchObject({ status: 'counted', unread: 3 })
    } finally {
      for (const path of locked) chmodSync(path, 0o755)
    }
  },
)

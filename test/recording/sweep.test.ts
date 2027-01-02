import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { assistantLine, GITHUB_TEAM, recordingForTest, userLine } from './recordingForTest.ts'

// recording/'s past sessions (spec #489, "Past sessions"; #604): every session in Claude Code's `projects/` folder with
// turns past its cursor, counted before recording is turned on (tickets and sessions, sessions with no ticket among
// them, back to the oldest), and swept into the ledger under the same rules as the hook, oldest session first.
const at = recordingForTest()

const S1 = '00000000-0000-4000-8000-000000000011'
const S2 = '00000000-0000-4000-8000-000000000012'
const S3 = '00000000-0000-4000-8000-000000000013'

/** Claude Code's `projects/` folder: one folder per project, a transcript per session in it. */
const projects = () => join(at.folder, '..', 'claude', 'projects')

/** Session `id`'s transcript in project folder `project`, its lines on `branch`, its first at `time`, run in the test's repo. */
function session(project: string, id: string, branch: string, time: string, ids: readonly string[]): string {
  const folder = join(projects(), project)
  mkdirSync(folder, { recursive: true })
  const path = join(folder, `${id}.jsonl`)
  const lines = ids.flatMap((msg, i) => [
    userLine(),
    assistantLine({
      sessionId: id,
      cwd: at.repo,
      gitBranch: branch,
      timestamp: new Date(Date.parse(time) + i * 1000).toISOString(),
      requestId: `req_${msg}`,
      message: {
        id: msg,
        type: 'message',
        role: 'assistant',
        model: 'claude-opus-5-5',
        usage: { input_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 10 },
      },
    }),
  ])
  writeFileSync(path, lines.map((line) => `${line}\n`).join(''))
  return path
}

/** Three sessions in two projects: two on tickets 214 and 215 of the team's repo, one on `main`. */
async function threeSessions() {
  at.remote('git@github.com:acme/shop.git')
  await at.open().setTeams([GITHUB_TEAM])
  session('-home-dev-shop', S1, '214-checkout', '2026-12-10T09:00:00.000Z', ['msg_a', 'msg_b'])
  session('-home-dev-shop', S2, 'main', '2026-12-02T09:00:00.000Z', ['msg_c'])
  session('-home-dev-other', S3, 'feature/215-cart', '2026-12-05T09:00:00.000Z', ['msg_d'])
}

describe('the count of past sessions', () => {
  test('sessions, the tickets they name, those with no ticket and the oldest response, writing nothing', async () => {
    await threeSessions()

    expect(await at.open().pastSessions({ projects: projects() })).toEqual({
      status: 'counted',
      sessions: 3,
      tickets: 2,
      noTicket: 1,
      oldest: '2026-12-02T09:00:00.000Z',
    })
    expect(existsSync(join(at.folder, 'usage'))).toBe(false)
    expect(existsSync(join(at.folder, 'sessions'))).toBe(false)
  })

  test('a session the hook already recorded counts no more', async () => {
    await threeSessions()
    const s1 = join(projects(), '-home-dev-shop', `${S1}.jsonl`)
    await at.open().record({ transcript: { sessionId: S1, path: s1, cwd: at.repo } })

    expect(await at.open().pastSessions({ projects: projects() })).toEqual({
      status: 'counted',
      sessions: 2,
      tickets: 1,
      noTicket: 1,
      oldest: '2026-12-02T09:00:00.000Z',
    })
  })

  test('none where Claude Code has no projects folder', async () => {
    expect(await at.open().pastSessions({ projects: projects() })).toEqual({ status: 'counted', sessions: 0, tickets: 0, noTicket: 0 })
  })

  test('a session whose subagent wrote lines since the hook recorded it counts again; a file beside the projects counts nothing', async () => {
    await threeSessions()
    const s1 = join(projects(), '-home-dev-shop', `${S1}.jsonl`)
    await at.open().record({ transcript: { sessionId: S1, path: s1, cwd: at.repo } })
    at.subagent(
      s1,
      'a1',
      [
        assistantLine({
          sessionId: S1,
          cwd: at.repo,
          gitBranch: '214-checkout',
          requestId: 'req_sub',
          message: {
            id: 'msg_sub',
            type: 'message',
            role: 'assistant',
            model: 'claude-opus-5-5',
            usage: { input_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 1 },
          },
        }),
      ],
      {},
    )
    writeFileSync(join(projects(), 'stray.jsonl'), '')

    expect(await at.open().pastSessions({ projects: projects() })).toMatchObject({ status: 'counted', sessions: 3, tickets: 2 })
  })

  test('a session the hook recorded, subagents and all, counts again only once its transcript grows', async () => {
    await threeSessions()
    const s1 = join(projects(), '-home-dev-shop', `${S1}.jsonl`)
    at.subagent(s1, 'a1', [userLine()], {})
    await at.open().record({ transcript: { sessionId: S1, path: s1, cwd: at.repo } })

    expect(await at.open().pastSessions({ projects: projects() })).toMatchObject({ sessions: 2 })

    at.append(s1, [
      assistantLine({
        sessionId: S1,
        cwd: at.repo,
        requestId: 'req_more',
        message: {
          id: 'msg_more',
          type: 'message',
          role: 'assistant',
          model: 'claude-opus-5-5',
          usage: { input_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 1 },
        },
      }),
    ])

    expect(await at.open().pastSessions({ projects: projects() })).toMatchObject({ sessions: 3 })
  })

  test('a transcript’s checkout is the first its lines name, past lines that aren’t JSON or an object; an empty one counts nothing', async () => {
    at.remote('git@github.com:acme/shop.git')
    await at.open().setTeams([GITHUB_TEAM])
    mkdirSync(join(projects(), '-home-dev-shop'), { recursive: true })
    const line = assistantLine({ sessionId: S1, cwd: undefined, gitBranch: '214-checkout' })
    const lines = ['not json', 'null', line, JSON.stringify({ type: 'user', cwd: at.repo })]
    writeFileSync(join(projects(), '-home-dev-shop', `${S1}.jsonl`), lines.map((one) => `${one}\n`).join(''))
    writeFileSync(join(projects(), '-home-dev-shop', `${S2}.jsonl`), '')

    expect(await at.open().pastSessions({ projects: projects() })).toEqual({
      status: 'counted',
      sessions: 1,
      tickets: 1,
      noTicket: 0,
      oldest: '2026-12-20T05:39:31.373Z',
    })
  })

  test('a session whose transcript names no checkout names no GitHub ticket', async () => {
    at.remote('git@github.com:acme/shop.git')
    await at.open().setTeams([GITHUB_TEAM])
    const transcript = at.fixtureFolder('worktree-subagent', '00000000-0000-4000-8000-000000000004')

    expect(await at.open().pastSessions({ projects: join(transcript, '..', '..') })).toMatchObject({ status: 'counted', tickets: 0, noTicket: 1 })
  })

  test('a subagent’s transcript is its session’s, not a session of its own', async () => {
    const transcript = at.fixtureFolder('worktree-subagent', '00000000-0000-4000-8000-000000000004')

    expect(await at.open().pastSessions({ projects: join(transcript, '..', '..') })).toMatchObject({ status: 'counted', sessions: 1 })
  })
})

describe('the sweep', () => {
  test('records every session past its cursor, oldest session first, as the sweep', async () => {
    await threeSessions()

    expect(await at.open().sweep({ projects: projects() })).toEqual({ status: 'swept', sessions: 3, written: 4 })
    const lines = await at.open().lines()
    expect(lines.map((line) => line['gen_ai.conversation.id'])).toEqual([S2, S3, S1, S1])
    expect(lines.map((line) => line['forecaster.ticket']?.ref)).toEqual([undefined, '215', '214', '214'])
    expect(new Set(lines.map((line) => line['forecaster.recorder']))).toEqual(new Set(['sweep']))
  })

  test('records nothing twice beside the hook, whichever runs first', async () => {
    await threeSessions()
    const s1 = join(projects(), '-home-dev-shop', `${S1}.jsonl`)
    await at.open().record({ transcript: { sessionId: S1, path: s1, cwd: at.repo } })

    expect(await at.open().sweep({ projects: projects() })).toEqual({ status: 'swept', sessions: 2, written: 2 })
    expect(await at.open().sweep({ projects: projects() })).toEqual({ status: 'swept', sessions: 0, written: 0 })
    expect(await at.open().record({ transcript: { sessionId: S2, path: join(projects(), '-home-dev-shop', `${S2}.jsonl`), cwd: at.repo } })).toMatchObject({
      written: 0,
    })
    expect(await at.open().lines()).toHaveLength(4)
  })

  // chmod takes no read permission away on Windows, so the folders are read
  test.skipIf(process.platform === 'win32')('a transcript, subagents’ folder and project folder it can’t read are counted, and the rest recorded', async () => {
    await threeSessions()
    // a folder where a file should be fails its read as a file it may not read does
    mkdirSync(join(projects(), '-home-dev-other', '00000000-0000-4000-8000-000000000014.jsonl'))
    const subagents = join(projects(), '-home-dev-other', S3, 'subagents')
    mkdirSync(subagents, { recursive: true })
    const locked = [subagents, join(projects(), '-home-dev-shop')]
    for (const path of locked) chmodSync(path, 0o000)

    try {
      expect(await at.open().sweep({ projects: projects() })).toEqual({ status: 'swept', sessions: 1, written: 1, unread: 3 })
    } finally {
      for (const path of locked) chmodSync(path, 0o755)
    }
    // read once it can be: nothing was passed over
    expect(await at.open().sweep({ projects: projects() })).toEqual({ status: 'swept', sessions: 2, written: 3, unread: 1 })
  })

  test('a newer file in the folder stops it, writing nothing', async () => {
    await threeSessions()
    at.write('teams.json', JSON.stringify({ version: 2, teams: [] }))

    expect(await at.open().sweep({ projects: projects() })).toEqual({ status: 'stopped', why: 'newer', file: join(at.folder, 'teams.json') })
    expect(await at.open().pastSessions({ projects: projects() })).toEqual({ status: 'stopped', why: 'newer', file: join(at.folder, 'teams.json') })
    expect(existsSync(join(at.folder, 'usage'))).toBe(false)
  })
})

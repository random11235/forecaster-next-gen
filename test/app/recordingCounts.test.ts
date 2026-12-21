import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { openAppCosting } from '../../src/app/costing.js'
import { route } from '../../src/app/routes.js'
import { launchRecording } from '../../src/app/recordingSwitch.js'
import { openRecording } from '../../src/recording/recording.js'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { openSqliteStorage } from '../../src/storage/sqliteStorage.js'
import { forecastingForTest } from '../forecast/forecastingForTest.js'
import { assistantLine } from '../recording/recordingForTest.js'
import { byRole, render, text } from './dom.js'

// What Record on this computer counts once on (spec #489, story 36; #608), through the routes: what wasn't recorded,
// the turns held by Claude Code version, the lines lost and the tickets worked with mixed setups, as the costing counts
// them; and apart from those, the lines recorded with no ticket. How recording/ counts them is test/recording/'s
// (counts.test.ts), and the mixed setups cost/'s (test/cost/countedOnce.test.ts): here, only that the page shows them.

const PAGE = '/agent-setups/recording-usage'
const NOW = '2026-12-20T09:00:00.000Z'

let dir = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'forecaster-counts-'))
  mkdirSync(join(dir, 'claude'))
  mkdirSync(join(dir, 'app'))
  mkdirSync(join(dir, 'repo'))
  execFileSync('git', ['init', '-q'], { cwd: join(dir, 'repo') })
  writeFileSync(join(dir, 'app', 'sessionEndHook.js'), '// the hook')
  writeFileSync(join(dir, 'app', 'keyring.linux-x64-gnu.node'), 'the addon')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

/** Recording turned on, its ledger written by `sessions`, each a transcript's lines; and the page's step, with `mixed` tickets as the costing counts them. */
async function recordStep(sessions: string[][], mixed = 0) {
  const recording = await launchRecording({
    dataFolder: join(dir, 'data'),
    env: { CLAUDE_CONFIG_DIR: join(dir, 'claude') },
    home: join(dir, 'home'),
    platform: 'linux',
    node: process.execPath,
    sources: { script: join(dir, 'app', 'sessionEndHook.js'), addon: join(dir, 'app', 'keyring.linux-x64-gnu.node') },
    teams: () => [{ id: 'team-1', tracker: 'github', repo: 'acme/shop' }],
    keychain: memoryKeychain(),
    connectionToken: async () => undefined,
    clock: { now: () => NOW },
  })
  const costing = openAppCosting(openSqliteStorage(':memory:'), () => Promise.reject(new Error('Nothing is fetched.')), { now: () => NOW, timeZone: 'UTC' })
  if (!costing) throw new Error('no costing')
  const team = await forecastingForTest({
    costingPort: { ...costing, recordingUsageView: async (context) => ({ ...(await costing.recordingUsageView(context)), mixed }) },
  })
  await route({ method: 'POST', path: `${PAGE}/turn-on`, form: new URLSearchParams() }, team, undefined, recording)
  const ledger = openRecording({ folder: join(dir, 'data', 'recording', 'ledger'), clock: { now: () => NOW }, keychain: memoryKeychain() })
  for (const [i, lines] of sessions.entries()) {
    const sessionId = `00000000-0000-4000-8000-00000000000${i + 1}`
    const path = join(dir, `${sessionId}.jsonl`)
    writeFileSync(path, lines.map((line) => `${line}\n`).join(''))
    await ledger.record({ transcript: { sessionId, path, cwd: join(dir, 'repo') } })
  }
  const reply = await route({ method: 'GET', path: PAGE }, team, undefined, recording)
  if (reply.kind !== 'html') throw new Error(`no page: ${reply.kind}`)
  return text(byRole(render(reply.html), 'region', { name: 'Record on this computer' }))
}

/** An assistant entry of its own response, `n`, with `fields` over it. */
const response = (n: number, fields: Record<string, unknown> = {}): string => {
  const entry = JSON.parse(assistantLine({ requestId: `req_${n}`, cwd: join(dir, 'repo'), ...fields })) as { message: Record<string, unknown> }
  entry.message.id = `msg_${n}`
  return JSON.stringify(entry)
}

test('with nothing missed, the page says nothing went unrecorded', async () => {
  const step = await recordStep([[response(1)]])

  expect(step).toContain('Not recorded: nothing. Every response in the transcripts Claude Code keeps is in the ledger.')
})

test('held turns are said by the Claude Code version that wrote them, with the lines lost and the tickets worked with mixed setups', async () => {
  const step = await recordStep(
    [
      [response(1, { requestId: undefined, version: '2.2.0' }), response(2, { version: '2.2.0' })],
      ['not json', response(3, { version: undefined })],
    ],
    2,
  )

  expect(step).toContain('3 turns held, in a form this app doesn’t read yet: 2 written by Claude Code 2.2.0, 1 by a version it doesn’t name.')
  expect(step).toContain('1 line lost: a transcript line that wasn’t JSON, skipped for good.')
  expect(step).toContain('2 tickets worked with mixed setups and not counted for any.')
})

test('lines with no ticket are said apart, as recorded and kept here, those from repos no team connects among them', async () => {
  const step = await recordStep([[response(1, { gitBranch: 'main' }), response(2, { gitBranch: '214-checkout' })]])

  expect(step).toContain(
    'Recorded with no ticket: 2 responses, 2 of them from repos no team connects. They count in this computer’s usage, kept here and never posted.',
  )
})

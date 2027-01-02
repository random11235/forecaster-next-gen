import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { openAppCosting } from '../../src/app/costing.js'
import { route } from '../../src/app/routes.js'
import { launchRecording } from '../../src/app/recordingSwitch.js'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { openSqliteStorage } from '../../src/storage/sqliteStorage.js'
import { forecastingForTest } from '../forecast/forecastingForTest.js'
import { assistantLine } from '../recording/recordingForTest.js'
import { byRole, render, text } from './dom.js'
import { PLATFORM } from './recordingPlatform.js'

// What Record on this computer counts once on (spec #489, story 36; #608), through the routes: what wasn't recorded,
// the turns held by Claude Code version and the lines lost; and apart from those, the lines recorded with no ticket. How recording/ counts them is test/recording/'s
// (counts.test.ts): here, only that the page shows them. Mixed setups are recorded, so Agent setups counts them, not it.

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

/**
 * Recording turned on over Claude Code's sessions, each a transcript's lines, which turning it on sweeps into the
 * ledger; and what the page's step says, and what's under How it works.
 */
async function recordStep(sessions: string[][]) {
  mkdirSync(join(dir, 'claude', 'projects', 'repo'), { recursive: true })
  for (const [i, lines] of sessions.entries()) {
    const path = join(dir, 'claude', 'projects', 'repo', `00000000-0000-4000-8000-00000000000${i + 1}.jsonl`)
    writeFileSync(path, lines.map((line) => `${line}\n`).join(''))
  }
  const recording = await launchRecording({
    dataFolder: join(dir, 'data'),
    env: { CLAUDE_CONFIG_DIR: join(dir, 'claude') },
    home: join(dir, 'home'),
    platform: PLATFORM,
    node: process.execPath,
    sources: { script: join(dir, 'app', 'sessionEndHook.js'), addon: join(dir, 'app', 'keyring.linux-x64-gnu.node') },
    teams: () => [{ id: 'team-1', tracker: 'github', repo: 'acme/shop' }],
    keychain: memoryKeychain(),
    connectionToken: async () => undefined,
    clock: { now: () => NOW },
  })
  const costing = openAppCosting(openSqliteStorage(':memory:'), () => Promise.reject(new Error('Nothing is fetched.')), { now: () => NOW, timeZone: 'UTC' })
  if (!costing) throw new Error('no costing')
  const team = await forecastingForTest({ costingPort: costing })
  await route({ method: 'POST', path: `${PAGE}/turn-on`, form: new URLSearchParams() }, team, undefined, recording)
  const reply = await route({ method: 'GET', path: PAGE }, team, undefined, recording)
  if (reply.kind !== 'html') throw new Error(`no page: ${reply.kind}`)
  const page = render(reply.html)
  return { step: text(byRole(page, 'region', { name: 'Record on this computer' })), how: page.querySelector('.recording-more')?.textContent ?? '' }
}

/** An assistant entry of its own response, `n`, with `fields` over it. */
const response = (n: number, fields: Record<string, unknown> = {}): string => {
  const entry = JSON.parse(assistantLine({ requestId: `req_${n}`, cwd: join(dir, 'repo'), ...fields })) as { message: Record<string, unknown> }
  entry.message.id = `msg_${n}`
  return JSON.stringify(entry)
}

test('with nothing missed, the page says nothing went unrecorded', async () => {
  const { step, how } = await recordStep([[response(1)]])

  expect(how).toContain('Nothing was missed in the sessions whose transcripts Claude Code still keeps.')
  expect(step).not.toContain('hasn’t been recorded')
  expect(step).not.toContain('may not be fully recorded')
})

test('a session whose transcript can’t be read is said, and never that nothing went unrecorded', async () => {
  // a folder where a transcript should be fails its read as a file the app may not read does
  mkdirSync(join(dir, 'claude', 'projects', 'repo', '00000000-0000-4000-8000-000000000009.jsonl'), { recursive: true })

  const { step, how } = await recordStep([[response(1)]])

  expect(step).toContain('Some sessions may not be fully recorded, because Forecaster can’t open their transcripts or folders.')
  expect(how).not.toContain('Nothing was missed')
})

test('held turns are said by the Claude Code version that wrote them, with the lines lost', async () => {
  const { step } = await recordStep([
    [response(1, { requestId: undefined, version: '2.2.0' }), response(2, { version: '2.2.0' })],
    ['not json', response(3, { version: undefined })],
  ])

  expect(step).toContain(
    '3 turns are waiting, because Forecaster can’t yet read them or a turn before them. Reading stopped at turns from these versions of Claude Code: 2.2.0 (2 waiting), unknown version (1 waiting).',
  )
  expect(step).toContain('1 transcript line was lost for good, because it wasn’t JSON.')
  expect(step).not.toContain('may not be fully recorded')
})

test('lines with no ticket are said apart, as recorded and kept here, those from repos no team connects among them', async () => {
  const { how } = await recordStep([[response(1, { gitBranch: 'main' }), response(2, { gitBranch: '214-checkout' })]])

  expect(how).toContain(
    '2 responses were recorded with no ticket, 2 of them from repos no team connects. This usage counts on this computer and is never posted.',
  )
})

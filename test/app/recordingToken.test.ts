import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { route } from '../../src/app/routes.js'
import { launchRecording, type RecordingTeam } from '../../src/app/recordingSwitch.js'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { forecastingForTest } from '../forecast/forecastingForTest.js'
import { byRole, hasRole, render, text } from './dom.js'
import { PLATFORM } from './recordingPlatform.js'

// The Recording usage page's Post to your tickets step (spec #489, #605), through the routes, on a switch launched on
// a real temp folder with a keychain held in memory: why posting, why a token of its own, which token to make, and the
// field with Save beside it, once recording is on; a token refused, saying why, never shown back; a token saved; and the hook's failed read.

const PAGE = '/agent-setups/recording-usage'
const NOW = '2026-12-20T09:00:00.000Z'
const PAT = 'github_pat_11AAAAAAA0abcdefghijklmnopqrstuvwxyz'
const CONNECTION_TOKEN = 'github_pat_11CONNECTION0abcdefghijklmnopqrstuv'
const TEAM: RecordingTeam = { id: 'team-1', tracker: 'github', repo: 'acme/shop' }

let dir = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'forecaster-token-'))
  mkdirSync(join(dir, 'app'))
  writeFileSync(join(dir, 'app', 'sessionEndHook.js'), '// the hook')
  writeFileSync(join(dir, 'app', 'keyring.linux-x64-gnu.node'), 'the addon')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

/** The page's requests, on a switch whose teams are `teams`. */
async function launched(
  teams: RecordingTeam[] = [TEAM],
  connectionToken = async (team: string): Promise<string | undefined> => (team === TEAM.id ? CONNECTION_TOKEN : undefined),
) {
  const recording = await launchRecording({
    dataFolder: join(dir, 'data'),
    env: { CLAUDE_CONFIG_DIR: join(dir, 'claude') },
    home: join(dir, 'home'),
    platform: PLATFORM,
    node: process.execPath,
    sources: { script: join(dir, 'app', 'sessionEndHook.js'), addon: join(dir, 'app', 'keyring.linux-x64-gnu.node') },
    teams: () => teams,
    keychain: memoryKeychain(),
    connectionToken,
    clock: { now: () => NOW },
  })
  await recording.turnOn()
  const forecasting = await forecastingForTest({ costing: true })
  return {
    get: () => route({ method: 'GET', path: PAGE }, forecasting, undefined, recording),
    save: (form: Record<string, string>) =>
      route({ method: 'POST', path: `${PAGE}/token`, form: new URLSearchParams(form) }, forecasting, undefined, recording),
  }
}

/** A reply's Post to your tickets step. */
function postStep(reply: Awaited<ReturnType<typeof route>>) {
  if (reply.kind !== 'html') throw new Error(`no page: ${reply.kind}`)
  return byRole(render(reply.html), 'region', { name: 'Post to your tickets' })
}

test('Post to your tickets says which token to make, with the field and Save; what it can do and why it’s apart is closed below', async () => {
  const reply = await (await launched()).get()
  const step = postStep(reply)
  const more = reply.kind === 'html' ? render(reply.html).querySelector('.recording-more')?.textContent : ''

  expect(text(step)).toContain('Make a fine-grained token for acme/shop only. Give it Issues: Read and write and an expiry, then paste it here.')
  expect(more).toContain('Your connection’s token stays read-only and never posts. Forecaster and its hook never use your gh sign-in')
  expect(more).toContain('It can also edit, label and close the repo’s issues')
  expect(step.querySelector('input[name="token"]')?.getAttribute('type')).toBe('password')
  expect(hasRole(step, 'button', { name: 'Save' })).toBe(true)
})

test('the connection’s own token, as the app’s keychain holds it, is refused with a 400 saying why, not shown back', async () => {
  const { save, get } = await launched()

  const reply = await save({ team: TEAM.id, token: CONNECTION_TOKEN })

  expect(reply).toMatchObject({ kind: 'html', status: 400 })
  expect(text(byRole(postStep(reply), 'alert'))).toMatch(/It’s the token your connection uses/)
  expect(JSON.stringify(reply)).not.toContain(CONNECTION_TOKEN)
  expect(text(postStep(await get()))).not.toContain('is saved')
})

test('a fine-grained token is saved, back on the page, which says so and never shows it', async () => {
  const { save, get } = await launched()

  expect(await save({ team: TEAM.id, token: PAT })).toEqual({ kind: 'redirect', location: `${PAGE}?focus=posting` })
  const reply = await get()
  expect(text(postStep(reply))).toContain('A recording token for acme/shop is saved.')
  expect(JSON.stringify(reply)).not.toContain(PAT)
})

test('a connection token the app’s keychain can’t read leaves nothing to compare with: a fine-grained token is saved', async () => {
  const { save } = await launched([TEAM], () => Promise.reject(new Error('locked')))

  expect(await save({ team: TEAM.id, token: PAT })).toEqual({ kind: 'redirect', location: `${PAGE}?focus=posting` })
})

test('with no team connected, the step says to connect one first, with no field', async () => {
  const step = postStep(await (await launched([])).get())

  expect(text(step)).toContain('first connect its GitHub repo on the Inputs screen')
  expect(step.querySelector('input[name="token"]')).toBeNull()
})

test('a hook that couldn’t read the token says when and why, and nothing of usage waiting where none is', async () => {
  const { get } = await launched()
  const folder = join(dir, 'data', 'recording', 'ledger')
  writeFileSync(
    join(folder, 'problems.json'),
    JSON.stringify({ version: 1, tokenUnread: [{ team: TEAM.id, poster: 'hook', at: NOW, why: 'The collection is locked' }], tries: [], refused: [] }),
  )

  expect(text(byRole(postStep(await get()), 'alert'))).toBe(
    'The hook couldn’t read the recording token from this computer’s keychain on 20 Dec 2026, 09:00 UTC. The collection is locked.',
  )
})

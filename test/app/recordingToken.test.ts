import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { route } from '../../src/app/routes.js'
import { launchRecording, type RecordingTeam } from '../../src/app/recordingSwitch.js'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { forecastingForTest } from '../forecast/forecastingForTest.js'
import { byRole, hasRole, render, text } from './dom.js'

// The Recording usage page's Post to your tickets step (spec #489, #605), through the routes, on a switch launched on
// a real temp folder with a keychain held in memory: why posting, why a token of its own, which token to make, and the
// field with Save beside it; a token refused, saying why, never shown back; a token saved; and the hook's failed read.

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
    platform: 'linux',
    node: '/opt/node/bin/node',
    sources: { script: join(dir, 'app', 'sessionEndHook.js'), addon: join(dir, 'app', 'keyring.linux-x64-gnu.node') },
    teams: () => teams,
    keychain: memoryKeychain(),
    connectionToken,
    clock: { now: () => NOW },
  })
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

test('Post to your tickets says why posting, why a token of its own, which token to make, and has the field with Save', async () => {
  const step = postStep(await (await launched()).get())

  expect(text(step)).toContain('so every copy of Forecaster reading your team’s tickets counts it')
  expect(text(step)).toContain('Your connection’s token stays read-only and never posts, and Forecaster never uses your gh sign-in')
  expect(text(step)).toContain('fine-grained personal access token for acme/shop only, with Issues: Read and write, and an expiry')
  expect(text(step)).toContain('it can also edit, label and close acme/shop’s issues')
  expect(step.querySelector('input[name="token"]')?.getAttribute('type')).toBe('password')
  expect(hasRole(step, 'button', { name: 'Save' })).toBe(true)
})

test('the connection’s own token, as the app’s keychain holds it, is refused with a 400 saying why, not shown back', async () => {
  const { save, get } = await launched()

  const reply = await save({ team: TEAM.id, token: CONNECTION_TOKEN })

  expect(reply).toMatchObject({ kind: 'html', status: 400 })
  expect(text(byRole(postStep(reply), 'alert'))).toMatch(/your connection’s own token/)
  expect(JSON.stringify(reply)).not.toContain(CONNECTION_TOKEN)
  expect(text(postStep(await get()))).not.toContain('is saved')
})

test('a fine-grained token is saved, back on the page, which says so and never shows it', async () => {
  const { save, get } = await launched()

  expect(await save({ team: TEAM.id, token: PAT })).toEqual({ kind: 'redirect', location: PAGE })
  const reply = await get()
  expect(text(postStep(reply))).toContain('A recording token for acme/shop is saved in this computer’s keychain')
  expect(JSON.stringify(reply)).not.toContain(PAT)
})

test('a connection token the app’s keychain can’t read leaves nothing to compare with: a fine-grained token is saved', async () => {
  const { save } = await launched([TEAM], () => Promise.reject(new Error('locked')))

  expect(await save({ team: TEAM.id, token: PAT })).toEqual({ kind: 'redirect', location: PAGE })
})

test('with no team connected, the step says to connect one first, with no field', async () => {
  const step = postStep(await (await launched([])).get())

  expect(text(step)).toContain('Connect your team’s tracker on the Inputs screen first')
  expect(step.querySelector('input[name="token"]')).toBeNull()
})

test('without the app, the step says posting needs it', async () => {
  const reply = await route({ method: 'GET', path: PAGE }, await forecastingForTest({ costing: true }))

  expect(text(postStep(reply))).toBe('Post to your tickets Posting needs the Forecaster app on your computer, where the hook that posts runs.')
})

test('a hook that couldn’t read the token says when, and what the keychain answered', async () => {
  const { get } = await launched()
  const folder = join(dir, 'data', 'recording', 'ledger')
  writeFileSync(
    join(folder, 'problems.json'),
    JSON.stringify({ version: 1, tokenUnread: [{ team: TEAM.id, poster: 'hook', at: NOW, why: 'The collection is locked.' }], tries: [], refused: [] }),
  )

  expect(text(byRole(postStep(await get()), 'alert'))).toContain(
    'The hook couldn’t read the recording token from the keychain on 2026-12-20 09:00 UTC. The keychain answered: The collection is locked.',
  )
})

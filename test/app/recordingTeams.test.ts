import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { githubTeams, launchRecording } from '../../src/app/recordingSwitch.js'
import { route } from '../../src/app/routes.js'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { CONNECTIONS, forecastingForTest, TEAM } from '../forecast/forecastingForTest.js'

// The teams the recording hook reads (spec #489), kept to the app's connections as the Connect step's forms change
// them, through the routes, on a switch launched on a real temp folder; and that opening the page writes nothing.

const PAGE = '/agent-setups/recording-usage'
const PAT = 'github_pat_11AAAAAAA0abcdefghijklmnopqrstuvwxyz'

let dir = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'forecaster-teams-'))
  writeFileSync(join(dir, 'sessionEndHook.js'), '// the hook')
  writeFileSync(join(dir, 'keyring.node'), 'the addon')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const teamsJson = () => readFileSync(join(dir, 'data', 'recording', 'ledger', 'teams.json'), 'utf8')
const repos = () => JSON.parse(teamsJson()).teams.map(({ repo }: { repo: string }) => repo)

/** The app launched with recording, connected to GitHub's shop-team/shop where `connected`: its requests, and its keychain. */
async function launched(connected: boolean) {
  const app = await forecastingForTest({ costing: true, connected })
  const keychain = memoryKeychain()
  const recording = await launchRecording({
    dataFolder: join(dir, 'data'),
    env: {},
    home: join(dir, 'home'),
    platform: 'linux',
    node: process.execPath,
    sources: { script: join(dir, 'sessionEndHook.js'), addon: join(dir, 'keyring.node') },
    teams: () => githubTeams(app.storage),
    keychain,
    connectionToken: async () => undefined,
    clock: { now: () => '2026-12-20T09:00:00.000Z' },
  })
  const send = (method: string, path: string, form: Record<string, string> = {}) =>
    route({ method, path, form: new URLSearchParams(form) }, app, undefined, recording)
  const connect = (typed: Partial<Record<'tracker' | 'repo', string>> = {}) => send('POST', '/inputs/connect', { ...CONNECTIONS.github, ...typed })
  return { app, send, connect, token: () => keychain('forecaster-recording-token', TEAM).getPassword() }
}

test('connecting, then changing the repo, writes the hook’s teams at once, keeping the recording token', async () => {
  const { send, connect, token } = await launched(false)
  expect(repos()).toEqual([])

  await connect()
  expect(repos()).toEqual(['shop-team/shop'])
  await send('POST', `${PAGE}/token`, { team: TEAM, token: PAT })
  await connect({ repo: 'shop-team/other' })

  expect(repos()).toEqual(['shop-team/other'])
  expect(await token()).toContain(PAT)
})

test.each([
  ['disconnecting', '/inputs/connect/disconnect', {}],
  ['connecting Jira in its place', '/inputs/connect', CONNECTIONS.jira],
])('%s takes the team from the hook, and deletes its recording token', async (_, path, form) => {
  const { send, token } = await launched(true)
  await send('POST', `${PAGE}/token`, { team: TEAM, token: PAT })
  expect(await token()).toContain(PAT)

  await send('POST', path, form)

  expect(repos()).toEqual([])
  expect(await token()).toBeNull()
})

test('opening the page, or its Turn on recording dialog, writes no teams', async () => {
  const { app, send } = await launched(true)
  const before = teamsJson()
  app.storage.removeConnection(TEAM)

  await send('GET', PAGE)
  await send('GET', `${PAGE}?dialog=turn-on`)

  expect(teamsJson()).toBe(before)
})

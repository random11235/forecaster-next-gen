import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { githubTeams, launchRecording } from '../../src/app/recordingSwitch.js'
import { route } from '../../src/app/routes.js'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { CONNECTIONS, forecastingForTest, TEAM } from '../forecast/forecastingForTest.js'
import { neverDeleting, refusingToDelete } from '../recording/recordingForTest.js'
import { render, text } from './dom.js'
import { PLATFORM } from './recordingPlatform.js'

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

type App = Awaited<ReturnType<typeof forecastingForTest>>

/** The app launched with recording, connected to GitHub's shop-team/shop where `connected`: its requests, and its keychain. */
async function launched(connected: boolean, { keychain = memoryKeychain(), app }: { keychain?: ReturnType<typeof memoryKeychain>; app?: App } = {}) {
  app ??= await forecastingForTest({ costing: true, connected })
  const { storage } = app
  let blocked = false
  const recording = await launchRecording({
    dataFolder: join(dir, 'data'),
    env: {},
    home: join(dir, 'home'),
    platform: PLATFORM,
    node: process.execPath,
    sources: { script: join(dir, 'sessionEndHook.js'), addon: join(dir, 'keyring.node') },
    teams: () => {
      if (blocked) blockTeamsJson()
      return githubTeams(storage)
    },
    keychain,
    connectionToken: async () => undefined,
    clock: { now: () => '2026-12-20T09:00:00.000Z' },
  })
  const send = (method: string, path: string, form: Record<string, string> = {}) =>
    route({ method, path, form: new URLSearchParams(form) }, app as App, undefined, recording)
  const connect = (typed: Partial<Record<'tracker' | 'repo', string>> = {}) => send('POST', '/inputs/connect', { ...CONNECTIONS.github, ...typed })
  /** From now on, teams.json can't be written as the teams are kept: found only then, not as the page's state is read. */
  const block = () => (blocked = true)
  return { app, send, connect, block, token: () => keychain('forecaster-recording-token', TEAM).getPassword() }
}

test('connecting, then changing the repo, writes the hook’s teams at once, and asks for the new repo’s token', async () => {
  const { app, send, connect, token } = await launched(false)
  expect(repos()).toEqual([])

  await connect()
  expect(repos()).toEqual(['shop-team/shop'])
  await send('POST', `${PAGE}/token`, { team: TEAM, token: PAT })
  await connect({ repo: 'shop-team/other' })

  expect(repos()).toEqual(['shop-team/other'])
  expect(app.storage.connection(TEAM)).toMatchObject({ repo: 'other' })
  expect(await token()).toBeNull()
  await send('POST', `${PAGE}/turn-on`)
  expect(await pageText(send)).toContain('Make a fine-grained token for shop-team/other only.')
  expect(await pageText(send)).not.toContain('is saved')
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

/** The page's text. */
async function pageText(send: Awaited<ReturnType<typeof launched>>['send']): Promise<string> {
  const reply = await send('GET', PAGE)
  return reply.kind === 'html' ? text(render(reply.html)) : ''
}

const turnedOn = () => existsSync(join(dir, 'home', '.claude', 'settings.json'))

test('a token the keychain won’t delete is said, stops no Turn on recording, and goes at a later launch', async () => {
  const keychain = memoryKeychain()
  const { app, send } = await launched(true, { keychain: refusingToDelete(keychain) })
  await send('POST', `${PAGE}/token`, { team: TEAM, token: PAT })
  await send('POST', '/inputs/connect/disconnect')
  expect(await pageText(send)).toContain('keychain wouldn’t delete the recording token')
  expect(await send('POST', `${PAGE}/turn-on`)).toMatchObject({ kind: 'redirect' })
  expect(turnedOn()).toBe(true)

  const later = await launched(true, { keychain, app })

  expect(await later.token()).toBeNull()
  expect(await pageText(later.send)).not.toContain('keychain wouldn’t delete the recording token')
})

test('a keychain that never answers a delete holds up neither a launch nor Turn on recording', async () => {
  const keychain = memoryKeychain()
  const { app, send } = await launched(true, { keychain: refusingToDelete(keychain) })
  await send('POST', `${PAGE}/token`, { team: TEAM, token: PAT })
  await send('POST', '/inputs/connect/disconnect')

  const later = await launched(true, { keychain: neverDeleting(keychain), app })
  await later.send('POST', `${PAGE}/turn-on`)

  expect(turnedOn()).toBe(true)
  expect(await pageText(later.send)).toContain('keychain wouldn’t delete the recording token')
})

test('changing the repo while the keychain won’t delete the old repo’s token asks for the new repo’s, and says so', async () => {
  const { send, connect } = await launched(true, { keychain: refusingToDelete(memoryKeychain()) })
  await send('POST', `${PAGE}/token`, { team: TEAM, token: PAT })
  await send('POST', `${PAGE}/turn-on`)
  await connect({ repo: 'shop-team/other' })

  const page = await pageText(send)
  expect(page).toContain('Make a fine-grained token for shop-team/other only.')
  expect(page).toContain('keychain wouldn’t delete the recording token of a repo that’s no longer connected.')
  expect(page).not.toContain('is saved')
})

/** Puts a folder where teams.json goes, so writing it fails. */
function blockTeamsJson() {
  const file = join(dir, 'data', 'recording', 'ledger', 'teams.json')
  rmSync(file, { recursive: true, force: true })
  mkdirSync(join(file, 'full'), { recursive: true })
}

test('teams that can’t be written stop Turn on recording, on the page’s own message, adding no hook', async () => {
  const { app, send, block } = await launched(true)
  app.storage.removeConnection(TEAM)
  block()

  const reply = await send('POST', `${PAGE}/turn-on`)

  expect(reply).toMatchObject({ kind: 'html', status: 400 })
  expect(reply.kind === 'html' && text(render(reply.html))).toContain('Recording can’t run')
  expect(turnedOn()).toBe(false)
})

test('teams that can’t be written stop no Disconnect: the app’s log says so', async () => {
  const log = vi.spyOn(console, 'error').mockReturnValue()
  const { app, send, block } = await launched(true)
  block()

  expect(await send('POST', '/inputs/connect/disconnect')).toMatchObject({ kind: 'redirect' })

  expect(app.storage.connection(TEAM)).toBeUndefined()
  expect(log).toHaveBeenCalledWith(expect.stringContaining('couldn’t update recording’s list of connected repos'))
  log.mockRestore()
})

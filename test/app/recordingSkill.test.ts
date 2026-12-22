import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { startAppAndOpenBrowser, type RunningApp } from '../../src/app/launch.js'
import { launchRecording, type CiRecorderSource, type RecordingSwitch } from '../../src/app/recordingSwitch.js'
import { route } from '../../src/app/routes.js'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { openSqliteStorage } from '../../src/storage/sqliteStorage.js'
import { costingForTest } from '../cost/costingForTest.js'
import { forecastingForTest } from '../forecast/forecastingForTest.js'
import { byRole, hasRole, render, text } from './dom.js'

// The Forecaster skill (spec #489, "The Recording usage page"; #610): on the Off page, a Claude Code skill to copy into
// `~/.claude/skills/`, written by this copy of the app with its own address and the CI step's release, version and
// sha256. The address it opens is the page with its Turn on recording dialog open, which a GET only shows.

const PAGE = '/agent-setups/recording-usage'
const ADDRESS = 'http://127.0.0.1:5180'
const RECORDER = '// the CI recorder, as built\n'
const SHA256 = createHash('sha256').update(RECORDER).digest('hex')

let dir = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'forecaster-skill-'))
  mkdirSync(join(dir, 'claude'))
  mkdirSync(join(dir, 'app'))
  writeFileSync(join(dir, 'app', 'sessionEndHook.js'), '// the hook')
  writeFileSync(join(dir, 'app', 'keyring.linux-x64-gnu.node'), 'the addon')
  writeFileSync(join(dir, 'app', 'ciRecorder.js'), RECORDER)
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

function launch(source: Partial<CiRecorderSource> = {}): Promise<RecordingSwitch> {
  return launchRecording({
    dataFolder: join(dir, 'data'),
    env: { CLAUDE_CONFIG_DIR: join(dir, 'claude') },
    home: join(dir, 'home'),
    platform: 'linux',
    node: '/opt/node/bin/node',
    sources: { script: join(dir, 'app', 'sessionEndHook.js'), addon: join(dir, 'app', 'keyring.linux-x64-gnu.node') },
    teams: () => [],
    keychain: memoryKeychain(),
    connectionToken: async () => undefined,
    clock: { now: () => '2026-12-20T09:00:00.000Z' },
    ciRecorder: { file: join(dir, 'app', 'ciRecorder.js'), repo: 'acme/forecaster', version: '5.3.0', ...source },
  })
}

/** The page at `path`, served at `ADDRESS` by an app recording with `recording`. */
async function page(recording: RecordingSwitch, path = PAGE) {
  const team = await forecastingForTest({ costing: true })
  const reply = await route({ method: 'GET', path, address: ADDRESS }, team, undefined, recording)
  if (reply.kind !== 'html') throw new Error(`no page: ${reply.kind}`)
  return render(reply.html)
}

const skillOf = (screen: ReturnType<typeof render>) =>
  byRole(byRole(screen, 'region', { name: 'The Forecaster skill' }), 'figure', { name: 'The Forecaster skill' }).textContent ?? ''

describe('on the Off page', () => {
  test('the skill carries this app’s address and the CI step’s release, version and sha256', async () => {
    const skill = skillOf(await page(await launch()))

    expect(skill).toMatch(/^---\nname: forecaster\ndescription: /)
    expect(skill).toContain(`${ADDRESS}${PAGE}?dialog=turn-on`)
    expect(skill).toContain('https://github.com/acme/forecaster/releases/download/v5.3.0/forecaster-ci-recorder.mjs')
    expect(skill).toContain(`echo "${SHA256}  $recorder" | shasum -a 256 -c --status`)
  })

  test('the skill says to start the app when the address doesn’t answer', async () => {
    const skill = skillOf(await page(await launch()))

    expect(skill).toContain(`If ${ADDRESS}${PAGE} doesn’t answer`)
    expect(skill).toContain('ask the developer to start the Forecaster app')
  })

  test('the skill installs nothing and posts nothing: it leaves the change for the developer to commit', async () => {
    const skill = skillOf(await page(await launch()))

    expect(skill).toContain('Never turn recording on yourself')
    expect(skill).toContain('Don’t commit, push')
  })

  test('the block says where to copy the skill', async () => {
    const region = byRole(await page(await launch()), 'region', { name: 'The Forecaster skill' })

    expect(text(region)).toContain('~/.claude/skills/forecaster/SKILL.md')
  })

  test('a copy that can’t name its release gives a skill that only opens the dialog', async () => {
    const skill = skillOf(await page(await launch({ repo: undefined })))

    expect(skill).toContain(`${ADDRESS}${PAGE}?dialog=turn-on`)
    expect(skill).not.toContain('shasum')
    expect(skill).toContain('This copy of Forecaster can’t name a release for the CI step')
  })
})

test('once recording is on, the page offers no skill', async () => {
  const recording = await launch()
  await recording.turnOn()

  expect(hasRole(await page(recording), 'region', { name: 'The Forecaster skill' })).toBe(false)
})

describe('served by the app', () => {
  let app: RunningApp | undefined
  afterEach(async () => {
    await app?.close()
    app = undefined
  })

  test('a GET of the address the skill opens shows the page with its dialog open, and turns nothing on', async () => {
    const recording = await launch()
    app = await startAppAndOpenBrowser({ port: 0, openBrowser: () => {}, storage: openSqliteStorage(':memory:'), costing: costingForTest(), recording })
    const served = render(await (await fetch(`${app.url}agent-setups/recording-usage`)).text())
    const opens = /^ {3}(http:\/\/\S+)$/m.exec(skillOf(served))?.[1]

    expect(opens).toBe(`${app.url.slice(0, -1)}${PAGE}?dialog=turn-on`)
    const response = await fetch(opens ?? '')
    const dialog = byRole(render(await response.text()), 'dialog', { name: 'Turn on recording' })
    expect(response.status).toBe(200)
    expect(hasRole(dialog, 'button', { name: 'Turn on recording' })).toBe(true)
    expect((await recording.state()).kind).toBe('off')
    expect(existsSync(join(dir, 'claude', 'settings.json'))).toBe(false)
  })
})

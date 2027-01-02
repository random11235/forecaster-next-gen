import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { renderAgentSetupsScreen } from '../../src/app/agentSetupsScreen.js'
import { route } from '../../src/app/routes.js'
import { launchRecording, type HookFinding, type RecordingState, type RecordingSwitch } from '../../src/app/recordingSwitch.js'
import type { AgentSetupsView } from '../../src/forecast/index.js'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { forecastingForTest } from '../forecast/forecastingForTest.js'
import { one, render, text } from './dom.js'
import { PLATFORM } from './recordingPlatform.js'

// Whether recording is on, at the top of Agent setups (#489): off, with Turn on recording; on, with a link to manage
// it; or what's wrong, in a sentence, with a link to the Recording usage page, which says how to fix it.

const PAGE = '/agent-setups/recording-usage'
const VIEW: AgentSetupsView = { setups: [], adding: { harness: '', effort: '', provider: '', model: '' }, harnesses: [], catalogue: [] }
const COMMON = { settings: '/home/em/.claude/settings.json', keptMonths: 12, found: [] }
const BROKEN = { ...COMMON, kind: 'broken', adds: '{}' } as const
const ON = { ...COMMON, kind: 'on', hooksOff: false } as const
const FOUND: HookFinding[] = [{ kind: 'changed', file: '/data/hook.mjs', sha256: 'abc', foundAt: '2026-12-20T09:00:00.000Z' }]

/** The status line of a page: what it says, and its one link's name and address. */
function statusOf(html: string) {
  const line = one(render(html), '.recording-status')
  const link = one(line, 'a')
  return { said: text(one(line, 'p')), link: text(link), to: link.getAttribute('href') }
}

const FIX = { link: 'See how to fix it', to: PAGE }

describe('the line, by recording’s state', () => {
  test.each<[string, RecordingState, { said: string; link: string; to: string }]>([
    ['off', { ...COMMON, kind: 'off', adds: '{}' }, { said: 'Recording is off on this computer.', link: 'Turn on recording', to: `${PAGE}?dialog=turn-on` }],
    ['on', ON, { said: 'Recording is on.', link: 'Manage recording', to: PAGE }],
    ['on, with a hook file changed', { ...ON, found: FOUND }, { said: 'Recording is on, with a warning.', link: 'Read the warning', to: PAGE }],
    ['every hook turned off', { ...ON, hooksOff: true }, { said: 'Recording only runs when Forecaster starts. Claude Code has all hooks turned off.', ...FIX }],
    ['the entry removed', { ...BROKEN, why: 'removed' }, { said: 'Recording has stopped. Its hook was removed from your Claude Code settings.', ...FIX }],
    [
      'the script gone',
      { ...BROKEN, why: 'scriptGone', script: '/s', entryKept: true },
      { said: 'Recording has stopped. Its hook’s script is missing.', ...FIX },
    ],
    ['no timeout', { ...BROKEN, why: 'noTimeout' }, { said: 'Recording could hold up the end of a session. Its hook has lost its time limit.', ...FIX }],
    ['a lower timeout', { ...BROKEN, why: 'lowerTimeout', timeout: 5 }, { said: 'Recording may miss sessions. Its hook’s time limit is too short.', ...FIX }],
    [
      'its Node gone',
      { ...BROKEN, why: 'nodeGone', node: '/n' },
      { said: 'Recording only runs when Forecaster starts. The copy of Node its hook uses is gone.', ...FIX },
    ],
    ['quoted', { ...BROKEN, why: 'quoted' }, { said: 'Recording may miss sessions. Its hook is in an older form that may not run on Windows.', ...FIX }],
    ['loose', { ...BROKEN, why: 'loose', loose: ['/d'] }, { said: 'Recording isn’t safe. Other users of this computer can change its hook.', ...FIX }],
    [
      'settings it can’t use',
      { ...COMMON, kind: 'unreadable', why: 'w' },
      { said: 'Forecaster can’t tell whether recording is on. It can’t use your Claude Code settings file.', ...FIX },
    ],
    [
      'a folder it can’t write',
      { kind: 'unusable', settings: '/s', folder: '/d', why: 'w', installed: false },
      { said: 'Recording can’t run. Forecaster can’t write to its folder.', ...FIX },
    ],
    ['a newer file, on', { ...ON, newer: '/n' }, { said: 'Recording can’t run until you update Forecaster.', ...FIX }],
    ['a newer file, off', { ...COMMON, kind: 'off', adds: '{}', newer: '/n' }, { said: 'Recording can’t run until you update Forecaster.', ...FIX }],
  ])('%s', (_, state, line) => {
    expect(statusOf(renderAgentSetupsScreen(VIEW, state))).toEqual(line)
  })

  test('comes first, above when prices and records were last read', () => {
    const page = render(renderAgentSetupsScreen(VIEW, ON))

    expect(one(page, '.reads').firstElementChild?.className).toContain('recording-status')
  })

  test('where the app can’t record, as in the browser build, only the link to Recording usage', () => {
    const page = render(renderAgentSetupsScreen(VIEW))

    expect(page.querySelector('.recording-status')).toBeNull()
    expect(text(one(page, '.recording-link'))).toBe('Recording usage measures what each ticket really took.')
  })
})

describe('through the routes', () => {
  let dir = ''
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'forecaster-status-'))
    for (const folder of ['app', 'claude']) mkdirSync(join(dir, folder))
    for (const file of ['sessionEndHook.js', 'keyring.node']) writeFileSync(join(dir, 'app', file), file)
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  async function launched(change: (recording: RecordingSwitch) => RecordingSwitch = (recording) => recording) {
    const recording = change(
      await launchRecording({
        dataFolder: join(dir, 'data'),
        env: { CLAUDE_CONFIG_DIR: join(dir, 'claude') },
        home: join(dir, 'home'),
        platform: PLATFORM,
        node: process.execPath,
        sources: { script: join(dir, 'app', 'sessionEndHook.js'), addon: join(dir, 'app', 'keyring.node') },
        teams: () => [],
        keychain: memoryKeychain(),
        connectionToken: async () => undefined,
        clock: { now: () => '2026-12-20T09:00:00.000Z' },
      }),
    )
    const forecasting = await forecastingForTest({ costing: true })
    const send = async (method: string, path: string, form: Record<string, string> = {}) => {
      const reply = await route({ method, path, form: new URLSearchParams(form), saveInPlace: true }, forecasting, undefined, recording)
      return reply.kind === 'html' ? reply.html : ''
    }
    return { recording, send }
  }

  test('off, then on once turned on, then off once stopped', async () => {
    const { recording, send } = await launched()
    expect(statusOf(await send('GET', '/agent-setups')).said).toBe('Recording is off on this computer.')

    await recording.turnOn()
    expect(statusOf(await send('GET', '/agent-setups')).said).toBe('Recording is on.')

    await recording.stop()
    expect(statusOf(await send('GET', '/agent-setups')).said).toBe('Recording is off on this computer.')
  })

  test('stays when a form of the screen’s is refused or saved in place', async () => {
    const { recording, send } = await launched()
    await recording.turnOn()

    expect(statusOf(await send('POST', '/agent-setups/add')).said).toBe('Recording is on.')
    await send('POST', '/agent-setups/add', { harness: 'claudeCode', effort: 'high', provider: 'anthropic', model: 'm' })
    expect(statusOf(await send('POST', '/agent-setups/plan', { setup: '1', plan: 'metered' })).said).toBe('Recording is on.')
  })

  test('where recording’s state can’t be read, the screen still shows, with the link', async () => {
    const { send } = await launched((recording) => ({ ...recording, status: () => Promise.reject(new Error('no')) }))

    expect(text(one(render(await send('GET', '/agent-setups')), '.recording-link'))).toContain('Recording usage')
  })

  test('counts nothing from Claude Code’s transcripts, which the page does', async () => {
    const { recording } = await launched()
    await recording.turnOn()

    expect(await recording.state()).toHaveProperty('counts')
    expect(await recording.status()).toMatchObject({ kind: 'on', hooksOff: false })
    expect(await recording.status()).not.toHaveProperty('counts')
  })
})

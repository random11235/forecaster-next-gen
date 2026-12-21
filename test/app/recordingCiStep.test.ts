import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { route } from '../../src/app/routes.js'
import { launchRecording, type CiRecorderSource } from '../../src/app/recordingSwitch.js'
import type { MarkedTicket } from '../../src/forecast/index.js'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { checkoutFixture, forecastingForTest } from '../forecast/forecastingForTest.js'
import { byRole, hasRole, render, text } from './dom.js'

// Write CI runs' usage to their tickets (spec #489, "The CI step"; #609), through the routes: the step to paste, naming
// the release, version and sha256 of the recorder this copy of the app ships, until a usage comment stamped `ci` is
// read from the tracker; then one status line, when CI last recorded.

const PAGE = '/agent-setups/recording-usage'
const RECORDER = '// the CI recorder, as built\n'
const SHA256 = createHash('sha256').update(RECORDER).digest('hex')

let dir = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'forecaster-ci-step-'))
  mkdirSync(join(dir, 'app'))
  writeFileSync(join(dir, 'app', 'sessionEndHook.js'), '// the hook')
  writeFileSync(join(dir, 'app', 'keyring.linux-x64-gnu.node'), 'the addon')
  writeFileSync(join(dir, 'app', 'ciRecorder.js'), RECORDER)
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

/** A version 2 usage comment on shop-team/shop#3, stamped `ci` unless the hook's. */
function comment(timestamp: string, by: 'ci' | 'hook' = 'ci'): string {
  const fields = {
    version: 2,
    runId: `${'a'.repeat(64)}/00000000-0000-4000-8000-00000000000${timestamp.slice(9, 10)}`,
    ticket: { tracker: 'github', project: 'shop-team/shop', ref: '3' },
    timestamp,
    harness: 'claudeCode',
    harnessVersion: '2.1.331',
    effort: 'high',
    ...(by === 'ci' && { recorder: 'ci' }),
    models: [{ provider: 'anthropic', id: 'claude-opus-5-5', tokens: { input: 1, output: 2, cacheWrite: 3, cacheRead: 4 } }],
  }
  return `Forecaster usage record v2\n\n\`\`\`json\n${JSON.stringify(fields, null, 2)}\n\`\`\`\n`
}

const ticket = (comments: string[]): MarkedTicket => ({
  id: 'I_3',
  url: 'https://github.com/shop-team/shop/issues/3',
  finishedAt: '2026-12-10T10:00:00Z',
  comments,
})

/** The page, its records read from a tracker whose ticket #3 holds `comments`, the app's recorder from `source`. */
async function page(comments: string[], source: Partial<CiRecorderSource> = {}) {
  const team = await forecastingForTest({ costing: true, connected: true, fixture: { ...checkoutFixture(), commented: [ticket(comments)] } })
  await route({ method: 'POST', path: '/agent-setups/read-records', form: new URLSearchParams() }, team)
  const recording = await launchRecording({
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
  const reply = await route({ method: 'GET', path: PAGE }, team, undefined, recording)
  if (reply.kind !== 'html') throw new Error(`no page: ${reply.kind}`)
  return render(reply.html)
}

const step = (screen: ReturnType<typeof render>) => byRole(screen, 'region', { name: 'Write CI runs’ usage to their tickets Optional' })

describe('before CI records', () => {
  test('the step names the release, its version and the sha256 of the recorder this copy ships, to paste after the agent’s step', async () => {
    const shown = step(await page([comment('2026-12-08T09:00:00Z', 'hook')]))

    const yaml = byRole(shown, 'figure', { name: 'The CI step' }).textContent ?? ''
    expect(yaml).toContain('if: always()')
    expect(yaml).toContain('GITHUB_TOKEN: ${{ github.token }}')
    expect(yaml).toContain('https://github.com/acme/forecaster/releases/download/v5.3.0/forecaster-ci-recorder.mjs')
    expect(yaml).toContain(`echo "${SHA256}  $recorder" | shasum -a 256 -c --status`)
    expect(yaml).toContain('issues: write')
    expect(yaml).not.toContain('gh ')
    expect(byRole(shown, 'figure', { name: 'Optional checks' }).textContent).toBe(
      'gh release verify-asset v5.3.0 forecaster-ci-recorder.mjs --repo acme/forecaster\n' +
        'gh attestation verify forecaster-ci-recorder.mjs --repo acme/forecaster --signer-workflow acme/forecaster/.github/workflows/ci.yml',
    )
    expect(text(shown)).not.toContain('CI last recorded')
  })

  test('a copy built from no repo says the step comes with a released app', async () => {
    const shown = step(await page([], { repo: undefined }))

    expect(hasRole(shown, 'figure', { name: 'The CI step' })).toBe(false)
    expect(text(shown)).toContain('The step comes with a released Forecaster app')
  })

  test('a copy whose recorder isn’t there gives no step', async () => {
    const shown = step(await page([], { file: join(dir, 'app', 'gone.js') }))

    expect(hasRole(shown, 'figure', { name: 'The CI step' })).toBe(false)
  })
})

test('once a usage comment stamped ci is read, one status line, from the latest, in place of the step', async () => {
  const shown = step(await page([comment('2026-12-08T09:00:00Z'), comment('2026-12-09T14:30:00Z'), comment('2026-12-10T09:00:00Z', 'hook')]))

  expect(text(shown)).toContain('CI last recorded on 2026-12-09 14:30 UTC.')
  expect(hasRole(shown, 'figure', { name: 'The CI step' })).toBe(false)
})

test('the browser build, which can’t record, says the step comes with the app', async () => {
  const team = await forecastingForTest({ costing: true })
  const reply = await route({ method: 'GET', path: PAGE }, team)
  if (reply.kind !== 'html') throw new Error(`no page: ${reply.kind}`)

  expect(text(step(render(reply.html)))).toContain('The CI step comes with the Forecaster app on your computer.')
})

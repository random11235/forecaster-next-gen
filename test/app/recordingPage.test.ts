import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { route } from '../../src/app/routes.js'
import { launchRecording, type RecordingTeam } from '../../src/app/recordingSwitch.js'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'
import { forecastingForTest } from '../forecast/forecastingForTest.js'
import { assistantLine } from '../recording/recordingForTest.js'
import { openPage } from './browserPage.js'
import { all, allByRole, byRole, hasRole, render, text } from './dom.js'
import { PLATFORM } from './recordingPlatform.js'

// The Recording usage page as a whole (#621): short, with what isn't needed at once closed; its dialogs by keyboard,
// its script running; a refused token brought back to its field; and what it says of privacy and Jira.

const PAGE = '/agent-setups/recording-usage'
const PAT = 'github_pat_11AAAAAAA0abcdefghijklmnopqrstuvwxyz'
const TEAM: RecordingTeam = { id: 'team-1', tracker: 'github', repo: 'acme/shop' }

let dir = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'forecaster-page-'))
  mkdirSync(join(dir, 'app'))
  mkdirSync(join(dir, 'claude', 'projects', 'repo'), { recursive: true })
  for (const file of ['sessionEndHook.js', 'keyring.node', 'ciRecorder.js']) writeFileSync(join(dir, 'app', file), file)
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const settingsPath = () => join(dir, 'claude', 'settings.json')

interface Launch {
  teams?: RecordingTeam[]
  jira?: boolean
  /** The tracker's answer to a post. */
  status?: number
}

/** The app's requests, on a switch launched in the temp folder; and what it posted to the tracker. */
async function launched({ teams = [TEAM], jira = false, status = 201 }: Launch = {}) {
  const sent: string[] = []
  const recording = await launchRecording({
    dataFolder: join(dir, 'data'),
    env: { CLAUDE_CONFIG_DIR: join(dir, 'claude') },
    home: join(dir, 'home'),
    platform: PLATFORM,
    node: process.execPath,
    sources: { script: join(dir, 'app', 'sessionEndHook.js'), addon: join(dir, 'app', 'keyring.node') },
    teams: () => teams,
    jiraConnected: () => jira,
    keychain: memoryKeychain(),
    connectionToken: async () => undefined,
    clock: { now: () => '2026-12-20T09:00:00.000Z' },
    ciRecorder: { file: join(dir, 'app', 'ciRecorder.js'), repo: 'acme/forecaster', version: '5.3.0' },
    transport: async (url) => {
      sent.push(url)
      return new Response('{"message":"Gone"}', { status })
    },
  })
  const forecasting = await forecastingForTest({ costing: true })
  const answer = (request: Parameters<typeof route>[0]) => route(request, forecasting, undefined, recording)
  const get = async (path = PAGE) => shown(await answer({ method: 'GET', path }))
  const post = (path: string, form: Record<string, string> = {}) => answer({ method: 'POST', path: `${PAGE}/${path}`, form: new URLSearchParams(form) })
  return { sent, answer, get, post, open: (path = PAGE) => openPage({ answer }, path) }
}

function shown(reply: Awaited<ReturnType<typeof route>>) {
  if (reply.kind !== 'html') throw new Error(`no page: ${reply.kind}`)
  return render(reply.html)
}

const postStep = (page: ReturnType<typeof render>) => byRole(page, 'region', { name: 'Post to your tickets' })
const more = (page: ReturnType<typeof render>) => page.querySelector('.recording-more')?.textContent ?? ''

/** A past session with one response on acme/shop#214, which turning recording on sweeps up. */
function session(n: number): void {
  const repo = join(dir, 'repo')
  mkdirSync(repo, { recursive: true })
  execFileSync('git', ['init', '-q'], { cwd: repo })
  execFileSync('git', ['config', 'remote.origin.url', 'https://github.com/acme/shop.git'], { cwd: repo })
  const line = JSON.parse(assistantLine({ gitBranch: '214-checkout', requestId: `req_${n}`, cwd: repo })) as { message: { id: string } }
  line.message.id = `msg_${n}`
  writeFileSync(join(dir, 'claude', 'projects', 'repo', `00000000-0000-4000-8000-00000000000${n}.jsonl`), `${JSON.stringify(line)}\n`)
}

describe('short', () => {
  test('off: whether it’s on, with one button, and no token asked for yet; the rest closed, in order', async () => {
    const page = await (await launched()).get()

    expect(all(byRole(page, 'main'), 'h2').map(text)).toEqual(['Record on this computer', 'Post to your tickets'])
    expect(hasRole(page, 'link', { name: 'Turn on recording' })).toBe(true)
    expect(page.querySelector('input[name="token"]')).toBeNull()
    expect(all(page, '.recording-more > details > summary').map(text)).toEqual([
      'How it works and what it keeps',
      'What the recording token can do',
      'Write CI runs’ usage to their tickets',
      'Other ways to record',
    ])
    expect(page.querySelector('main details[open]')).toBeNull()
  })

  test('Agent setups has the button at the top, with no setup added, opening the dialog', async () => {
    const page = await (await launched()).get('/agent-setups')

    expect(byRole(byRole(page, 'main'), 'link', { name: 'Turn on recording' }).getAttribute('href')).toBe(`${PAGE}?dialog=turn-on`)
  })

  test('a folder the app can’t write: one alert, and no token asked for', async () => {
    writeFileSync(join(dir, 'data'), 'a file, not a folder')
    const page = await (await launched()).get()

    expect(allByRole(page, 'alert')).toHaveLength(1)
    expect(hasRole(page, 'region', { name: 'Post to your tickets' })).toBe(false)
  })
})

describe('the Turn on recording dialog, by keyboard', () => {
  test('modal, its heading focused, the address back to the page’s own; Escape or Cancel returns to the link', async () => {
    const page = await (await launched()).open(`${PAGE}?dialog=turn-on`)
    const dialog = page.find('dialog', page.window.HTMLDialogElement)
    const { document } = page

    expect(dialog.open).toBe(true)
    expect(document.activeElement?.id).toBe('turn-on-heading')
    expect(page.window.location.search).toBe('')
    page.find('dialog a', page.window.HTMLAnchorElement).click()

    expect(dialog.open).toBe(false)
    expect(document.activeElement?.textContent).toBe('Turn on recording')
    expect(page.requests).toEqual([])
    await page.close()
  })

  test('Copy writes the text to the clipboard, says so, then reads Copy again', async () => {
    const page = await (await launched()).open()
    const figure = page.find('figure[aria-label="The CI step"]', page.window.HTMLElement)
    figure.querySelector('button')?.click()
    await page.until('Copied', () => figure.querySelector('button')?.textContent === 'Copied')
    await page.settled()

    expect(await page.window.navigator.clipboard.readText()).toBe(figure.querySelector('code')?.textContent)
    expect(figure.querySelector('button')?.textContent).toBe('Copy')
    await page.close()
  })

  test.each([
    ['turn-on', 'Recording is on.'],
    ['stop', 'Recording is off.'],
    ['dismiss', 'Recording is on.'],
    ['token', 'Post to your tickets'],
    ['post-now', 'Post to your tickets'],
    ['post-again', 'Post to your tickets'],
    ['remove', 'Post to your tickets'],
  ])('after %s, “%s” is focused, where its outcome shows, and the address is the page’s own', async (path, said) => {
    const app = await launched()
    await app.post('turn-on')
    const reply = await app.post(path, { team: TEAM.id, token: PAT })
    if (reply.kind !== 'redirect') throw new Error('no redirect')
    const page = await app.open(reply.location)

    expect(page.document.activeElement?.textContent.trim().startsWith(said)).toBe(true)
    expect(page.window.location.search).toBe('')
    await page.close()
  })
})

test('settings that aren’t valid JSON: said once, focused, and nothing changed', async () => {
  writeFileSync(settingsPath(), '{ "theme": }')
  const { post } = await launched()

  const page = shown(await post('turn-on'))

  expect(page.body.textContent?.split('isn’t valid JSON').length).toBe(2)
  expect(byRole(page, 'alert').hasAttribute('autofocus')).toBe(true)
  expect(readFileSync(settingsPath(), 'utf8')).toBe('{ "theme": }')
})

describe('the recording token', () => {
  test('refused: its field is focused, marked invalid and described by why', async () => {
    const { post } = await launched()
    await post('turn-on')

    const step = postStep(shown(await post('token', { team: TEAM.id, token: 'ghp_classic' })))
    const field = step.querySelector('input[name="token"]')

    expect(field?.getAttribute('aria-invalid')).toBe('true')
    expect(field?.hasAttribute('autofocus')).toBe(true)
    expect(field?.getAttribute('aria-describedby')).toBe(byRole(step, 'alert').id)
  })

  test('saved: what waits is posted at once', async () => {
    session(1)
    const { post, get, sent } = await launched()
    await post('turn-on')

    await post('token', { team: TEAM.id, token: PAT })

    expect(sent).toEqual(['https://api.github.com/repos/acme/shop/issues/214/comments'])
    expect(text(postStep(await get()))).toContain('Every ticket’s usage is posted. Last posted 20 Dec 2026, 09:00 UTC.')
  })

  test('saved, though posting fails: back to the page, the token kept', async () => {
    session(1)
    const { post, sent } = await launched()
    await post('turn-on')
    const queue = join(dir, 'data', 'recording', 'ledger', 'queue')
    renameSync(queue, `${queue}-kept`)
    writeFileSync(queue, 'a file, not a folder')

    expect(await post('token', { team: TEAM.id, token: PAT })).toEqual({ kind: 'redirect', location: `${PAGE}?focus=posting` })
    expect(sent).toEqual([])
    rmSync(queue)
    renameSync(`${queue}-kept`, queue)
    await post('post-now')
    expect(sent).toHaveLength(1)
  })

  test('two comments one ticket refused are told apart', async () => {
    session(1)
    session(2)
    const { post, get } = await launched({ status: 410 })
    await post('turn-on')
    await post('token', { team: TEAM.id, token: PAT })

    const refused = text(postStep(await get()))
    expect(refused).toContain('acme/shop#214 (1 of 2) answered 410')
    expect(refused).toContain('acme/shop#214 (2 of 2) answered 410')
  })
})

test('what it keeps is said as it is: no branch name, but each transcript’s path', async () => {
  const said = more(await (await launched()).get())

  expect(said).toContain('The ledger never keeps what you typed, what Claude wrote or your branch’s name. A file beside it keeps each transcript’s path')
  expect(said).not.toContain('nor your paths')
})

test('what Stop recording leaves is said: the recording token, and usage still posted at each start', async () => {
  expect(more(await (await launched()).get())).toContain(
    'If you saved a recording token, it stays saved, and Forecaster tries to post the usage already recorded each time it starts.',
  )
})

test.each([
  ['alone', [], false],
  ['beside a GitHub team', [TEAM], true],
])('a Jira team, %s: recording against Jira tickets isn’t available yet, and nothing asks to connect a tracker', async (_, teams, field) => {
  const { get, post } = await launched({ teams, jira: true })
  await post('turn-on')
  const step = postStep(await get())

  expect(text(step)).toContain('Forecaster can’t record against Jira tickets yet. It still records their usage on this computer, with no ticket.')
  expect(text(step)).not.toContain('Inputs screen')
  expect(step.querySelector('input[name="token"]') !== null).toBe(field)
})

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from 'vitest'
import { assistantLine } from '../recording/recordingForTest.js'
import { appFolder, claudeFolder, printedUrl, runEntry } from './builtApp.js'
import { byRole, render, text } from './dom.js'
import { post, redirectedTo } from './forms.js'

// Recording as the built entry point wires it (spec #489), in demo mode, where every token is held in memory: demo mode
// posts to no tracker, and the connection's own token is told apart from a recording token. The app runs with its `fetch`
// replaced by one that notes where it was asked to go and reaches nothing, so no fault here can post to a real tracker.

const PAGE = '/agent-setups/recording-usage'
const CONNECTION_TOKEN = 'github_pat_11CONNECTION0abcdefghijklmnopqrstuv'
const PAT = 'github_pat_11AAAAAAA0abcdefghijklmnopqrstuvwxyz'

const fetchedFile = () => join(appFolder(), 'fetched.txt')
/** Where the app's `fetch` was asked to go on GitHub. */
const fetchedFromGitHub = () =>
  (existsSync(fetchedFile()) ? readFileSync(fetchedFile(), 'utf8').split('\n') : []).filter((url) => url.includes('api.github.com'))

/** The app in demo mode, connected to shop-team/shop, a past session on its #214 in Claude Code's folder, and recording turned on. */
async function launched() {
  const preload = join(appFolder(), 'noFetch.mjs')
  writeFileSync(
    preload,
    `import { appendFileSync } from 'node:fs'
globalThis.fetch = async (to) => {
  appendFileSync(${JSON.stringify(fetchedFile())}, String(to?.url ?? to) + '\\n')
  throw new TypeError('fetch failed')
}
`,
  )
  pastSessionOn214()
  const url = await printedUrl(runEntry({ PORT: '0', FORECASTER_DEMO: '1', NODE_OPTIONS: `--import ${pathToFileURL(preload).href}` }))
  await post({ url }, '/inputs/connect', { tracker: 'github', repo: 'shop-team/shop', token: CONNECTION_TOKEN })
  expect(redirectedTo(await post({ url }, `${PAGE}/turn-on`, {}))).toBe(`${PAGE}?focus=status`)
  const step = (html: string) => byRole(render(html), 'region', { name: 'Post to your tickets' })
  const postStep = async () => step(await (await fetch(new URL(PAGE, url))).text())
  const team = (await postStep()).querySelector('input[name="team"]')?.getAttribute('value') ?? ''
  return { postStep, step, save: (token: string) => post({ url }, `${PAGE}/token`, { team, token }) }
}

/** A session that ended today on a branch of shop-team/shop's #214, as Claude Code keeps it. */
function pastSessionOn214(): void {
  const repo = join(appFolder(), 'repo')
  mkdirSync(repo)
  execFileSync('git', ['init', '-q'], { cwd: repo })
  execFileSync('git', ['config', 'remote.origin.url', 'https://github.com/shop-team/shop.git'], { cwd: repo })
  const sessions = join(claudeFolder(), 'projects', 'repo')
  mkdirSync(sessions, { recursive: true })
  const line = assistantLine({ cwd: repo, timestamp: new Date().toISOString() })
  writeFileSync(join(sessions, '00000000-0000-4000-8000-000000000001.jsonl'), `${line}\n`)
}

test('demo mode: a usage comment is posted as the page says, and no tracker is asked for anything', async () => {
  const { save, postStep } = await launched()
  expect(text(await postStep())).toContain('1 usage comment is waiting to post.')

  expect(redirectedTo(await save(PAT))).toBe(`${PAGE}?focus=posting`)

  expect(text(await postStep())).toContain('Every ticket’s usage is posted.')
  expect(fetchedFromGitHub()).toEqual([])
}, 30_000)

test('the token the connection was made with is refused as a recording token', async () => {
  const { save, step, postStep } = await launched()

  const refused = await save(CONNECTION_TOKEN)

  expect(refused.status).toBe(400)
  expect(text(byRole(step(await refused.text()), 'alert'))).toContain('It’s the token your connection uses')
  expect(text(await postStep())).not.toContain('is saved')
}, 30_000)

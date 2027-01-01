import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { afterEach, beforeAll, describe, expect, test } from 'vitest'
import type { CannedFixture } from '../../src/connectors/canned.js'
import { CHECKOUT, finishedOn, open } from '../trackerScenario.js'
import { openAppCosting } from '../../src/app/costing.js'
import { openWebApp } from '../../src/app/webApp.js'
import { workerHeaders } from '../../src/app/contentSecurity.js'
import { openWebStorage } from '../../src/storage/webStorage.js'
import { appInProcess, connectAndPick, type AppInProcess } from './appInProcess.js'

// The Worker's files, as the web build writes them (#541): dist/worker/index.html, the page it serves at `/`, and
// dist/worker/_headers, the headers Cloudflare serves it with. test/buildOnce.ts runs `npm run build:web` first.

const built = (file: string): string => readFileSync(new URL(`../../dist/${file}`, import.meta.url), 'utf8')

/** The `/*` rule of `_headers`, by header name. */
let headers: Record<string, string>
/** The Content-Security-Policy's directives, by name, each its list of sources. */
let csp: Record<string, string[]>

beforeAll(() => {
  const [rule, ...lines] = workerHeaders(built('worker/index.html')).trim().split('\n')
  expect(rule).toBe('/*')
  headers = Object.fromEntries(
    lines.map(
      (line) =>
        line
          .trim()
          .split(/: (.*)/s)
          .slice(0, 2) as [string, string],
    ),
  )
  csp = Object.fromEntries(
    headers['Content-Security-Policy']!.split('; ')
      .map((directive) => directive.split(' '))
      .map(([name = '', ...sources]) => [name, sources]),
  )
})

/** The CSP source that allows an inline script or style holding exactly `code`. */
const hashOf = (code: string): string => `'sha256-${createHash('sha256').update(code, 'utf8').digest('base64')}'`

/** The text inside each `<tag>` of `page`; a style's outside the scripts, whose templates hold `<style>` tags of their own. */
function inline(page: string, tag: 'script' | 'style'): string[] {
  const outside = tag === 'style' ? page.replace(/<script>[^]*?<\/script>/g, '') : page
  return [...outside.matchAll(new RegExp(`<${tag}(?: [^>]*)?>([^]*?)</${tag}>`, 'g'))].map((match) => match[1]!)
}

/** The inline scripts and styles of `pages` that the CSP doesn't hash. */
const unhashed = (pages: string[]): string[] =>
  pages.flatMap((page) => [
    ...inline(page, 'script').filter((code) => !csp['script-src']!.includes(hashOf(code))),
    ...inline(page, 'style').filter((code) => !csp['style-src']!.includes(hashOf(code))),
  ])

describe('the Worker’s assets', () => {
  test('serve the web build’s page at /, with the headers the app gives it', () => {
    expect(built('worker/index.html')).toBe(built('web/forecaster.html'))
    expect(built('worker/_headers')).toBe(workerHeaders(built('worker/index.html')))
  })

  test('serve it with a CSP that allows nothing but its own inline code, data: fonts and icon, and no sniffing', () => {
    const { 'script-src': scripts, 'style-src': styles, ...rest } = csp
    expect(rest).toEqual({
      'default-src': ["'none'"],
      'style-src-attr': ["'unsafe-inline'"],
      'img-src': ['data:'],
      'font-src': ['data:'],
      'connect-src': ["'self'", 'https://models.dev/api.json'],
      'form-action': ["'self'", 'https://github.com'],
      'frame-ancestors': ["'none'"],
      'base-uri': ["'none'"],
    })
    for (const sources of [scripts, styles]) for (const source of sources ?? []) expect(source).toMatch(/^'sha256-[A-Za-z0-9+/]{43}='$/)
    expect(headers['X-Content-Type-Options']).toBe('nosniff')
  })

  // Not no-referrer: under it a browser sends `Origin: null` on the page's own POSTs, which the backend refuses (#578).
  test('serve it sending no referrer to other sites, and its own Origin on its own POSTs', () => {
    expect(headers['Referrer-Policy']).toBe('same-origin')
  })

  test('are what wrangler.toml deploys, on workers.dev, with preview URLs off (#538)', () => {
    const config = readFileSync(new URL('../../wrangler.toml', import.meta.url), 'utf8')

    expect(config).toMatch(/^\[assets\]\ndirectory = "dist\/worker"$/m)
    expect(config).toMatch(/^workers_dev = true$/m)
    expect(config).toMatch(/^preview_urls = false$/m)
  })

  test('fit Cloudflare’s limit of 2,000 characters a line of _headers', () => {
    for (const line of built('worker/_headers').split('\n')) expect(line.length).toBeLessThanOrEqual(2000)
  })

  test('hash every script and style in the page, its own bundle included', () => {
    expect(unhashed([built('worker/index.html')])).toEqual([])
  })
})

describe('the CSP’s hashes cover every script and style the screens render', () => {
  const FIXTURE: CannedFixture = {
    milestoneChoices: [{ kind: 'milestone', choices: [CHECKOUT], pastLimit: false }],
    reads: { [CHECKOUT.query]: { tickets: [...open(7), ...finishedOn('f', '2026-11-03', 6)], incomplete: false } },
  }
  let app: AppInProcess | undefined
  afterEach(() => app?.close())

  test('on each screen of the web build, empty, then with a forecast, and with it costed', async () => {
    const storage = openWebStorage(undefined)
    const clock = { now: () => '2099-11-02T09:00:00Z', timeZone: 'UTC' }
    const costing = openAppCosting(storage, () => Promise.reject(new Error('No prices here.')), clock)
    const web = openWebApp({ storage, clock, ...(costing && { costing }) })
    const show = async (method: 'GET' | 'POST', path: string, form = ''): Promise<string> =>
      (await web.show({ method, path, form: new URLSearchParams(form) })).html
    const empty = await Promise.all(
      ['/', '/inputs', '/privacy', '/how-it-works', '/agent-setups', '/agent-setups/recording-usage'].map((path) => show('GET', path)),
    )

    await show('POST', '/inputs/milestone', 'name=Launch&startDate=2099-11-02&ticketsRemaining=30')
    const forecast = await show('POST', '/inputs/pace', 'low=5&high=10')
    // costed, the forecast's Cost section holds its split and its style (#704)
    const usage = ['input', 'output', 'cacheWrite', 'cacheRead'].map((kind) => `${kind}-low=1000000&${kind}-high=1000000`).join('&')
    await show('POST', '/agent-setups/add', 'harness=claudeCode&effort=medium&provider=anthropic&model=claude-opus-5-5')
    await show('POST', '/agent-setups/usage', `setup=1&${usage}`)
    await show('POST', '/agent-setups/prices', 'setup=1&input=5&output=25&cacheWrite=6.25&cacheRead=0.5')
    await show('POST', '/agent-setups/cost-with', 'setup=1')
    const costed = await show('GET', '/')

    expect(costed).toContain('class="split"')
    expect(unhashed([...empty, forecast, costed])).toEqual([])
  })

  test('through setup’s steps, which the local server shows', async () => {
    app = appInProcess(FIXTURE)
    await app.post('/inputs/connect', { tracker: 'github', repo: 'shop-team/shop', token: 'token' })
    const atMilestone = await app.page('/inputs')
    await connectAndPick(app)

    expect(unhashed([atMilestone, await app.page('/inputs?step=comparableWork'), await app.page('/inputs?step=check')])).toEqual([])
  })
})

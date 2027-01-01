// The browser check: drives each build of the app in Chrome as the EM would, with agent-browser
// (docs/agents/browser.md), and fails unless it opens empty, takes a milestone and pace on its Inputs screen, and then
// shows their forecast, with no error in the page. It checks the local app, on a free port with a throwaway data
// file, and the web build's one file, whose bugs only a browser running its script can see (#280).
// Then the movement check (movement/check.ts, spec #641) walks both builds again, failing on anything on the screen that
// moves with no listed cause, and writes its report to reports/browser/movement.txt.
// Run with `npm run check:browser`, which builds both first; CI runs it in a job of its own. A failed check leaves a
// screenshot of the page it failed on in reports/browser/.
import type { ChildProcess } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { agentBrowser, startApp, stopApp } from './localApp.ts'
import { checkMovement } from './movement/check.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const scratch = mkdtempSync(join(tmpdir(), 'forecaster-browser-'))
const screenshots = join(root, 'reports', 'browser')
/** A session of its own: a fresh browser profile, and a dev's own agent-browser session left alone. */
const session = `forecaster-check-${process.pid}`

/** Runs one agent-browser command in this check's session. */
function browser(...args: string[]): string {
  return agentBrowser(session, ...args)
}

/**
 * Types `value` into the field labelled `label`, once the page has settled. Moving into the field leaves the one before
 * it, whose save swaps the Inputs sections in when its reply lands. A swap landing while `find … fill` runs, between
 * finding the field and typing, replaced the field found: the fill failed with "Element not found", or typed into the
 * field the swap gave the focus back to, the one before (#684). Network idle waits for the replies of the saves made so
 * far; the web build answers its saves in the page, with no network, far quicker than the wait, which takes over a
 * second even with nothing on its way.
 */
function fill(label: string, value: string): void {
  browser('wait', '--load', 'networkidle')
  browser('find', 'label', label, 'fill', value, '--exact')
}

/**
 * The milestone and pace typed on Inputs, and what the forecast screen must then say: both builds have a costing, and
 * no setup is costed, so the Cost section has no figure in its heading (#705): the check stops at the heading, "Cost"
 * alone on its line, and leaves the line under it, on what Cost needs, to the component test.
 */
const TYPED = { name: 'Launch', ticketsRemaining: '30', low: '5', high: '10' }
const SHOWN = [`${TYPED.name} · ${TYPED.ticketsRemaining} tickets remaining`, /85% confident of finishing by \d{1,2} \w{3} \d{4}/, /^Cost$/m] as const

/** The errors the page's script has thrown since the last `errors --clear`, each with its stack. */
function pageErrors(): string[] {
  const printed = browser('errors', '--json')
  const parsed: unknown = JSON.parse(printed)
  const errors = typeof parsed === 'object' && parsed !== null && 'data' in parsed ? errorsOf(parsed.data) : undefined
  if (!errors) throw new Error(`agent-browser errors --json printed no list of errors:\n${printed}`)
  return errors
}

/** The text of each error in `errors --json`'s `data`, `{ errors: { text }[] }`, or nothing when it isn't that shape. */
function errorsOf(data: unknown): string[] | undefined {
  if (typeof data !== 'object' || data === null || !('errors' in data) || !Array.isArray(data.errors)) return undefined
  const texts = data.errors.map((error: unknown) =>
    typeof error === 'object' && error !== null && 'text' in error && typeof error.text === 'string' ? error.text : undefined,
  )
  return texts.every((text) => text !== undefined) ? texts : undefined
}

/** The builds the check drives: each one's name in what it prints, and its screenshot's file. */
const BUILDS = { localApp: 'local app', webBuild: 'web build' } as const
type Build = keyof typeof BUILDS

/** Checks one build, opened at `home`, the Milestone forecast screen. */
function check(build: Build, home: string): void {
  const name = BUILDS[build]
  const started = Date.now()
  try {
    browser('open', home)
    browser('wait', '--text', 'No milestone defined yet')
    browser('errors', '--clear')

    browser('find', 'role', 'link', 'click', '--name', 'Inputs', '--exact')
    browser('wait', '--text', 'start date, and tickets remaining')
    fill('Name', TYPED.name)
    fill('Tickets remaining', TYPED.ticketsRemaining)
    fill('Low', TYPED.low)
    fill('High', TYPED.high)
    // Inputs saves a field as it changes or loses focus: the last one saves on leaving it
    browser('press', 'Tab')
    browser('wait', '--load', 'networkidle')

    browser('find', 'role', 'link', 'click', '--name', 'Milestone forecast', '--exact')
    browser('wait', '--text', 'confident of finishing by')
    const text = browser('get', 'text', 'main')
    for (const expected of SHOWN) {
      const shown = typeof expected === 'string' ? text.includes(expected) : expected.test(text)
      if (!shown) throw new Error(`The forecast screen doesn't show ${String(expected)}. It shows:\n${text}`)
    }

    const errors = pageErrors()
    if (errors.length > 0) throw new Error(`The page has errors:\n${errors.join('\n')}`)
  } catch (error) {
    // a step that timed out waiting often did so because the page's script threw: say what it threw
    try {
      const errors = pageErrors()
      if (errors.length > 0) console.error(`The ${name}'s page errors:\n${errors.join('\n')}`)
    } catch {
      // the check's own failure is the one to report
    }
    mkdirSync(screenshots, { recursive: true })
    const screenshot = join(screenshots, `${build}.png`)
    try {
      browser('screenshot', screenshot)
      console.error(`The page it failed on: ${screenshot}`)
    } catch {
      // the check's own failure is the one to report
    }
    throw new Error(`The ${name} failed the browser check.`, { cause: error })
  }
  console.log(`✓ ${name}: typed a milestone and pace, shown their forecast, no page errors (${Date.now() - started} ms)`)
}

let app: ChildProcess | undefined
// a screenshot left by an earlier run would pass for this one's
rmSync(screenshots, { recursive: true, force: true })
try {
  const started = await startApp(join(scratch, 'forecaster.db'))
  app = started.app
  check('localApp', started.url)
  const webPage = pathToFileURL(join(root, 'dist', 'web', 'forecaster.html')).href
  check('webBuild', webPage)
  await checkMovement({ scratch, reports: screenshots, webPage: join(root, 'dist', 'worker', 'index.html') })
} finally {
  try {
    browser('close')
  } catch {
    // a browser that never opened has nothing to close
  }
  if (app) await stopApp(app)
  rmSync(scratch, { recursive: true, force: true })
}

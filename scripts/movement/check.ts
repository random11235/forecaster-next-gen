// The movement check (spec #641), part of the browser check: proves the recorder on pages whose moves are known, then
// walks the actions (actions.ts) on the local app and the web build, each from empty, at each width, and judges what
// moved against the intended moves (movers.ts). The local app runs in demo mode, on its canned tracker, and the web
// build's page is served with a canned backend (webBackend.ts), so the find boxes' searches get canned answers: no
// tracker, token or real data.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { startApp, stopApp } from '../localApp.ts'
import { ACTIONS } from './actions.ts'
import type { Build } from './drive.ts'
import { judge, type Walked } from './judge.ts'
import { INTENDED_MOVES } from './movers.ts'
import { movesIn } from './moves.ts'
import { openPage } from './page.ts'
import { PROOF_NAMES, proveRecorder } from './proof.ts'
import { serveWebPage } from './webBackend.ts'

/** The window's widths, as #641 measured them, and its height, short enough that Capacity is below the fold. */
const WIDTHS = [1280, 800] as const
const HEIGHT = 500

/** Where the movement check starts its pages, and writes what it found (`reports`). */
export interface Places {
  scratch: string
  reports: string
  /** The web build's page as the Worker serves it, dist/worker/index.html. */
  webPage: string
}

/** Walks the actions on `build` at `width`, from empty, returning what each moved. */
async function walk(build: Build, width: number, { scratch, reports, webPage }: Places): Promise<Walked[]> {
  const app = build === 'localApp' ? await startApp(join(scratch, `movement-${width}.db`), { FORECASTER_DEMO: '1' }) : undefined
  const served = app ? undefined : await serveWebPage(webPage)
  const page = openPage(`forecaster-movement-${build}-${width}-${process.pid}`, scratch, width, HEIGHT)
  const walked: Walked[] = []
  try {
    page.run('open', app?.url ?? served?.url ?? '')
    page.run('wait', '--text', 'No milestone defined yet')
    for (const action of ACTIONS.filter(({ builds }) => builds.includes(build))) {
      try {
        action.prepare(page)
        walked.push({ run: { build, width }, action: action.name, moves: movesIn(page.record(() => action.act(page))) })
        action.landed?.(page)
      } catch (error) {
        const screenshot = join(reports, `movement-${build}-${width}.png`)
        try {
          mkdirSync(reports, { recursive: true })
          page.run('screenshot', screenshot)
        } catch {
          // the walk's own failure is the one to report
        }
        throw new Error(`The movement check couldn't walk "${action.name}" on the ${build} at ${width} px: the page is in ${screenshot}.`, {
          cause: error,
        })
      }
    }
  } finally {
    page.close()
    if (app) await stopApp(app.app)
    await served?.close()
  }
  return walked
}

/** Runs the movement check, printing its report, and throwing with each failure if any. */
export async function checkMovement(places: Places): Promise<void> {
  const started = Date.now()
  const proving = openPage(`forecaster-movement-proof-${process.pid}`, places.scratch, WIDTHS[0], HEIGHT)
  try {
    proveRecorder(proving, places.scratch)
  } finally {
    proving.close()
  }
  console.log(`✓ the movement recorder: right on each page with a known answer (${PROOF_NAMES.join(', ')})`)

  const walked: Walked[] = []
  for (const build of ['localApp', 'webBuild'] as const) for (const width of WIDTHS) walked.push(...(await walk(build, width, places)))
  const { failures, lines } = judge(walked, INTENDED_MOVES)
  const report = [...lines, '', failures.length === 0 ? 'No unlisted moves.' : `Failures:\n${failures.join('\n')}`].join('\n')
  mkdirSync(places.reports, { recursive: true })
  writeFileSync(join(places.reports, 'movement.txt'), `${report}\n`)
  console.log(report)
  if (failures.length > 0) throw new Error(`The movement check failed:\n${failures.join('\n')}`)
  console.log(`✓ movement: nothing moves but the intended moves (${Date.now() - started} ms)`)
}

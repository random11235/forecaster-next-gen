// Turns a UI prototype into a Design canvas people can comment on: each variant in each state as an artboard, one row
// per variant (scripts/canvasArtboards.ts). Run as `npm run prototype:canvas -- <folder>`, which builds the app first.
// `<folder>/prototype.json` names the route, variants and states (a CanvasConfig); the canvas's files are written
// under `<folder>/project/`, its own paths, and a `project/canvas.json` already there is laid out again, not replaced.
// It starts the app in demo mode on a throwaway data file, fetches each board's page with `canvas=1`, and measures
// every page's height in one browser call. It writes only the files whose content changed, and prints them as
// publish_files' `files` list.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { boardsOf, layOut, pageUrl, toArtboard, WIDTH, type CanvasConfig, type CanvasIndex } from './canvasArtboards.ts'
import { agentBrowser, startApp, stopApp } from './localApp.ts'

const folder = process.argv[2]
if (!folder) throw new Error('Usage: npm run prototype:canvas -- <folder holding prototype.json>')
const root = resolve(folder)
const config = JSON.parse(readFileSync(join(root, 'prototype.json'), 'utf8')) as CanvasConfig
for (const key of ['title', 'route', 'variants', 'states'] as const) {
  if (!config[key]) throw new Error(`prototype.json has no ${key}`)
}
const project = join(root, 'project')
mkdirSync(project, { recursive: true })
const boards = boardsOf(config)
const scratch = mkdtempSync(join(tmpdir(), 'forecaster-canvas-'))
const session = `forecaster-canvas-${process.pid}`

/** Each board's page height at the boards' width, in one browser call: each page loads in a frame of the app's home. */
function heights(home: string, urls: Record<string, string>): Record<string, number> {
  agentBrowser(session, 'open', home)
  const printed = agentBrowser(
    session,
    'eval',
    `(async () => { const out = {}; for (const [file, src] of Object.entries(${JSON.stringify(urls)})) {
      const frame = document.createElement('iframe')
      frame.style.cssText = 'position:absolute;left:0;top:0;width:${WIDTH}px;height:900px;border:0'
      document.body.append(frame)
      await new Promise((loaded) => { frame.onload = loaded; frame.src = src })
      await frame.contentDocument.fonts.ready
      out[file] = frame.contentDocument.documentElement.scrollHeight
      frame.remove()
    } return JSON.stringify(out) })()`,
  )
  // eval prints the returned string as JSON, so the heights come back JSON in JSON
  return JSON.parse(JSON.parse(printed.trim()) as string) as Record<string, number>
}

/** Writes `content` to the canvas path `path` if it differs, and says whether it did. */
function write(path: string, content: string): boolean {
  const file = join(root, path)
  if (existsSync(file) && readFileSync(file, 'utf8') === content) return false
  writeFileSync(file, content)
  return true
}

let app: Awaited<ReturnType<typeof startApp>>['app'] | undefined
try {
  const started = await startApp(join(scratch, 'forecaster.db'), { FORECASTER_DEMO: '1' })
  app = started.app
  const urls = Object.fromEntries(boards.map((board) => [board.file, pageUrl(started.url, config.route, board)]))
  const pages = await Promise.all(
    boards.map(async (board) => {
      const response = await fetch(urls[board.file]!)
      if (!response.ok) throw new Error(`${urls[board.file]} answered ${response.status}`)
      return response.text()
    }),
  )
  const measured = heights(started.url, urls)
  const changed = boards
    .filter((board, index) => write(`project/${board.file}`, toArtboard(pages[index]!, board, boards, measured[board.file]!)))
    .map((board) => `project/${board.file}`)

  const indexFile = join(project, 'canvas.json')
  const existing = existsSync(indexFile) ? (JSON.parse(readFileSync(indexFile, 'utf8')) as CanvasIndex) : undefined
  const index = layOut(existing, config, boards, measured, new Date().toISOString().replace(/\.\d+Z$/, 'Z'))
  if (write('project/canvas.json', `${JSON.stringify(index, null, 1)}\n`)) changed.push('project/canvas.json')

  console.log(
    JSON.stringify(
      changed.map((path) => ({ as: path, path: join(root, path) })),
      null,
      1,
    ),
  )
  console.error(changed.length === 0 ? 'Nothing changed.' : `${changed.length} of ${boards.length + 1} files changed.`)
} finally {
  try {
    agentBrowser(session, 'close')
  } catch {
    // a browser that never opened has nothing to close
  }
  if (app) await stopApp(app)
  rmSync(scratch, { recursive: true, force: true })
}

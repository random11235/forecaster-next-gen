import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach } from 'vitest'

// The app started the way `npm start` does, for the tests of the built app: the built entry point, which
// test/buildOnce.ts builds before any test file, stopped after each test and its folder removed.
const root = fileURLToPath(new URL('../..', import.meta.url))
const entry = 'dist/app/main.js'

let child: ChildProcess | undefined
let dir: string | undefined

afterEach(async () => {
  if (child && child.exitCode === null && child.signalCode === null) {
    const exited = once(child, 'exit')
    child.kill('SIGTERM')
    await exited
  }
  child = undefined
  if (dir) rmSync(dir, { recursive: true, force: true })
  dir = undefined
})

/** This test's fresh folder, holding the app's data and, so it never reads the developer's own, its home and Claude Code's folder. */
export const appFolder = (): string => (dir ??= mkdtempSync(join(tmpdir(), 'forecaster-')))

/** Claude Code's folder, as the app is told of it. */
export const claudeFolder = (): string => join(appFolder(), 'claude')

/** Runs the built entry point with the browser opener suppressed and its data in this test's folder. */
export function runEntry(env: Record<string, string>): ChildProcess {
  const home = join(appFolder(), 'home')
  child = spawn(process.execPath, [entry], {
    cwd: root,
    env: {
      ...process.env,
      FORECASTER_NO_BROWSER: '1',
      FORECASTER_DATA_FILE: join(appFolder(), 'data', 'forecaster.db'),
      HOME: home,
      USERPROFILE: home,
      LOCALAPPDATA: join(home, 'local'),
      CLAUDE_CONFIG_DIR: claudeFolder(),
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  return child
}

/** Resolves with the URL the app prints once it is listening. */
export function printedUrl(app: ChildProcess): Promise<string> {
  return new Promise((resolve, reject) => {
    let output = ''
    app.stdout?.on('data', (chunk: Buffer) => {
      output += chunk.toString()
      const match = output.match(/http:\/\/\S+\//)
      if (match) resolve(match[0])
    })
    app.once('exit', (code) => reject(new Error(`app exited with ${code} before printing its URL`)))
  })
}

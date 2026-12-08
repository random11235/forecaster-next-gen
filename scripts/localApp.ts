// The built local app (dist/app/main.js) on a free port, and agent-browser (docs/agents/browser.md) to drive it, for a
// script that checks or shows the app: the browser check, and the prototype canvas. Run `npm run build` first.
import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))

/** A running app, and the URL it printed. */
export interface LocalApp {
  app: ChildProcess
  url: string
}

/**
 * Starts the built app on a free port, on the data file `dataFile`, without opening a browser, and resolves once it
 * prints its URL. `env` adds to its environment, such as `FORECASTER_DEMO: '1'` for the canned tracker.
 */
export async function startApp(dataFile: string, env: Record<string, string> = {}): Promise<LocalApp> {
  const app = spawn(process.execPath, [join('dist', 'app', 'main.js')], {
    cwd: root,
    env: { ...process.env, PORT: '0', FORECASTER_NO_BROWSER: '1', FORECASTER_DATA_FILE: dataFile, ...env },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const url = await new Promise<string>((resolve, reject) => {
    let output = ''
    app.stdout.on('data', (chunk: Buffer) => {
      output += chunk.toString()
      const match = output.match(/http:\/\/\S+\//)
      if (match) resolve(match[0])
    })
    app.once('exit', (code) => reject(new Error(`the app exited with ${code} before printing its URL`)))
  })
  return { app, url }
}

/** Stops the app and waits for it to exit. */
export async function stopApp(app: ChildProcess): Promise<void> {
  const exited = once(app, 'exit')
  app.kill('SIGTERM')
  await exited
}

/**
 * Runs one agent-browser command in `session` and returns what it prints. A session of its own gives a fresh browser
 * profile, and leaves a dev's own agent-browser session alone. A failure throws with the command and its output. A
 * command the daemon didn't answer ("it may or may not have run") is run once more: each one can run twice.
 */
export function agentBrowser(session: string, ...args: string[]): string {
  const run = (): string =>
    execFileSync(join(root, 'node_modules', '.bin', 'agent-browser'), ['--session', session, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  try {
    return run()
  } catch (error) {
    const { stdout, stderr } = error as { stdout?: string; stderr?: string }
    const output = `${stdout ?? ''}${stderr ?? ''}`
    if (output.includes('may or may not have run')) return run()
    throw new Error(`agent-browser ${args.join(' ')} failed:\n${output}`)
  }
}

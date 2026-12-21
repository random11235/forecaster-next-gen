import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { demoConnector } from '../connectors/canned.js'
import { githubConnector } from '../connectors/github.js'
import { jiraConnector } from '../connectors/jira.js'
import { openKeychainSecrets, osKeychain } from '../secrets/keychainSecrets.js'
import { memoryKeychain, openMemorySecrets } from '../secrets/memorySecrets.js'
import { APP_VERSION, type Connecting } from '../forecast/index.js'
import { openSqliteStorage, type SqliteStorage } from '../storage/sqliteStorage.js'
import { systemClock } from './appContext.js'
import { openAppCosting } from './costing.js'
import { portFromEnv, startAppAndOpenBrowser } from './launch.js'
import { launchRecording, type RecordingSwitch } from './recordingSwitch.js'
import { FEEDBACK_REPO } from './feedbackRepo.js'

/** The one local SQLite file, in `data/` at the repo root (beside `dist/`). */
const DEFAULT_DATA_FILE = fileURLToPath(new URL('../../data/forecaster.db', import.meta.url))

/** Opens the URL in the default browser. If that fails the URL is still printed, so the EM can open it by hand. */
function openBrowser(url: string): void {
  // On Windows, `cmd /c start "" <url>` is mangled by Node's argument quoting; rundll32 takes the URL as one plain argument.
  const [command, args] =
    process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]] : ['xdg-open', [url]]
  const child = spawn(command, args, { stdio: 'ignore', detached: true })
  child.on('error', () => {})
  child.unref()
}

/** Set by the smoke test, so running it doesn't open a browser. */
const browserOpener = process.env.FORECASTER_NO_BROWSER ? () => {} : openBrowser

let port: number
try {
  port = portFromEnv(process.env.PORT)
} catch (error) {
  console.error((error as Error).message)
  process.exit(1)
}

const dataFile = process.env.FORECASTER_DATA_FILE || DEFAULT_DATA_FILE
let storage: SqliteStorage
try {
  storage = openSqliteStorage(dataFile)
} catch (error) {
  console.error(`Forecaster could not open its data file ${dataFile}: ${String(error)}`)
  process.exit(1)
}

/** The real connectors, reaching their trackers with `fetch`. */
const trackerConnector: Connecting['connector'] = (connection, token) =>
  connection.tracker === 'github' ? githubConnector(connection, token, fetch) : jiraConnector(connection, token, fetch)

/**
 * Demo mode, for demo screenshots and the launch smoke test: any connection connects to the canned connector and its
 * synthetic fixture, so no tracker is needed (but for the cues `demoConnector` refuses on), and the token typed is held
 * in memory only, never put in the keychain.
 * Otherwise a connection is checked with its tracker and its token kept in the OS keychain.
 */
const demo = Boolean(process.env.FORECASTER_DEMO)
const connecting: Connecting = demo
  ? { connections: storage, queries: storage, setup: storage, secrets: openMemorySecrets(), connector: demoConnector }
  : { connections: storage, queries: storage, setup: storage, secrets: openKeychainSecrets(), connector: trackerConnector }
if (demo) console.log('Demo mode: tickets come from the canned connector and its synthetic fixture.')

/** Costing, unless launched with `FORECASTER_COST=off`: then no screen shows cost, and the cost store is never opened. */
/** Recording, once launch has readied it: its ledger is counted by the costing from then on. */
let recording: RecordingSwitch | undefined
const costing =
  process.env.FORECASTER_COST === 'off'
    ? undefined
    : openAppCosting(
        storage,
        fetch,
        systemClock(),
        async () => (recording ? recording.lines() : []),
        async () => (recording ? recording.exported() : []),
      )

/**
 * The keychain's native addon for this platform and architecture, which `@napi-rs/keyring` loads from the one of its
 * optional packages installed here: the hook can't bundle it, so the app copies it beside the hook's script.
 */
function keyringAddon(): string {
  const keyring = createRequire(import.meta.url).resolve('@napi-rs/keyring/package.json')
  const { optionalDependencies = {} } = JSON.parse(readFileSync(keyring, 'utf8')) as { optionalDependencies?: Record<string, string> }
  const fromKeyring = createRequire(keyring)
  const ours = Object.keys(optionalDependencies).filter((name) => name.includes(`-${process.platform}-${process.arch}`))
  for (const name of ours) {
    try {
      const manifest = fromKeyring.resolve(`${name}/package.json`)
      const { main } = JSON.parse(readFileSync(manifest, 'utf8')) as { main?: string }
      if (main) return join(dirname(manifest), main)
    } catch {
      // not installed here: another libc's, or another platform's
    }
  }
  throw new Error(`no keychain addon is installed for ${process.platform}-${process.arch}`)
}

/**
 * Recording, where the app costs: the hook's script and addon rewritten into the data folder, and the teams whose
 * GitHub repos a session's branch can name. Where that fails, the app still starts, and the page says recording needs the app.
 */
async function readyRecording(): Promise<RecordingSwitch | undefined> {
  if (!costing) return undefined
  try {
    return await launchRecording({
      dataFolder: dirname(dataFile),
      env: process.env,
      home: homedir(),
      node: process.execPath,
      sources: { script: fileURLToPath(new URL('../sessionEndHook.js', import.meta.url)), addon: keyringAddon() },
      teams: () =>
        storage.teams().flatMap(({ id }) => {
          const connection = storage.connection(id)
          return connection?.tracker === 'github' ? [{ id, tracker: 'github' as const, repo: `${connection.owner}/${connection.repo}` }] : []
        }),
      // demo mode keeps recording tokens in memory, as it does the connection's
      keychain: demo ? memoryKeychain() : osKeychain,
      connectionToken: (teamId) => connecting.secrets.token(teamId),
      clock: systemClock(),
      ciRecorder: { file: fileURLToPath(new URL('../ciRecorder.js', import.meta.url)), repo: FEEDBACK_REPO, version: APP_VERSION },
      // demo mode posts usage comments to no tracker: each is accepted, as the canned connector's reads answer
      ...(demo && { transport: async () => new Response('{}', { status: 201 }) }),
    })
  } catch (error) {
    console.error(`Forecaster could not ready recording: ${String(error)}`)
    return undefined
  }
}

try {
  recording = await readyRecording()
  const app = await startAppAndOpenBrowser({
    port,
    openBrowser: browserOpener,
    storage,
    connecting,
    ...(costing && { costing }),
    ...(recording && { recording }),
  })
  console.log(`Forecaster running at ${app.url} (Ctrl+C to stop)`)
  const stop = (): void =>
    void app.close().then(() => {
      storage.close()
      process.exit(0)
    })
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
} catch (error) {
  const code = (error as NodeJS.ErrnoException).code
  console.error(
    code === 'EADDRINUSE'
      ? `Port ${port} is already in use. Start on another port with PORT=<port> npm start.`
      : `Forecaster failed to start: ${String(error)}`,
  )
  process.exit(1)
}

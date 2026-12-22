// The recording hook (spec #489, ADRs 0013 and 0014): Claude Code runs it when a session ends, giving `SessionEnd`'s
// JSON on stdin, and it records the session's responses past its cursor into this computer's ledger, through
// recording/'s entry point alone, passing the folder, the clock and the keychain. It then queues each ticket's new
// lines as one usage comment and posts every comment waiting (#606), with each team's recording token, read from the
// OS keychain through the keychain's native addon the app copies beside it (keyring.<platform>.node) within 1 s: no
// post started after 5 s, none waited on past 3 s (ADR 0013). What it can't post waits for the next session's end or
// the app, and what went wrong is noted for the page. `npm run build` bundles it
// into the built app, as dist/sessionEndHook.js, which runs with Node alone; the app installs it with the folder's
// absolute path as its one argument, after copying it into its data folder as sessionEndHook.mjs (app/recordingSwitch.ts):
//
//   /path/to/node /path/to/dist/sessionEndHook.js /path/to/recording-folder
//
// It exits 0 whatever happens, and prints nothing: a session's end is never held up or failed by recording.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openRecording, type Keychain, type SessionEnd, type Transport } from '../src/recording/recording.ts'

/** Records the session `stdin` names into the folder `argv` names, then posts the queue; never rejects, whatever goes wrong. */
export async function sessionEndHook(
  argv: readonly string[],
  stdin: string,
  now: () => string = () => new Date().toISOString(),
  keychain: Keychain = addonKeychain(dirname(fileURLToPath(import.meta.url))),
  transport?: Transport,
): Promise<void> {
  try {
    const [folder] = argv
    const session = sessionOf(stdin)
    if (folder === undefined || session === undefined) return
    await openRecording({ folder, clock: { now }, keychain, ...(transport && { transport }) }).record({ transcript: session })
  } catch {
    // a ledger it can't write, a transcript it can't read: the session's turns wait for the app's sweep
  }
}

/** The session `SessionEnd`'s stdin names: its id, transcript and working tree; none, if it names no such thing. */
function sessionOf(stdin: string): SessionEnd | undefined {
  const input = JSON.parse(stdin) as Record<string, unknown> | null
  const { session_id: sessionId, transcript_path: path, cwd } = input ?? {}
  if (typeof sessionId !== 'string' || typeof path !== 'string' || typeof cwd !== 'string') return undefined
  return { sessionId, path, cwd }
}

/**
 * The OS keychain, through the keychain's addon in `folder`, loaded the first time an item is opened: only the file
 * the app wrote, as `hook.json` beside the folder names it, and only where its sha256 is the one the app wrote. For any
 * other, opening an item throws, which counts as a read that failed.
 */
function addonKeychain(folder: string): Keychain {
  type Addon = { AsyncEntry: new (service: string, account: string) => ReturnType<Keychain> }
  let addon: Addon | undefined
  const load = (): Addon => {
    const written = addonWritten(join(folder, '..', 'hook.json'))
    const file = written && join(folder, written.name)
    if (file === undefined || !existsSync(file))
      throw new Error(`No keychain addon is beside the hook in ${folder}: start the Forecaster app to write it again.`)
    if (createHash('sha256').update(readFileSync(file)).digest('hex') !== written?.sha256)
      throw new Error(`The keychain addon beside the hook isn’t the one Forecaster wrote: start the Forecaster app to write it again.`)
    return createRequire(import.meta.url)(file) as Addon
  }
  return (service, account) => {
    addon ??= load()
    return new addon.AsyncEntry(service, account)
  }
}

/** The addon the app last wrote, by its record in `file`: its name and sha256; none where there is no such record. */
function addonWritten(file: string): { name: string; sha256: unknown } | undefined {
  try {
    const { written } = JSON.parse(readFileSync(file, 'utf8')) as { written: Record<string, unknown> }
    const addon = Object.entries(written).find(([path]) => /^keyring\..+\.node$/.test(basename(path)))
    return addon && { name: basename(addon[0]), sha256: addon[1] }
  } catch {
    return undefined
  }
}

/** All of stdin, as text. */
async function readStdin(): Promise<string> {
  const chunks: Buffer[] = []
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks).toString('utf8')
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await sessionEndHook(process.argv.slice(2), await readStdin().catch(() => ''))
  // exits at once, even where a keychain read given up on at its limit still waits in a native thread
  process.exit(0)
}

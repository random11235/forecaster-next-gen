// The recording hook (spec #489, ADRs 0013 and 0014): Claude Code runs it when a session ends, giving `SessionEnd`'s
// JSON on stdin, and it records the session's responses past its cursor into this computer's ledger, through
// recording/'s entry point alone, passing the folder and the clock. It posts nothing yet. `npm run build` bundles it
// into the built app, as dist/sessionEndHook.js, which runs with Node alone; the app installs it with the folder's
// absolute path as its one argument, after copying it into its data folder as sessionEndHook.mjs (app/recordingSwitch.ts):
//
//   /path/to/node /path/to/dist/sessionEndHook.js /path/to/recording-folder
//
// It exits 0 whatever happens, and prints nothing: a session's end is never held up or failed by recording.
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { openRecording, type SessionEnd } from '../src/recording/recording.ts'

/** Records the session `stdin` names into the folder `argv` names; never rejects, whatever goes wrong. */
export async function sessionEndHook(argv: readonly string[], stdin: string, now: () => string = () => new Date().toISOString()): Promise<void> {
  try {
    const [folder] = argv
    const session = sessionOf(stdin)
    if (folder === undefined || session === undefined) return
    await openRecording({ folder, clock: { now } }).record({ transcript: session })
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

/** All of stdin, as text. */
async function readStdin(): Promise<string> {
  const chunks: Buffer[] = []
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks).toString('utf8')
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await sessionEndHook(process.argv.slice(2), await readStdin().catch(() => ''))
  process.exitCode = 0
}

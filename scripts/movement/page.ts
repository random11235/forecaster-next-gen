// A page in Chrome with the movement recorder on it (recorder.ts), driven with agent-browser in a session of its own,
// and what it recorded while the EM did one thing.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { agentBrowser } from '../localApp.ts'
import { RECORDER_GLOBAL, RECORDER_SCRIPT, type Recording } from './recorder.ts'

/** How long replies to the page's `fetch` are held back while recording, so waiting states show: past the reading line's 300 ms. */
export const HELD_MS = 1200
/** How long nothing must move, with no reply on its way, before a recording is over. */
const QUIET_MS = 800
/** The longest a recording runs, waiting for the page to be still. */
const LONGEST_MS = 20_000

export interface Page {
  /** Runs one agent-browser command on the page, returning what it prints. */
  run(...args: string[]): string
  /** Runs `script` in the page, returning its value as agent-browser prints it. */
  eval(script: string): string
  /** What moved, as recorded from just before `act` until the page has been still for a while. */
  record(act: () => void): Recording
  close(): void
}

/** Opens Chrome, in a session named `session`, at `width` × `height`, the recorder put on each page it loads. */
export function openPage(session: string, scratch: string, width: number, height: number): Page {
  const recorder = join(scratch, 'movementRecorder.js')
  writeFileSync(recorder, RECORDER_SCRIPT)
  const run = (...args: string[]): string => agentBrowser(session, ...args)
  run('open', '--init-script', recorder)
  run('set', 'viewport', String(width), String(height))
  const evaluate = (script: string): string => run('eval', '-b', Buffer.from(script).toString('base64'))

  /** The recorder's `quiet()`, or none while no page with it is there to ask, as during a page load. */
  const quiet = (): { ms: number; pending: number; recording: boolean } | undefined => {
    try {
      const printed = evaluate(`JSON.stringify(window.${RECORDER_GLOBAL} ? window.${RECORDER_GLOBAL}.quiet() : null)`)
      return JSON.parse(JSON.parse(printed) as string) ?? undefined
    } catch {
      return undefined
    }
  }

  return {
    run,
    eval: evaluate,
    record(act) {
      evaluate(`window.${RECORDER_GLOBAL}.start(${HELD_MS})`)
      act()
      const started = Date.now()
      for (;;) {
        const now = quiet()
        if (now?.recording && now.ms >= QUIET_MS && now.pending === 0) break
        if (Date.now() - started > LONGEST_MS) throw new Error(`The page was still moving after ${LONGEST_MS} ms.`)
      }
      const recording = JSON.parse(JSON.parse(evaluate(`window.${RECORDER_GLOBAL}.stop()`)) as string) as Recording | null
      if (!recording) throw new Error('The movement recorder had stopped: a page load lost what it recorded.')
      return recording
    },
    close() {
      run('close')
    },
  }
}

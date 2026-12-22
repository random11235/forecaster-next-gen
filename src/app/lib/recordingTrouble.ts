import type { RecordingUnusable } from '../recordingSwitch.js'
import { escapeHtml } from '../html.js'
import { code } from './recordingParts.js'

// What the Recording usage page says where something outside the app stops recording, or stops the app changing it.

/** Where Stop recording posts. */
const STOP = '/agent-setups/recording-usage/stop'

/** The app can't write its own recording folder: why, focused where turning it on was `asked`, and Stop recording where the hook is installed. */
export function unusableSaid({ folder, why, installed, notStopped }: RecordingUnusable, asked: boolean): string {
  const stop = `<form method="post" action="${STOP}"><button type="submit">Stop recording</button></form>`
  return `${notStoppedSaid(notStopped)}<p role="alert"${asked ? ' tabindex="-1" autofocus' : ''}>Recording can’t run: Forecaster can’t write its folder, ${code(folder)}. ${escapeHtml(why)}. Make it yours to write, then start Forecaster again.</p>
        ${installed ? stop : ''}`
}

/** Stop recording couldn't change the settings: focused, as it was just asked for. */
export const notStoppedSaid = (why: string | undefined): string =>
  why === undefined
    ? ''
    : `<p role="alert" tabindex="-1" autofocus>Recording wasn’t stopped. Your Claude Code settings couldn’t be written: ${escapeHtml(why)}.</p>\n        `

/** Every hook is turned off, so only the app's sweep at launch records. */
export const hooksOffSaid = (settings: string, focus: string): string =>
  `<p role="alert"${focus}>Recording is on, but Claude Code has all hooks turned off: ${code(settings)} sets ${code('"disableAllHooks": true')}. Until you remove that, sessions are recorded only when Forecaster starts.</p>`

/** The entry is one quoted command on Windows. */
export const quotedSaid = (settings: string): string =>
  `The hook’s entry in ${code(settings)} is in an older form that may not run on Windows, so the sessions you end may not be recorded.`

/** The hook's script is gone. */
export const scriptGoneSaid = (script: string): string =>
  `Recording stopped: the hook’s script, ${code(script)}, isn’t there any more, so the sessions you end aren’t recorded.`

/** The app's record of the hook's files was damaged, and is kept aside. */
export const damagedSaid = (file: string): string =>
  `<p role="alert">Forecaster’s record of the hook’s files was damaged, so any earlier warnings in it are gone from this page. The damaged file is kept as ${code(file)}.</p>`

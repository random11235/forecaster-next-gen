import type { RecordingUnusable } from '../recordingSwitch.js'
import { escapeHtml } from '../html.js'
import { code } from './recordingParts.js'

// What the Recording usage page says where something outside the app stops recording, or stops the app changing it.

/** Where Stop recording posts. */
const STOP = '/agent-setups/recording-usage/stop'

/** The app can't write its own recording folder: why, focused where turning it on was `asked`, and Stop recording where the hook is installed. */
export function unusableSaid({ folder, why, installed, notStopped }: RecordingUnusable, asked: boolean): string {
  const stop = `<form method="post" action="${STOP}"><button type="submit">Stop recording</button></form>`
  return `${notStoppedSaid(notStopped)}<p role="alert"${asked ? ' tabindex="-1" autofocus' : ''}>Recording can’t run because Forecaster can’t write to its folder, ${code(folder)}. ${escapeHtml(why)}. Give yourself write access to the folder, then start Forecaster again.</p>
        ${installed ? stop : ''}`
}

/** Stop recording couldn't change the settings: focused, as it was just asked for. */
export const notStoppedSaid = (why: string | undefined): string =>
  why === undefined
    ? ''
    : `<p role="alert" tabindex="-1" autofocus>Recording wasn’t stopped, because Forecaster couldn’t write to your Claude Code settings: ${escapeHtml(why)}.</p>\n        `

/** Every hook is turned off, so only the app's sweep at launch records. */
export const hooksOffSaid = (settings: string, focus: string): string =>
  `<p role="alert"${focus}>Recording is on, but Claude Code has all hooks turned off. ${code(settings)} sets ${code('"disableAllHooks": true')}. Until you remove that, sessions are only recorded when Forecaster starts.</p>`

/** The entry is one quoted command on Windows. */
export const quotedSaid = (settings: string): string =>
  `The sessions you end may not be recorded. The hook’s entry in ${code(settings)} is in an older form that may not run on Windows.`

/** The hook's script is gone. */
export const scriptGoneSaid = (script: string): string =>
  `Recording has stopped. The hook’s script, ${code(script)}, isn’t there any more, so the sessions you end aren’t recorded.`

/** The app's record of the hook's files was damaged, and is kept aside. */
export const damagedSaid = (file: string): string =>
  `<p role="alert">Forecaster’s record of the hook’s files was damaged. Any earlier warnings in it are gone from this page. The damaged file is kept as ${code(file)}.</p>`

/** A hook file the app's copy couldn't replace at launch, as a running hook held it: `name` is what it is, `file` where. */
export const notReplacedSaid = (name: string, file: string, at: string): string =>
  `<p>Forecaster couldn’t replace the hook’s ${name} with its own copy when it started on ${escapeHtml(at)}, because another program was using the file. This happens on Windows when a Claude Code session is ending as Forecaster starts. Recording carries on with the copy that was there, ${code(file)}. Forecaster tries again each time it starts.</p>`

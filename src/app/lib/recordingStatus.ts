import type { RecordingState } from '../recordingSwitch.js'
import { RECORDING_USAGE_PATH, TURN_ON_PATH } from './recordingUsage.js'

// Whether recording is on, at the top of Agent setups (spec #489): off, with Turn on recording, which opens the
// Recording usage page's dialog; on, with a link to manage it; or, where something is wrong, what in a sentence, with
// a link to that page, which says how to fix it. Only a link: nothing here changes recording. Reached only through
// agentSetupsScreen.ts, which a build without cost swaps for a stub, so it holds none of this.

/** The line, or, where the app can't record, as in the browser build, or can't tell, the link to the page alone. */
export function recordingStatusLine(recording: RecordingState | undefined): string {
  if (recording === undefined) {
    return `      <p class="recording-link"><a href="${RECORDING_USAGE_PATH}">Recording usage</a> measures what each ticket really took.</p>`
  }
  const wrong = wrongSaid(recording)
  if (wrong !== undefined) return line(wrong, RECORDING_USAGE_PATH, 'See how to fix it', 'wrong')
  if (recording.kind === 'off') return line('Recording is off on this computer.', TURN_ON_PATH, 'Turn on recording', 'off')
  // what the app found of the hook's files, until dismissed on the page
  if (recording.kind === 'on' && recording.found.length > 0) return line('Recording is on, with a warning.', RECORDING_USAGE_PATH, 'Read the warning', 'wrong')
  return line('Recording is on.', RECORDING_USAGE_PATH, 'Manage recording', 'on')
}

const line = (said: string, to: string, link: string, look: 'off' | 'on' | 'wrong'): string =>
  `      <div class="recording-status ${look}"><p>${said}</p> <a href="${to}">${link}</a></div>`

/** What's wrong with recording, if anything is. */
function wrongSaid(recording: RecordingState): string | undefined {
  if (recording.kind === 'unusable') return 'Recording can’t run. Forecaster can’t write to its folder.'
  if (recording.newer !== undefined) return 'Recording can’t run until you update Forecaster.'
  switch (recording.kind) {
    case 'off':
      return undefined
    case 'on':
      return recording.hooksOff ? 'Recording only runs when Forecaster starts. Claude Code has all hooks turned off.' : undefined
    case 'unreadable':
      return 'Forecaster can’t tell whether recording is on. It can’t use your Claude Code settings file.'
    case 'broken':
      return BROKEN[recording.why]
  }
}

/** Each way recording broke, in short: the page says it in full. */
const BROKEN: Record<Extract<RecordingState, { kind: 'broken' }>['why'], string> = {
  removed: 'Recording has stopped. Its hook was removed from your Claude Code settings.',
  scriptGone: 'Recording has stopped. Its hook’s script is missing.',
  noTimeout: 'Recording could hold up the end of a session. Its hook has lost its time limit.',
  lowerTimeout: 'Recording may miss sessions. Its hook’s time limit is too short.',
  nodeGone: 'Recording only runs when Forecaster starts. The copy of Node its hook uses is gone.',
  quoted: 'Recording may miss sessions. Its hook is in an older form that may not run on Windows.',
  loose: 'Recording isn’t safe. Other users of this computer can change its hook.',
}

/** The line's style, in the screen's own, which the web build's CSP hashes: every state as tall as the button, so none moves what's below. */
export const RECORDING_STATUS_STYLE = `
    .reads .recording-link { margin: 0; font-size: 13px; color: var(--muted); }
    .recording-status { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 16px; min-height: 40px; font-size: 14px; }
    .recording-status p { margin: 0; font-weight: 600; }
    .recording-status.on p { color: var(--good); }
    .recording-status.wrong { padding-left: 12px; border-left: 4px solid var(--risk); }
    .recording-status.off a { display: inline-flex; align-items: center; min-height: 40px; padding: 0 18px; border-radius: 6px; background: var(--ink); color: var(--page); font-weight: 600; text-decoration: none; }`

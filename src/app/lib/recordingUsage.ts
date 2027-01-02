import type { RecordingUsageView } from '../../forecast/index.js'
import type { CiStep, Disconnected, HookFinding, PastSessions, RecordingState, TeamPosting } from '../recordingSwitch.js'
import { ciStepSaid } from './recordingCiStep.js'
import { missedSaid } from './recordingCounts.js'
import { howSaid, otherWaysSaid, tokenSaid } from './recordingMore.js'
import { code, plural, shownAt } from './recordingParts.js'
import { skillSaid } from './recordingSkill.js'
import { POSTING_FORMS, postStep, RECORDING_POST_STYLE, removeDialog, TOKEN_FORM_PATH, type TokenRefused } from './recordingPostStep.js'
import { damagedSaid, hooksOffSaid, notReplacedSaid, notStoppedSaid, quotedSaid, scriptGoneSaid, unusableSaid } from './recordingTrouble.js'
import { POSTING_FOCUS, recordingUsageScript, STATUS_FOCUS } from './recordingUsageScript.js'
import { AGENT_SETUPS_PATH, escapeHtml, formatDate, htmlPage, type PageHeader } from '../html.js'

// The Recording usage page (specs #451 and #489), short enough for one screen: what recording is for; whether it is on,
// with one button; posting to tickets, which asks for a token only once recording is on; then, each closed until opened
// and all below the rest, so opening one moves nothing above it, how it works and what it keeps, what the recording
// token can do, the CI step, the Forecaster skill, and the command-line recorder. A problem shows only when there is
// one, beside what it concerns. Turn on recording opens a dialog previewing the lines added to the user's Claude Code
// settings: a GET opens it, and only the page's own POST turns recording on (architecture-security.md). Reached from
// Agent setups, not the sidebar. A build without cost holds none of it: it is reached through agentSetupsScreen.ts,
// which that build swaps.

/** Where the page is served, linked from Agent setups: its line saying whether recording is on, and its Usage per ticket section. */
export const RECORDING_USAGE_PATH = `${AGENT_SETUPS_PATH}/recording-usage`

/** The page with its Turn on recording dialog open, as a GET reaches it. */
export const TURN_ON_DIALOG = { name: 'dialog', value: 'turn-on' } as const

/** The page with its Turn on recording dialog open: what Turn on recording links to, here and on Agent setups, and the Forecaster skill opens. */
export const TURN_ON_PATH = `${RECORDING_USAGE_PATH}?${TURN_ON_DIALOG.name}=${TURN_ON_DIALOG.value}`

/** The page with the line saying whether recording is on focused: where turning it on or off, and Dismiss, go back to. */
export const STATUS_PATH = `${RECORDING_USAGE_PATH}?${STATUS_FOCUS}`

/** The page with Post to your tickets focused: where saving a token, posting and removing a usage comment go back to. */
export const POSTING_PATH = `${RECORDING_USAGE_PATH}?${POSTING_FOCUS}`

/** Where the page's own forms post: turning recording on, stopping it, and saving a recording token. */
export const RECORDING_FORMS = {
  turnOn: `${RECORDING_USAGE_PATH}/turn-on`,
  stop: `${RECORDING_USAGE_PATH}/stop`,
  dismiss: `${RECORDING_USAGE_PATH}/dismiss`,
  token: TOKEN_FORM_PATH,
  ...POSTING_FORMS,
} as const

/** The page's script; the web build's CSP hashes it, with the style (#541). */
export const RECORDING_USAGE_SCRIPT = recordingUsageScript(RECORDING_USAGE_PATH)

const HEADER: PageHeader = {
  context: 'Agent setups',
  heading: 'Recording usage',
  lede: 'See how many tokens each ticket really took, from the Claude Code sessions on its branch.',
}

/** What the page shows: the record and harness the recorder writes, recording's state where the app can switch it, and whether the dialog is open. */
export interface RecordingUsageScreen {
  view: RecordingUsageView
  /** None in a build that can't change Claude Code's settings: the browser build. */
  recording?: RecordingState
  /** The past sessions turning recording on would record, counted as the dialog opens. */
  past?: PastSessions
  dialogOpen: boolean
  /** The part a form of the page's just changed, which is focused: the line saying whether recording is on, or Post to your tickets. */
  focused?: 'status' | 'posting'
  /** Each connected team's posting, where the app can keep recording tokens. */
  posting?: readonly TeamPosting[]
  /** What repos no longer connected leave behind, where the app keeps recording tokens. */
  disconnected?: Disconnected
  /** Whether a team is connected to Jira, whose tickets recording can't name yet. */
  jira?: boolean
  /** A recording token the page's form gave that wasn't saved, and why. */
  tokenRefused?: TokenRefused
  /** The run id of a refused usage comment whose Remove asks first. */
  removing?: string
  /** The CI step this copy of the app gives, where it can name its release. */
  ciStep?: CiStep
  /** Where this app is served, which the Forecaster skill opens: none in a build with no server of its own. */
  address?: string
}

/** The page. */
export function renderRecordingUsageScreen(screen: RecordingUsageScreen): string {
  const { view, recording } = screen
  const main = `${recording === undefined ? NEEDS_APP : sections(screen, recording)}
    <div class="recording-more">
${[...(recording === undefined ? [] : more(screen, recording)), otherWaysSaid(view)].join('\n')}
    </div>
    <style>${RECORDING_USAGE_STYLE}</style>`
  return htmlPage(AGENT_SETUPS_PATH, HEADER, main, { sidebar: { agentSetups: true }, script: RECORDING_USAGE_SCRIPT, title: 'Recording usage' })
}

/** A build that can't change Claude Code's settings: the browser build. */
const NEEDS_APP =
  '    <section class="recording"><p>You need the Forecaster app on your computer to record usage, post it to tickets or set up the CI step. The browser build can’t change your Claude Code settings.</p></section>'

/** The two sections always open, and the dialog the URL asks for. */
function sections(screen: RecordingUsageScreen, recording: RecordingState): string {
  const { past, dialogOpen, focused, posting = [], disconnected, jira = false, tokenRefused, removing } = screen
  const dialog =
    dialogOpen && (recording.kind === 'off' || recording.kind === 'broken')
      ? turnOnDialog(recording, past)
      : removing !== undefined
        ? removeDialog(posting, disconnected, removing)
        : ''
  // nothing posts from a folder the app can't write, which the first section says
  const post =
    recording.kind === 'unusable'
      ? ''
      : section(
          'post',
          'Post to your tickets',
          postStep({
            posting,
            disconnected,
            on: recording.kind === 'on',
            hookRuns: recording.kind === 'on' && !recording.hooksOff,
            jira,
            ...(tokenRefused && { refused: tokenRefused }),
          }),
          focused === 'posting',
        )
  return `${section('record', 'Record on this computer', recordStep(recording, dialogOpen, focused === 'status'))}
${post}
${dialog}`
}

/** What's closed until opened, before Other ways to record. */
function more({ view, posting = [], ciStep, address }: RecordingUsageScreen, recording: RecordingState): string[] {
  return [
    howSaid(recording),
    ...(posting.some(({ team }) => team.tracker === 'github') ? [tokenSaid()] : []),
    ciStepSaid(ciStep, view.ciLast),
    ...(recording.kind === 'off' && address !== undefined ? [skillSaid(address, { page: RECORDING_USAGE_PATH, dialog: TURN_ON_PATH }, ciStep)] : []),
  ]
}

/** One section, named by its heading, which is focused where `focused`. */
function section(id: string, heading: string, body: string, focused = false): string {
  return `    <section class="recording" aria-labelledby="recording-${id}">
        <h2 id="recording-${id}"${focused ? ' tabindex="-1" autofocus' : ''}>${heading}</h2>
        ${body}
    </section>`
}

/**
 * Record on this computer: whether recording is on, with Turn on recording or the last run and Stop recording; or,
 * where it broke, why, with the lines putting it back. Above each, a file newer than this app reads, and what the app
 * found of the hook's files. `asked`: turning it on was, so why it can't be is focused;
 * `focused`: whether it is on is, as it was just turned on or off.
 */
function recordStep(recording: RecordingState, asked: boolean, focused: boolean): string {
  const focus = focused ? ' tabindex="-1" autofocus' : ''
  if (recording.kind === 'unusable') return unusableSaid(recording, asked)
  const above = `${notStoppedSaid(recording.notStopped)}${newerSaid(recording.newer)}${foundSaid(recording.found)}`
  switch (recording.kind) {
    case 'on': {
      const { last, counts } = recording
      const ran = last
        ? `Last run: ${escapeHtml(shownAt(last.at))}, on ${last.ticket ? escapeHtml(last.ticket) : 'no ticket'}.`
        : 'No run has been recorded yet.'
      const said = recording.hooksOff
        ? `${hooksOffSaid(recording.settings, focus)}<p>${ran}</p>`
        : `<p${focus}><strong class="recording-on">Recording is on.</strong> ${ran}</p>`
      return `${above}${said}
        ${counts ? missedSaid(counts) : ''}
        <form method="post" action="${RECORDING_FORMS.stop}"><button type="submit">Stop recording</button></form>`
    }
    case 'broken':
      return `${above}<p role="alert"${focus}>${brokenSaid(recording)}</p>
        ${putBackSaid(recording)}
        <form method="post" action="${RECORDING_FORMS.turnOn}"><button type="submit">Put the hook back</button></form>`
    case 'unreadable':
      return `${above}<p role="alert"${asked ? ' tabindex="-1" autofocus' : ''}>Forecaster didn’t change your Claude Code settings, ${code(recording.settings)}. ${escapeHtml(recording.why)}</p>
        <a class="recording-button" href="${TURN_ON_PATH}">Turn on recording</a>`
    case 'off':
      return `${above}<p${focus}><strong>Recording is off.</strong> Turning it on adds one hook to your Claude Code settings. You see the change before you confirm.</p>
        <a class="recording-button" href="${TURN_ON_PATH}">Turn on recording</a>`
  }
}

/** Lines of the settings file, shown as they are written. */
const lines = (label: string, text: string): string => `<figure aria-label="${label}"><pre><code>${escapeHtml(text)}</code></pre></figure>`

/** What putting the hook back writes: the entry, in place of one still there; or the script alone, where only it is gone. */
function putBackSaid(broken: Extract<RecordingState, { kind: 'broken' }>): string {
  if (broken.why === 'scriptGone' && broken.entryKept) return '<p>Putting the hook back writes its script again. Your settings stay as they are.</p>'
  const inPlace = broken.why === 'removed' ? '' : ' in place of any entry the hook has there,'
  return `<p>Putting the hook back writes these lines to ${code('hooks.SessionEnd')} in ${code(broken.settings)},${inPlace} and keeps everything else:</p>
        ${lines('The corrected lines', broken.adds)}`
}

/** Why recording broke, as the page says it. */
function brokenSaid(broken: Extract<RecordingState, { kind: 'broken' }>): string {
  const settings = code(broken.settings)
  switch (broken.why) {
    case 'removed':
      return `Recording has stopped. The hook’s entry was removed from ${settings}, so the sessions you end aren’t recorded.`
    case 'noTimeout':
      return `The hook’s entry in ${settings} has lost its ${code('"timeout"')}, so a slow tracker could hold up the end of a session.`
    case 'lowerTimeout':
      return `Claude Code can stop the hook before it records. The hook may take 10 seconds, but its entry in ${settings} only gives it ${code(`"timeout": ${broken.timeout}`)}.`
    case 'nodeGone':
      return `Node is gone from ${code(broken.node)}, so the hook can’t run. Until you put the hook back, sessions are only recorded when Forecaster starts, if Claude Code still keeps them.`
    case 'quoted':
      return quotedSaid(broken.settings)
    case 'scriptGone':
      return scriptGoneSaid(broken.script)
    case 'loose':
      return `Other users of this computer can write to ${broken.loose.map(code).join(', ')}, so they could change what runs when your sessions end. Forecaster couldn’t fix this. Change the permissions so that only you can write there, then put the hook back.`
  }
}

/** A file newer than this app reads: recording stops here until the app is updated. */
function newerSaid(newer: string | undefined): string {
  if (newer === undefined) return ''
  return `<p role="alert">Update Forecaster. ${code(newer)} was written by a newer version than this one. Until you update, the hook won’t record or post anything. It leaves each session for the newer version to pick up.</p>
        `
}

/** What the app found of the hook's files since the user last dismissed it: each changed on disk, or tightened. */
function foundSaid(found: readonly HookFinding[]): string {
  if (found.length === 0) return ''
  const each = found.map((one) => {
    const name = one.file.endsWith('.node') ? 'keychain addon' : 'script'
    if (one.kind === 'tightened') {
      return `<p>Other users of this computer could write to ${code(one.file)}. Forecaster changed it on ${escapeHtml(shownAt(one.foundAt))} so only you can.</p>`
    }
    if (one.kind === 'damaged') return damagedSaid(one.file)
    if (one.kind === 'notReplaced') return notReplacedSaid(name, one.file, shownAt(one.foundAt))
    return `<div role="alert" class="recording-found"><p>The hook’s ${name} was changed on disk after Forecaster wrote it. Forecaster found this when it started on ${escapeHtml(shownAt(one.foundAt))}, and replaced the file with its own copy.</p>
          <details><summary>Details</summary><p>Path: ${code(one.file)}</p><p>sha256 of the changed file: ${code(one.sha256)}</p></details></div>`
  })
  return `${each.join('\n        ')}
        <form method="post" action="${RECORDING_FORMS.dismiss}"><button type="submit">Dismiss</button></form>
        `
}

/** The Turn on recording dialog: the lines added and the past sessions recorded, with Turn on recording and Cancel. */
function turnOnDialog(recording: Extract<RecordingState, { kind: 'off' | 'broken' }>, past: PastSessions | undefined): string {
  return `    <dialog open aria-labelledby="turn-on-heading" class="recording-dialog">
        <h2 id="turn-on-heading" tabindex="-1">Turn on recording</h2>
        <p>Forecaster backs up ${code(recording.settings)} as ${code('settings.json.forecaster-backup')}, then adds these lines to ${code('hooks.SessionEnd')} and keeps everything else:</p>
        ${lines('The lines added', recording.adds)}
        <p>The hook stops after 10 seconds, so it never holds up the end of a session for long.</p>
        ${pastSaid(past)}
        <form method="post" action="${RECORDING_FORMS.turnOn}"><button type="submit" class="primary">Turn on recording</button> <a class="recording-cancel" href="${RECORDING_USAGE_PATH}">Cancel</a></form>
    </dialog>
`
}

/** The past sessions turning recording on records, as the dialog counts them. */
function pastSaid(past: PastSessions | undefined): string {
  if (past === undefined) return ''
  if (past.status === 'stopped') {
    return `<p role="alert">Forecaster can’t count your past sessions. ${code(past.file)} ${past.why === 'newer' ? 'was written by a newer version. Update Forecaster' : 'can’t be read'}.</p>`
  }
  const { sessions, tickets, noTicket, oldest } = past
  if (sessions === 0) return '<p>Claude Code has no past sessions to record.</p>'
  const onTickets = sessions - noTicket
  const split =
    noTicket === 0
      ? ` on ${plural(tickets, 'ticket')}`
      : onTickets === 0
        ? ' on no ticket'
        : `: ${onTickets} on ${plural(tickets, 'ticket')}, ${noTicket} on no ticket`
  const back = oldest === undefined ? '' : `, back to ${formatDate(oldest.slice(0, 10))}`
  return `<p>Forecaster also records the past sessions Claude Code still keeps: ${plural(sessions, 'session')}${split}${back}.</p>`
}

/** The screen's style, as the page holds it; the web build's CSP hashes it (#541). */
export const RECORDING_USAGE_STYLE = `
    html { scrollbar-gutter: stable; }
    main { gap: 32px; }
    section.recording { display: flex; flex-direction: column; gap: 8px; max-width: 760px; }
    section.recording h2, dialog.recording-dialog h2 { margin: 0; font-size: 20px; outline: none; }
    section.recording p, div.recording-more p, dialog.recording-dialog p { margin: 0; line-height: 1.5; }
    section.recording p[tabindex='-1'] { outline: none; }
    section.recording code, div.recording-more code, dialog.recording-dialog code { overflow-wrap: anywhere; }
    section.recording [role='alert'] { padding: 12px 16px; border: 1px solid var(--hairline); border-left: 4px solid var(--risk); border-radius: 6px; }
    .recording-on { color: var(--good); }
    div.recording-found, div.recording-counts, div.recording-refused { display: flex; flex-direction: column; gap: 8px; }
    div.recording-counts ul { margin: 0; padding-left: 20px; line-height: 1.5; }
    a.recording-button, section.recording button, dialog.recording-dialog button, figure.recording-copy button { align-self: flex-start; display: inline-flex; align-items: center; min-height: 40px; padding: 0 18px; border: 1px solid var(--ink); border-radius: 6px; background: var(--page); color: var(--ink); font-size: 14px; font-weight: 600; text-decoration: none; cursor: pointer; }
    /* as wide as its longest label, so it stays put as the label changes */
    figure.recording-copy button { min-width: 8.5em; justify-content: center; }
    a.recording-button, dialog.recording-dialog button.primary { background: var(--ink); color: var(--page); }
    section.recording figure, div.recording-more figure, dialog.recording-dialog figure { margin: 0; display: flex; flex-direction: column; gap: 8px; }
    section.recording pre, div.recording-more pre, dialog.recording-dialog pre { margin: 0; padding: 12px 16px; background: var(--sidebar); border: 1px solid var(--hairline); border-radius: 6px; white-space: pre-wrap; overflow-wrap: anywhere; font-family: var(--mono); font-size: 12px; }
    div.recording-more pre { max-height: 320px; overflow-y: auto; }
    div.recording-more { max-width: 760px; border-top: 1px solid var(--hairline); }
    div.recording-more > * { border-bottom: 1px solid var(--hairline); }
    div.recording-more p.recording-line, div.recording-more summary { padding: 8px 0; font-size: 14px; }
    section.recording summary, div.recording-more summary { cursor: pointer; }
    section.recording details > div, div.recording-more details > div { display: flex; flex-direction: column; gap: 12px; padding: 4px 0 16px; }
    dialog.recording-dialog { position: fixed; inset: 0; margin: auto; max-width: 640px; max-height: calc(100vh - 32px); overflow-y: auto; box-sizing: border-box; padding: 24px; border: 1px solid var(--hairline); border-radius: 8px; background: var(--page); color: var(--ink); box-shadow: 0 0 0 100vmax rgb(0 0 0 / 0.35); }
    dialog.recording-dialog[open] { display: flex; flex-direction: column; gap: 12px; }
    dialog.recording-dialog::backdrop { background: none; }
    dialog.recording-dialog form { display: flex; align-items: center; gap: 16px; }
    table.recording-args { border-collapse: collapse; }
    table.recording-args th { text-align: left; vertical-align: top; padding: 6px 16px 6px 0; white-space: nowrap; font-weight: 400; }
    table.recording-args td { padding: 6px 0; line-height: 1.5; }
${RECORDING_POST_STYLE}`

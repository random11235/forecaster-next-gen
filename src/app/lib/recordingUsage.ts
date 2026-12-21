import type { RecordingUsageView } from '../../forecast/index.js'
import type { Counts, HookFinding, PastSessions, RecordingState, TeamPosting } from '../recordingSwitch.js'
import { POSTING_FORMS, postStep, RECORDING_POST_STYLE, removeDialog, TOKEN_FORM_PATH, type TokenRefused } from './recordingPostStep.js'
import { AGENT_SETUPS_PATH, escapeHtml, htmlPage, type PageHeader } from '../html.js'

// The Recording usage page (specs #451 and #489, #494's layout): what recording is for, then a checklist of three
// steps, Record on this computer, Post to your tickets and, optional, Write CI runs' usage to their tickets, each
// showing what's left to do. Record on this computer turns recording on through a dialog previewing the lines added to
// the user's Claude Code settings: a GET opens it, and only the page's own POST turns recording on
// (architecture-security.md). The command-line recorder's instructions are kept, collapsed, under Other ways to
// record. Reached from Agent setups' Usage per ticket section, not the sidebar. A build without cost holds none of it:
// it is reached through agentSetupsScreen.ts, which that build swaps.

/** Where the page is served, linked from Agent setups' Usage per ticket section. */
export const RECORDING_USAGE_PATH = `${AGENT_SETUPS_PATH}/recording-usage`

/** The page with its Turn on recording dialog open, as a GET reaches it. */
export const TURN_ON_DIALOG = { name: 'dialog', value: 'turn-on' } as const

/** Where the page's own forms post: turning recording on, stopping it, and saving a recording token. */
export const RECORDING_FORMS = {
  turnOn: `${RECORDING_USAGE_PATH}/turn-on`,
  stop: `${RECORDING_USAGE_PATH}/stop`,
  dismiss: `${RECORDING_USAGE_PATH}/dismiss`,
  token: TOKEN_FORM_PATH,
  ...POSTING_FORMS,
} as const

const HEADER: PageHeader = {
  context: 'Agent setups',
  heading: 'Recording usage',
  lede: 'Recording measures what each ticket really took: every Claude Code session you end on a ticket’s branch counts on that ticket, so usage per ticket comes from your own work, not typed guesses.',
}

/** What the page shows: the record and harness the recorder writes, recording's state where the app can switch it, and whether the dialog is open. */
export interface RecordingUsageScreen {
  view: RecordingUsageView
  /** None in a build that can't change Claude Code's settings: the browser build. */
  recording?: RecordingState
  /** The past sessions turning recording on would record, counted as the dialog opens. */
  past?: PastSessions
  dialogOpen: boolean
  /** Each connected team's posting, where the app can keep recording tokens. */
  posting?: readonly TeamPosting[]
  /** A recording token the page's form gave that wasn't saved, and why. */
  tokenRefused?: TokenRefused
  /** The run id of a refused usage comment whose Remove asks first. */
  removing?: string
}

/** The page. */
export function renderRecordingUsageScreen({ view, recording, past, dialogOpen, posting, tokenRefused, removing }: RecordingUsageScreen): string {
  const steps = [
    step('record', 'Record on this computer', recordStep(recording, view.mixed)),
    step('post', 'Post to your tickets', postStep(posting, tokenRefused)),
    step(
      'ci',
      'Write CI runs’ usage to their tickets <span class="optional">Optional</span>',
      '<p>Coming next: one step to paste after your agent’s step in GitHub Actions, so CI runs record their usage too.</p>',
    ),
  ]
  const dialog =
    dialogOpen && recording && recording.kind !== 'on' ? turnOnDialog(recording, past) : removing !== undefined ? removeDialog(posting, removing) : ''
  const main = `    <section class="recording" aria-labelledby="recording-how">
      <h2 id="recording-how">How it works</h2>
      <p>When a Claude Code session ends, a hook writes each response’s tokens into a ledger on this computer, labelled with the ticket its branch names, or none. It reads only token counts, never what you typed or what Claude wrote, and keeps neither your branch nor your paths.</p>
    </section>
    <ol class="recording-steps">
${steps.join('\n')}
    </ol>
${dialog}    <details class="recording">
      <summary>Other ways to record</summary>
${otherWays(view)}
    </details>
    <p><a href="${AGENT_SETUPS_PATH}">Back to Agent setups</a></p>
    <style>${RECORDING_USAGE_STYLE}</style>`
  return htmlPage(AGENT_SETUPS_PATH, HEADER, main, { sidebar: { agentSetups: true }, title: 'Recording usage' })
}

/** One step of the checklist, named by its heading. */
function step(id: string, heading: string, body: string): string {
  return `      <li><section class="recording-step" aria-labelledby="step-${id}">
        <h2 id="step-${id}">${heading}</h2>
        ${body}
      </section></li>`
}

/**
 * Record on this computer: Turn on recording where it is off; the last run, what recording counts, and Stop recording
 * where it is on; and where it broke, why, with the lines putting it back. Above each, a file newer than this app
 * reads, and what the app found of the hook's files. `mixed`: the tickets worked with mixed setups, as Agent setups
 * counts them.
 */
function recordStep(recording: RecordingState | undefined, mixed: number | undefined): string {
  if (recording === undefined) {
    return '<p>Recording needs the Forecaster app on your computer: the browser build can’t add the hook to your Claude Code settings.</p>'
  }
  const above = `${newerSaid(recording.newer)}${foundSaid(recording.found)}`
  if (recording.kind === 'on') {
    const { last } = recording
    const ran = last
      ? `<p>Last run recorded ${escapeHtml(shownAt(last.at))}, ${last.ticket ? `on ${escapeHtml(last.ticket)}` : 'on no ticket'}.</p>`
      : '<p>No run recorded yet.</p>'
    return `${above}<p class="recording-on">On: each Claude Code session you end is recorded in this computer’s ledger.</p>
        ${ran}
        ${recording.counts ? countsSaid(recording.counts, mixed) : ''}
        ${keptSaid(recording.keptMonths)}
        <form method="post" action="${RECORDING_FORMS.stop}"><button type="submit">Stop recording</button></form>
        <p class="hint">Stopping removes the hook’s entry from ${code(recording.settings)} and nothing else. What’s recorded stays in the ledger.</p>`
  }
  if (recording.kind === 'broken') {
    return `${above}<p role="alert">${brokenSaid(recording)}</p>
        <p>Putting it back writes these lines to the ${code('hooks.SessionEnd')} of ${code(recording.settings)}, in place of the hook’s entry there, keeping everything else:</p>
        <figure aria-label="The corrected lines"><pre><code>${escapeHtml(recording.adds)}</code></pre></figure>
        <form method="post" action="${RECORDING_FORMS.turnOn}"><button type="submit">Put the hook back</button></form>
        ${keptSaid(recording.keptMonths)}`
  }
  const unreadable =
    recording.kind === 'unreadable'
      ? `<p role="alert">Your Claude Code settings, ${code(recording.settings)}, were left alone. ${escapeHtml(recording.why)} Fix the file, then turn recording on.</p>\n        `
      : ''
  return `${above}${unreadable}<p>Adds one hook to your own Claude Code settings, never a repo’s, that records each session when it ends.</p>
        <a class="recording-button" href="${RECORDING_USAGE_PATH}?${TURN_ON_DIALOG.name}=${TURN_ON_DIALOG.value}">Turn on recording</a>
        ${keptSaid(recording.keptMonths)}`
}

/**
 * What recording counts (spec #489, story 36): what wasn't recorded, the turns held by the Claude Code version that
 * wrote them, the lines lost and the tickets worked with mixed setups; and apart from those, the lines recorded with no
 * ticket, those from repos no team connects among them, which aren't missed: they count here, and are never posted.
 */
function countsSaid({ held, lost, noTicket }: Extract<Counts, { status: 'counted' }>, mixed = 0): string {
  const missed: string[] = []
  const turns = held.reduce((sum, { turns }) => sum + turns, 0)
  if (turns > 0) {
    const by = held.map(({ version, turns }) => `${turns} ${version === undefined ? 'by a version it doesn’t name' : `written by Claude Code ${escapeHtml(version)}`}`)
    missed.push(
      `${plural(turns, 'turn')} held, in a form this app doesn’t read yet: ${by.join(', ')}. They wait in Claude Code’s transcripts, and are recorded once an update of the app reads them.`,
    )
  }
  if (lost > 0) missed.push(`${plural(lost, 'line')} lost: ${lost === 1 ? 'a transcript line that wasn’t' : 'transcript lines that weren’t'} JSON, skipped for good.`)
  if (mixed > 0) missed.push(`${plural(mixed, 'ticket')} worked with mixed setups and not counted for any.`)
  const notRecorded =
    missed.length === 0
      ? '<p>Not recorded: nothing. Every response in the transcripts Claude Code keeps is in the ledger.</p>'
      : `<p>Not recorded:</p>
          <ul>${missed.map((line) => `<li>${line}</li>`).join('')}</ul>`
  const among = noTicket.unconnected > 0 ? `, ${noTicket.unconnected} of them from repos no team connects` : ''
  const kept =
    noTicket.lines === 0
      ? ''
      : `
          <p>Recorded with no ticket: ${plural(noTicket.lines, 'response')}${among}. They count in this computer’s usage, kept here and never posted.</p>`
  return `<div class="recording-counts" aria-label="What recording counts">
          ${notRecorded}${kept}
        </div>`
}

/** Why recording broke, as the page says it. */
function brokenSaid(broken: Extract<RecordingState, { kind: 'broken' }>): string {
  const settings = code(broken.settings)
  switch (broken.why) {
    case 'removed':
      return `Recording stopped: the hook’s entry was taken out of ${settings}, so the sessions you end aren’t recorded.`
    case 'noTimeout':
      return `The hook’s entry in ${settings} lost its ${code('"timeout"')}, so a slow tracker could hold up the end of a session.`
    case 'lowerTimeout':
      return `The hook’s entry in ${settings} has ${code(`"timeout": ${broken.timeout}`)}, less than the 10 seconds the hook may take, so Claude Code can stop it before it records.`
    case 'nodeGone':
      return `Recording stopped: the hook’s entry runs Node at ${code(broken.node)}, which isn’t there any more, so the sessions you end aren’t recorded.`
    case 'loose':
      return `Other users of this computer can write ${broken.loose.map(code).join(', ')}, and Forecaster couldn’t make that yours alone, so someone else could change what runs when your sessions end. Make it writable by you alone, then put the hook back.`
  }
}

/** A file newer than this app reads: recording stops here until the app is updated. */
function newerSaid(newer: string | undefined): string {
  if (newer === undefined) return ''
  return `<p role="alert">Update the app: ${code(newer)} was written by a newer Forecaster than this one. Until you update, the hook records and posts nothing, leaving each session for the newer app to sweep up.</p>
        `
}

/** What the app found of the hook's files since the user last dismissed it: each changed on disk, or tightened. */
function foundSaid(found: readonly HookFinding[]): string {
  if (found.length === 0) return ''
  const each = found.map((one) => {
    const name = one.file.endsWith('.node') ? 'keychain addon' : 'script'
    if (one.kind === 'tightened') {
      return `<p>Other users could write ${code(one.file)}. Forecaster made it yours alone, ${escapeHtml(shownAt(one.foundAt))}.</p>`
    }
    return `<div role="alert" class="recording-found"><p>The hook’s ${name} changed on disk since Forecaster wrote it. Found ${escapeHtml(shownAt(one.foundAt))}, as the app started, and replaced with the app’s own copy.</p>
          <details><summary>Details</summary><p>Path: ${code(one.file)}</p><p>sha256 of the changed file: ${code(one.sha256)}</p></details></div>`
  })
  return `${each.join('\n        ')}
        <form method="post" action="${RECORDING_FORMS.dismiss}"><button type="submit">Dismiss</button></form>
        `
}

/** How long the ledger is kept, beside how long Claude Code keeps its own transcripts. */
function keptSaid(months: number): string {
  return `<p class="hint">The ledger keeps ${plural(months, 'month')} of usage, by whole months. Claude Code keeps its own transcripts 30 days by default, so the ledger is the only long-term history of your usage on this computer.</p>`
}

/** The Turn on recording dialog: the lines added and the past sessions recorded, with Turn on recording and Cancel; or why the settings are left alone. */
function turnOnDialog(recording: Exclude<RecordingState, { kind: 'on' }>, past: PastSessions | undefined): string {
  const body =
    recording.kind === 'off' || recording.kind === 'broken'
      ? `<p>Forecaster backs up ${code(recording.settings)} as ${code('settings.json.forecaster-backup')}, then adds these lines to its ${code('hooks.SessionEnd')}, keeping everything else:</p>
        <figure aria-label="The lines added"><pre><code>${escapeHtml(recording.adds)}</code></pre></figure>
        <p>It runs this app’s Node and the hook’s script by their paths, and stops after 10 seconds, so a session’s end is never held up for long.</p>
        ${pastSaid(past)}
        <form method="post" action="${RECORDING_FORMS.turnOn}"><button type="submit" class="primary">Turn on recording</button> <a href="${RECORDING_USAGE_PATH}">Cancel</a></form>`
      : `<p role="alert">${code(recording.settings)} was left alone. ${escapeHtml(recording.why)}</p>
        <p><a href="${RECORDING_USAGE_PATH}">Cancel</a></p>`
  return `    <dialog open aria-labelledby="turn-on-heading" class="recording-dialog">
        <h2 id="turn-on-heading">Turn on recording</h2>
        ${body}
    </dialog>
`
}

/** The past sessions turning recording on records, as the dialog counts them. */
function pastSaid(past: PastSessions | undefined): string {
  if (past === undefined) return ''
  if (past.status === 'stopped') {
    return `<p role="alert">Past sessions can’t be counted: ${code(past.file)} ${past.why === 'newer' ? 'is newer than this app reads. Update the app' : 'can’t be read'}.</p>`
  }
  if (past.sessions === 0) return '<p>Claude Code keeps no past sessions to record.</p>'
  const { sessions, tickets, noTicket, oldest } = past
  const back = oldest === undefined ? '' : `, back to ${oldest.slice(0, 10)}`
  return `<p>It also records the sessions Claude Code still keeps: ${plural(sessions, 'session')} on ${plural(tickets, 'ticket')}, ${noTicket} of them on no ticket${back}.</p>`
}

const plural = (count: number, noun: string): string => `${count} ${noun}${count === 1 ? '' : 's'}`

/** An instant as the page shows it: `2026-12-20 09:00 UTC`. */
const shownAt = (at: string): string => `${at.slice(0, 10)} ${at.slice(11, 16)} UTC`

const code = (text: string): string => `<code>${escapeHtml(text)}</code>`

/** The command-line recorder, for headless runs scripted outside Claude Code's transcripts (spec #451). */
function otherWays({ marker, harness, example }: RecordingUsageView): string {
  const efforts = harness.efforts.map(code).join(', ')
  const command = `claude -p "Build ticket 123" --output-format json \\
  | node dist/recordUsage.js --ticket 123 --harness ${harness.harness} \\
      --harness-version "$(claude --version | cut -d' ' -f1)" --effort high`
  const args: [string, string][] = [
    [
      '--ticket',
      'The run’s ticket: on GitHub its number (<code>123</code>, the repo you run it in), <code>owner/repo#123</code> or its URL; on Jira its key (<code>SHOP-123</code>).',
    ],
    ['--harness', `${code(harness.harness)}, for ${escapeHtml(harness.name)}, the one harness it records.`],
    ['--harness-version', `The version of ${escapeHtml(harness.name)} the run used, as <code>claude --version</code> gives it.`],
    ['--effort', `The effort the run used, one of ${efforts}.`],
    ['--timestamp', 'Optional: when the run was recorded, a UTC instant such as <code>2026-12-06T09:00:00Z</code>; now, unless given.'],
    ['--print', 'Optional: print the record without posting it.'],
  ]
  const rows = args.map(([name, said]) => `            <tr><th scope="row">${code(name)}</th><td>${said}</td></tr>`).join('\n')
  return `      <p>A headless run scripted outside Claude Code’s transcripts can pipe its output to the command-line recorder, run with Node from the folder Forecaster is built in. It reads the run’s <code>result</code> event on stdin and posts a comment opening with ${code(marker)}: on GitHub through <code>gh issue comment</code>; on Jira as the account and token in <code>FORECASTER_JIRA_SITE</code>, <code>FORECASTER_JIRA_EMAIL</code> and <code>FORECASTER_JIRA_TOKEN</code>.</p>
      <pre><code>${escapeHtml(command)}</code></pre>
      <table class="recording-args" aria-label="The recorder’s arguments">
        <tbody>
${rows}
        </tbody>
      </table>
      <pre aria-label="An example record"><code>${escapeHtml(example)}</code></pre>`
}

/** The screen's style, as the page holds it; the web build's CSP hashes it (#541). */
export const RECORDING_USAGE_STYLE = `
    section.recording, details.recording, section.recording-step { display: flex; flex-direction: column; gap: 12px; max-width: 760px; }
    section.recording h2, section.recording-step h2, dialog.recording-dialog h2 { margin: 0; font-size: 20px; }
    section.recording p, section.recording-step p, details.recording p, dialog.recording-dialog p { margin: 0; line-height: 1.5; }
    ol.recording-steps { display: flex; flex-direction: column; gap: 24px; margin: 0; padding-left: 24px; }
    section.recording-step .optional { font-size: 13px; font-weight: 400; color: var(--muted); }
    section.recording-step .hint { font-size: 13px; color: var(--muted); }
    section.recording-step [role='alert'] { padding: 12px 16px; border: 1px solid var(--hairline); border-left: 4px solid var(--ink); border-radius: 6px; }
    section.recording-step div.recording-found, section.recording-step div.recording-counts { display: flex; flex-direction: column; gap: 8px; }
    section.recording-step div.recording-counts ul { margin: 0; padding-left: 20px; line-height: 1.5; }
    section.recording-step figure { margin: 0; }
    section.recording-step pre { margin: 0; padding: 12px 16px; background: var(--sidebar); border: 1px solid var(--hairline); border-radius: 6px; white-space: pre-wrap; overflow-wrap: anywhere; font-family: var(--mono); font-size: 12px; }
    section.recording-step code { overflow-wrap: anywhere; }
    details.recording summary { cursor: pointer; font-weight: 600; }
    a.recording-button, section.recording-step button, dialog.recording-dialog button { align-self: flex-start; display: inline-flex; align-items: center; min-height: 40px; padding: 0 18px; border: 1px solid var(--ink); border-radius: 6px; background: var(--page); color: var(--ink); font-size: 14px; font-weight: 600; text-decoration: none; cursor: pointer; }
    a.recording-button, dialog.recording-dialog button.primary { background: var(--ink); color: var(--page); }
    dialog.recording-dialog { position: fixed; inset: 0; margin: auto; display: flex; flex-direction: column; gap: 12px; max-width: 640px; padding: 24px; border: 1px solid var(--hairline); border-radius: 8px; background: var(--page); color: var(--ink); box-shadow: 0 0 0 100vmax rgb(0 0 0 / 0.35); }
    dialog.recording-dialog figure { margin: 0; }
    dialog.recording-dialog pre { white-space: pre-wrap; overflow-wrap: anywhere; }
    dialog.recording-dialog form { display: flex; align-items: center; gap: 16px; }
    section.recording pre, details.recording pre, dialog.recording-dialog pre { margin: 0; padding: 12px 16px; background: var(--sidebar); border: 1px solid var(--hairline); border-radius: 6px; overflow-x: auto; font-family: var(--mono); font-size: 12px; }
    table.recording-args { border-collapse: collapse; }
    table.recording-args th { text-align: left; vertical-align: top; padding: 6px 16px 6px 0; white-space: nowrap; font-weight: 400; }
    table.recording-args td { padding: 6px 0; line-height: 1.5; }
${RECORDING_POST_STYLE}`

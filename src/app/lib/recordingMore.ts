import type { RecordingUsageView } from '../../forecast/index.js'
import type { RecordingState } from '../recordingSwitch.js'
import { escapeHtml } from '../html.js'
import { missedSaid, noTicketSaid } from './recordingCounts.js'
import { closed, code, copyable, plural } from './recordingParts.js'

// Behind recordingUsage.ts: the sections at the page's foot that say more, each closed until opened: how recording
// works and what it keeps, what the recording token can do, and the command-line recorder.

/** How recording works, what it keeps and posts, how long for, and what Stop recording leaves; where it is on, what has no ticket, or that nothing was missed. */
export function howSaid(recording: RecordingState): string {
  const counts = recording.kind === 'on' ? recording.counts : undefined
  const nothingMissed = counts && missedSaid(counts) === '' ? '<p>Nothing was missed in the sessions whose transcripts Claude Code still keeps.</p>' : ''
  const kept =
    recording.kind === 'unusable'
      ? ''
      : `<p>The ledger keeps ${plural(recording.keptMonths, 'month')} of usage, in whole months. A month with usage still to post is kept until that usage is posted. Claude Code keeps its transcripts for 30 days by default, so the ledger is the only long-term history of your usage on this computer.</p>`
  return closed(
    'How it works and what it keeps',
    `<p>When a Claude Code session ends, a hook reads its transcript. It adds each response’s token counts to a ledger on this computer, with the time, the model, the effort, Claude Code’s version, the session id and any ticket its branch names. The hook needs Claude Code 2.1.139 or later.</p>
        <p>The ledger never keeps what you typed, what Claude wrote or your branch’s name. A file beside it keeps each transcript’s path and how far the hook has read. That path includes the name of the folder you worked in, which may contain the branch’s name.</p>
        <p>Nothing is posted until you save a recording token. Then each ticket gets a comment with its token counts, the model, Claude Code’s version, the effort, a time and a run id. The comment has no path, branch name or session id.</p>
        ${kept}
        <p>Stop recording removes the hook’s entry from ${code(recording.settings)} and leaves your other settings as they are. What’s already recorded stays in the ledger. If you saved a recording token, it stays saved. Forecaster still tries to post the usage already recorded each time it starts.</p>
        ${nothingMissed}${counts ? noTicketSaid(counts) : ''}`,
  )
}

/** Why the recording token is one of its own, what GitHub lets it do, and where it is kept. */
export function tokenSaid(): string {
  return closed(
    'What the recording token can do',
    `<p>The recording token posts usage comments. It can also edit, label and close the repo’s issues, because GitHub has no permission narrower than Issues: Read and write. Forecaster takes only a fine-grained token, which starts with ${code('github_pat_')}.</p>
        <p>The recording token is kept only in this computer’s keychain. Recording has its own token because the hook runs at the end of every session. Your connection’s token stays read-only and never posts. Forecaster and its hook never use your ${code('gh')} sign-in.</p>`,
  )
}

/** The command-line recorder, for headless runs scripted outside Claude Code's transcripts (spec #451). */
export function otherWaysSaid({ marker, harness, example }: RecordingUsageView): string {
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
  return closed(
    'Other ways to record',
    `<p>For headless runs you script yourself, you can pipe the output to the command-line recorder. Run it with Node from the folder Forecaster is built in. It reads the run’s <code>result</code> event on stdin and posts a comment that starts with ${code(marker)}. On GitHub it posts through <code>gh issue comment</code>. On Jira it uses the account and token in <code>FORECASTER_JIRA_SITE</code>, <code>FORECASTER_JIRA_EMAIL</code> and <code>FORECASTER_JIRA_TOKEN</code>.</p>
      ${copyable('The recorder’s command', command)}
      <table class="recording-args" aria-label="The recorder’s arguments">
        <tbody>
${rows}
        </tbody>
      </table>
      ${copyable('An example record', example)}`,
  )
}

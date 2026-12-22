import type { Counted } from '../recordingSwitch.js'
import { escapeHtml } from '../html.js'
import { plural } from './recordingParts.js'

// Behind recordingUsage.ts: what recording counts once it is on (spec #489, story 36; #608).
// What wasn't recorded shows in Record on this computer, only where there is any; the rest under How it works.

/**
 * What wasn't recorded: the turns held, by the Claude Code version of the turn each read stopped at and the
 * lines lost, and the sessions whose transcripts can't be read. Nothing where nothing was missed.
 */
export function missedSaid({ held, lost, unread = 0 }: Counted): string {
  const missed: string[] = []
  const turns = held.reduce((sum, { turns }) => sum + turns, 0)
  if (turns > 0) {
    const by = held.map(
      ({ version, turns }) => `${version === undefined ? 'by a version it doesn’t name' : `by Claude Code ${escapeHtml(version)}`} (${turns})`,
    )
    missed.push(
      `${plural(turns, 'turn')} held, waiting behind turns this app can’t read yet, written ${by.join(', ')}. They wait in Claude Code’s transcripts, and are recorded once an update of the app reads them.`,
    )
  }
  if (lost > 0)
    missed.push(`${plural(lost, 'line')} lost: ${lost === 1 ? 'a transcript line that wasn’t' : 'transcript lines that weren’t'} JSON, skipped for good.`)
  if (unread > 0)
    missed.push(`${plural(unread, 'session')} not read: a transcript, or the folder holding it, can’t be opened. Forecaster tries again each time it starts.`)
  if (missed.length === 0) return ''
  return `<div class="recording-counts">
          <p>Not recorded, in the sessions whose transcripts Claude Code still keeps:</p>
          <ul>${missed.map((line) => `<li>${line}</li>`).join('')}</ul>
        </div>`
}

/** The lines recorded with no ticket, those from repos no team connects among them: they count here, and are never posted. */
export function noTicketSaid({ noTicket }: Counted): string {
  if (noTicket.lines === 0) return ''
  const among = noTicket.unconnected > 0 ? `, ${noTicket.unconnected} of them from repos no team connects` : ''
  return `<p>Recorded with no ticket: ${plural(noTicket.lines, 'response')}${among}. They count in this computer’s usage, kept here and never posted. Which repo a response came from is known only while its session’s transcript is kept.</p>`
}

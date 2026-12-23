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
    const [are, them, transcripts] = turns === 1 ? ['is', 'it', 'transcript'] : ['are', 'them', 'transcripts']
    const by = held.map(({ version, turns }) => `${version === undefined ? 'unknown version' : escapeHtml(version)} (${turns} waiting)`)
    missed.push(
      `${plural(turns, 'turn')} ${are} waiting, because Forecaster can’t yet read ${them} or a turn before ${them}. Reading stopped at turns from ${held.length === 1 ? 'this version' : 'these versions'} of Claude Code: ${by.join(', ')}. An update to Forecaster can record ${them} while Claude Code still keeps the ${transcripts}.`,
    )
  }
  if (lost > 0)
    missed.push(`${plural(lost, 'transcript line')} ${lost === 1 ? 'was' : 'were'} lost for good, because ${lost === 1 ? 'it wasn’t' : 'they weren’t'} JSON.`)
  const said: string[] = []
  if (missed.length > 0) {
    said.push(`<p>In the sessions whose transcripts Claude Code still keeps, some usage hasn’t been recorded:</p>
          <ul>${missed.map((line) => `<li>${line}</li>`).join('')}</ul>`)
  }
  if (unread > 0) {
    said.push(
      '<p>Some sessions may not be fully recorded, because Forecaster can’t open their transcripts or folders. Forecaster tries again each time it starts.</p>',
    )
  }
  if (said.length === 0) return ''
  return `<div class="recording-counts">
          ${said.join('\n          ')}
        </div>`
}

/** The lines recorded with no ticket, those from repos no team connects among them: they count here, and are never posted. */
export function noTicketSaid({ noTicket }: Counted): string {
  if (noTicket.lines === 0) return ''
  const among = noTicket.unconnected > 0 ? `, ${noTicket.unconnected} of them from repos no team connects` : ''
  return `<p>${plural(noTicket.lines, 'response')} ${noTicket.lines === 1 ? 'was' : 'were'} recorded with no ticket${among}. This usage counts on this computer and is never posted. Forecaster knows a response’s repo only while Claude Code keeps its transcript.</p>`
}

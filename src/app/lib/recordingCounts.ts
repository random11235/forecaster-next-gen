import type { Counts } from '../recordingSwitch.js'
import { escapeHtml } from '../html.js'

// Behind recordingUsage.ts: what Record on this computer counts once recording is on (spec #489, story 36; #608).

/**
 * What recording counts (spec #489, story 36): what wasn't recorded, the turns held by the Claude Code version that
 * wrote them, the lines lost and the tickets worked with mixed setups; and apart from those, the lines recorded with no
 * ticket, those from repos no team connects among them, which aren't missed: they count here, and are never posted.
 */
export function countsSaid({ held, lost, noTicket }: Extract<Counts, { status: 'counted' }>, mixed = 0): string {
  const missed: string[] = []
  const turns = held.reduce((sum, { turns }) => sum + turns, 0)
  if (turns > 0) {
    const by = held.map(
      ({ version, turns }) => `${turns} ${version === undefined ? 'by a version it doesn’t name' : `written by Claude Code ${escapeHtml(version)}`}`,
    )
    missed.push(
      `${plural(turns, 'turn')} held, in a form this app doesn’t read yet: ${by.join(', ')}. They wait in Claude Code’s transcripts, and are recorded once an update of the app reads them.`,
    )
  }
  if (lost > 0)
    missed.push(`${plural(lost, 'line')} lost: ${lost === 1 ? 'a transcript line that wasn’t' : 'transcript lines that weren’t'} JSON, skipped for good.`)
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

const plural = (count: number, noun: string): string => `${count} ${noun}${count === 1 ? '' : 's'}`

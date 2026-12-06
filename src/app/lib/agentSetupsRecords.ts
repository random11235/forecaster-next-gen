import type { AgentSetupsView, RecordsShown } from '../../forecast/index.js'
import { AGENT_SETUPS_PATH, escapeHtml, formatDate } from '../html.js'

// Behind agentSetupsScreen.ts: the usage records read from the tracker (ticket #461), above the list: when they were
// last read, "Read records again", and the records matching no setup or that couldn't be read, linking their tickets.
// Reached only through agentSetupsScreen.ts, which a build without cost swaps for a stub, so it holds none of this.

/** Where "Read records again" posts. */
export const READ_RECORDS_PATH = `${AGENT_SETUPS_PATH}/read-records`

/** An instant's date, as the screens say it: 6 Dec 2026. */
const day = (instant: string): string => formatDate(instant.slice(0, 10))

/** `count` records, and what they do, singular or plural: "1 record matches", "3 records match". */
const records = (count: number, one: string, many: string): string => `${count} ${count === 1 ? `record ${one}` : `records ${many}`}`

/** The notes on the records read: those matching no setup, and those that couldn't be read, linking their tickets. */
function notes({ unmatched, unreadable }: RecordsShown): string {
  const lines: string[] = []
  if (unmatched > 0) lines.push(`${records(unmatched, 'matches', 'match')} no setup.`)
  if (unreadable.count > 0) {
    const tickets = unreadable.tickets.map(({ url, name }) => `<a href="${escapeHtml(url)}">${escapeHtml(name)}</a>`).join(', ')
    lines.push(`${records(unreadable.count, 'couldn’t', 'couldn’t')} be read: ${tickets}.`)
  }
  return lines.map((line) => `\n      <p class="records-note">${line}</p>`).join('')
}

/** When usage records were last read, why the last read failed, the notes on them, and "Read records again"; nothing in the browser build, which reads none. */
export function recordsReadLine({ records: shown, form }: AgentSetupsView): string {
  if (!shown) return ''
  const read =
    shown.readAt === undefined ? 'Usage records haven’t been read from the tracker yet.' : `Usage records last read from the tracker on ${day(shown.readAt)}.`
  const failed =
    shown.failed === undefined
      ? ''
      : ` <span class="warning">⚠ The read on ${day(shown.failed.at)} failed: ${escapeHtml(shown.failed.reason)}. The records read before are kept.</span>`
  const setup = form ? `<input type="hidden" name="setup" value="${form.id}">` : ''
  return `
    <form class="records-read" method="post" action="${READ_RECORDS_PATH}">
      <p>${read}${failed}</p>${notes(shown)}
      ${setup}<button type="submit">Read records again</button>
    </form>`
}

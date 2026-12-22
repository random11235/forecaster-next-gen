import type { AgentSetupsView, RecordsShown, UnmatchedSetup } from '../../forecast/index.js'
import { AGENT_SETUPS_PATH, escapeHtml, formatDate } from '../html.js'

// Behind agentSetupsScreen.ts: the usage records read from the tracker (ticket #461), above the list: when they were
// last read, "Read records again", the records matching no setup, the tickets worked with mixed setups (#599), the
// runs left unspread (ADR 0012), and the records that couldn't be read, linking their tickets.
// Reached only through agentSetupsScreen.ts, which a build without cost swaps for a stub, so it holds none of this.

/** Where "Read records again" posts. */
export const READ_RECORDS_PATH = `${AGENT_SETUPS_PATH}/read-records`

/** Where Add a setup posts, as each group of records matching no setup does to add itself. */
export const ADD_SETUP_PATH = `${AGENT_SETUPS_PATH}/add`

/** An instant's date, as the screens say it: 6 Dec 2026. */
const day = (instant: string): string => formatDate(instant.slice(0, 10))

/** `count` records, and what they do, singular or plural: "1 record matches", "3 records match". */
const records = (count: number, one: string, many: string): string => `${count} ${count === 1 ? `record ${one}` : `records ${many}`}`

/**
 * The notes on the records read: those matching no setup, the tickets worked with mixed setups, the runs left
 * unspread on a parent with no finished leaf, this computer's ledger's responses naming no ticket, and those that couldn't be read, linking their tickets.
 */
function notes({ unmatched, unmatchedSetups, mixed, unspread, unreadable, noTicket = 0 }: RecordsShown): string {
  const lines: string[] = []
  if (unmatched > 0) lines.push(`${records(unmatched, 'matches', 'match')} no setup.${unmatchedSetups.map(offered).join('')}`)
  if (mixed > 0)
    lines.push(
      `${mixed === 1 ? '1 ticket was' : `${mixed} tickets were`} worked with mixed setups, so ${mixed === 1 ? 'it isn’t' : 'they aren’t'} counted for any setup.`,
    )
  if (unspread > 0) {
    lines.push(
      `${unspread === 1 ? '1 run' : `${unspread} runs`} on a parent ticket, such as a spec, won’t count for any setup until one of its tickets finishes.`,
    )
  }
  if (noTicket > 0) {
    lines.push(
      `${noTicket === 1 ? '1 response' : `${noTicket} responses`} in this computer’s ledger ${noTicket === 1 ? 'has' : 'have'} no ticket, so ${noTicket === 1 ? 'it doesn’t' : 'they don’t'} count in any ticket’s usage.`,
    )
  }
  if (unreadable.count > 0) {
    const tickets = unreadable.tickets.map(({ url, name }) => `<a href="${escapeHtml(url)}">${escapeHtml(name)}</a>`).join(', ')
    lines.push(`${records(unreadable.count, 'couldn’t', 'couldn’t')} be read: ${tickets}.`)
  }
  return lines.map((line) => `\n      <p class="records-note">${line}</p>`).join('')
}

/** A group of records matching no setup, the `index`th, offered as a setup: its button posts the form `addForm` gives. */
const offered = ({ name, runs }: UnmatchedSetup, index: number): string =>
  ` <span class="unmatched-setup">${escapeHtml(name)}, ${runs} ${runs === 1 ? 'run' : 'runs'}: <button type="submit" form="add-unmatched-${index}">Add this setup</button></span>`

/** The `index`th group's form, outside the records' own: Add a setup's fields, posted as they are, metered. */
const addForm = ({ harness, effort, provider, model }: UnmatchedSetup, index: number): string => {
  const field = (key: string, value: string) => `<input type="hidden" name="${key}" value="${escapeHtml(value)}">`
  const fields = [field('harness', harness), field('effort', effort), field('provider', provider), field('model', model)].join('')
  return `
    <form method="post" action="${ADD_SETUP_PATH}" id="add-unmatched-${index}" hidden>${fields}</form>`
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
    </form>${shown.unmatched > 0 ? shown.unmatchedSetups.map(addForm).join('') : ''}`
}

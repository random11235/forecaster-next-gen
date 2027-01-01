import type { AgentSetupForm, MeasuredUsageShown, TokenKind } from '../../forecast/index.js'
import { AGENT_SETUPS_PATH } from '../html.js'
import { KIND_NAMES } from './agentSetupsPrices.js'
import { radios } from './inputSection.js'

// Behind agentSetupsScreen.ts: usage per ticket's source (ticket #463), Typed or Measured, in 03 Usage per ticket: the
// measured tickets' count and average while Measured is chosen, the note below 5 measured tickets, the fallback, and
// the "reads differently" chip offering to follow the records. Nothing in the browser build, which reads no tracker.
// Reached only through agentSetupsScreen.ts, which a build without cost swaps for a stub, so it holds none of this.

/** Where usage's source posts. */
export const USAGE_SOURCE_PATH = `${AGENT_SETUPS_PATH}/usage-source`

const SOURCES = { typed: 'Typed', measured: 'Measured' } as const
const KIND_ORDER = Object.keys(KIND_NAMES) as TokenKind[]

/** A number of tokens as the screen says it: 12,500. */
const tokensSaid = (tokens: number): string => Math.round(tokens).toLocaleString('en-US')

/** The measured average per ticket of each kind, as one line. */
const averageSaid = (average: Record<TokenKind, number>): string => KIND_ORDER.map((kind) => `${KIND_NAMES[kind]} ${tokensSaid(average[kind])}`).join(' · ')

/** "1 ticket", "3 tickets". */
const ticketsSaid = (count: number): string => `${count} ${count === 1 ? 'ticket' : 'tickets'}`

/**
 * The Source of usage per ticket, above the typed ranges: Typed or Measured once offered, with the measured count
 * and average while Measured is chosen; below that, how many tickets are measured; and, Measured chosen with too
 * few, that the typed ranges are used.
 */
export function usageSourceLines({ id, usageSource, measured }: AgentSetupForm): string {
  if (!measured) return ''
  const { tickets, offeredFrom, average, fallsBack } = measured
  const offered = tickets >= offeredFrom
  const choice =
    offered || usageSource === 'measured'
      ? `
        <form method="post" action="${USAGE_SOURCE_PATH}">
          <input type="hidden" name="setup" value="${id}">
${radios('source', 'Source', ['typed', 'measured'] as const, usageSource, (source) => SOURCES[source])}
          <div class="actions"><button type="submit">Save source</button></div>
        </form>`
      : ''
  // With Typed chosen, the forecast uses the typed ranges, so the measured count and average aren't said (ticket #589);
  // below the offer, how many are measured still is, saying when Measured is offered. Falling back, the warning below
  // says how many are measured.
  const saysMeasured = usageSource === 'measured'
  const counted =
    offered && saysMeasured
      ? `Measured from the ${ticketsSaid(tickets)} finished most recently.`
      : offered || fallsBack
        ? ''
        : `${tickets} of ${offeredFrom} tickets measured: Measured is offered from ${offeredFrom}.`
  const averaged = average && saysMeasured ? ` On average a ticket took ${averageSaid(average)} tokens.` : ''
  const hint = `${counted}${averaged}`.trim()
  const hinted = hint ? `\n        <p class="hint measured">${hint}</p>` : ''
  const fallback = fallsBack
    ? `\n        <p class="warning">⚠ ${tickets} of ${offeredFrom} tickets measured: Measured needs ${offeredFrom}, so the typed ranges are used.</p>`
    : ''
  return `${choice}${hinted}${fallback}${recordsReadDifferently({ id, usageSource, measured })}`
}

/** The "reads differently" chip on the typed ranges, offering to follow the records; and the form it posts, outside the ranges' own. */
function recordsReadDifferently({ id, usageSource, measured }: Pick<AgentSetupForm, 'id' | 'usageSource' | 'measured'>): string {
  if (!measured?.readsDifferently || usageSource === 'measured' || !measured.average) return ''
  return `
        <details class="reads-differently">
          <summary><span class="dot" aria-hidden="true"></span>The records read differently</summary>
          <div class="reads-differently-panel">
            <p>${followSaid(measured)}</p>
            <div class="reads-differently-actions"><button type="submit" form="follow-records" class="primary">Follow the records</button></div>
          </div>
        </details>
        <form method="post" action="${USAGE_SOURCE_PATH}" id="follow-records"><input type="hidden" name="setup" value="${id}"><input type="hidden" name="source" value="measured"></form>`
}

const followSaid = ({ tickets, average }: MeasuredUsageShown): string =>
  `The ${ticketsSaid(tickets)} measured took ${average ? averageSaid(average) : ''} tokens on average, outside the typed ranges.`

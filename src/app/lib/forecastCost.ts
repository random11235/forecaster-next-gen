import type { CostShown, SetupNeed } from '../../forecast/index.js'
import { AGENT_SETUPS_PATH, escapeHtml } from '../html.js'

// The cost on the Milestone forecast screen (spec #451, variant B): the costed setup's bill beside each date, its
// setup and plan under the headline, and the side column's Agent setup section. With no cost, each draws nothing, so
// the screen is as it is without cost.

type Costed = Extract<CostShown, { kind: 'costed' }>

/** An amount in US dollars: whole dollars from $100, cents below, so a small bill doesn't read as $0. */
export function dollars(amount: number): string {
  const whole = amount >= 100
  return `$${amount.toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 })}`
}

/** What the costed setup bills at `percent`, or none. */
const billAt = (cost: CostShown | undefined, percent: number): number | undefined =>
  cost?.kind === 'costed' ? cost.costs.find((each) => each.percent === percent)?.dollars : undefined

/** The headline's cost, after its date: ", for no more than $584"; nothing with no cost. */
export function headlineCost(cost: CostShown | undefined, percent: number): string {
  const bill = billAt(cost, percent)
  return bill === undefined ? '' : `, for no more than <span class="cost">${dollars(bill)}</span>`
}

/** A date row's cost: " and bills no more than $412"; nothing with no cost. */
export function billsAt(cost: CostShown | undefined, percent: number): string {
  const bill = billAt(cost, percent)
  return bill === undefined ? '' : ` <span class="bills">and bills no more than <span class="cost">${dollars(bill)}</span></span>`
}

/** The Agent setups screen, at the costed setup's form. */
const setupPath = (setup: number): string => `${AGENT_SETUPS_PATH}?setup=${setup}`

const NEEDS: Record<SetupNeed, string> = { usage: 'usage per ticket', prices: 'prices' }

/**
 * The line under the headline: the costed setup and its plan, and what the cost covers; or, when it can't be costed,
 * what it needs, linking to Agent setups. Nothing with no cost.
 */
export function costLede(cost: CostShown | undefined): string {
  if (!cost) return ''
  const setup = escapeHtml(cost.setup.name)
  if (cost.kind === 'needs')
    return `<span class="warning">⚠ ${setup}, the costed setup, needs ${cost.needs.map((need) => NEEDS[need]).join(' and ')} before the forecast can be costed: <a href="${setupPath(cost.setup.id)}">Agent setups</a>.</span>`
  return `<span class="quiet">Costed with ${setup}, ${escapeHtml(cost.setup.plan)}. AI spend only. In US dollars.</span>`
}

/** The side column's Agent setup section, under Pace and Capacity, its Change linking to the costed setup; nothing with no cost. */
export function renderCostSide(cost: CostShown | undefined): string {
  if (!cost) return ''
  const body =
    cost.kind === 'needs'
      ? `        <p class="note">Needs ${cost.needs.map((need) => NEEDS[need]).join(' and ')} to be costed.</p>`
      : `${renderSplit(cost)}
        <p class="note per-ticket">${dollars(cost.perTicket.typical)} a ticket, typically; ${dollars(cost.perTicket.low)}–${dollars(cost.perTicket.high)}</p>`
  return `
        <section class="agent-setup" aria-label="Agent setup">
          <div class="heading"><h2>Agent setup</h2><a href="${setupPath(cost.setup.id)}">Change</a></div>
          <p class="note">${escapeHtml(cost.setup.name)} · ${escapeHtml(cost.setup.plan)}</p>
${body}
        </section>
        <style>${STYLE}</style>`
}

/** Each kind's shade in the split, by its place in it: the screen's bar colours, darkest last. */
const SHADES = ['var(--bar-light)', 'var(--bar)', 'var(--faint)', 'var(--link)']

/** The split by token kind: a bar whose every segment is named, and a legend naming each kind with its share, so colour never carries it alone. */
function renderSplit({ split }: Costed): string {
  const percent = (share: number): number => Math.round(share * 100)
  const segments = split
    .map(({ name, share }, at) =>
      share === 0
        ? ''
        : `<span class="segment" style="width: ${(share * 100).toFixed(2)}%; background: ${SHADES[at]}" title="${name}: ${percent(share)}%" aria-label="${name}: ${percent(share)}%"></span>`,
    )
    .join('')
  const legend = split
    .map(({ name, share }, at) => `<li><span class="swatch" style="background: ${SHADES[at]}"></span>${name} ${percent(share)}%</li>`)
    .join('')
  return `        <div class="split" role="img" aria-label="Cost by token kind: ${split.map(({ name, share }) => `${name} ${percent(share)}%`).join(', ')}">${segments}</div>
        <ul class="split-legend">${legend}</ul>`
}

const STYLE = `
    .agent-setup { border-top: 1px solid var(--hairline); padding-top: 12px; display: flex; flex-direction: column; gap: 6px; }
    .agent-setup > .heading { display: flex; justify-content: space-between; align-items: baseline; }
    .agent-setup > .heading a { font-size: 13px; }
    .agent-setup p { margin: 0; }
    .agent-setup .split { display: flex; height: 12px; border-radius: 3px; overflow: hidden; background: var(--hairline); margin: 8px 0 6px; }
    .agent-setup .split-legend { list-style: none; margin: 0 0 8px; padding: 0; display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 12px; color: var(--muted); }
    .agent-setup .swatch { display: inline-block; width: 10px; height: 10px; margin-right: 4px; border-radius: 2px; vertical-align: -1px; }
`

import {
  spentStated,
  type CostAtPercent,
  type CostSection,
  type CostShown,
  type MeteredBreakdown,
  type OtherSetupCost,
  type SetupNeed,
  type SubscriptionBreakdown,
  type TokenKind,
} from '../../forecast/index.js'
import { AGENT_SETUPS_PATH, escapeHtml, formatDate } from '../html.js'
import { focusableTrigger, tooltip } from './tooltip.js'

// The cost on the Milestone forecast screen (spec #451; spec #701, tickets #703 and #704): the Cost section below the
// dates, which holds all the screen says of Cost. With a costing and no costed setup, it says Cost needs one (ticket
// #705); without a costing it draws nothing, so the screen is as it is without cost.

type Costed = Extract<CostShown, { kind: 'costed' }>

/** An amount in US dollars: whole dollars from $100, cents below, so a small bill doesn't read as $0. */
export function dollars(amount: number): string {
  const whole = amount >= 100
  return `$${amount.toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 })}`
}

/** The Cost section's heading word, the owner's to confirm (spec #701, Open point 1): said here alone. */
export const COST_HEADING = 'Cost'

/** What Cost leaves out, the owner's to confirm with the heading: said here alone, for How it works to say it too. */
export const COST_LEAVES_OUT = `${COST_HEADING} is what the agents bill, not people’s time`

/** What likely and up to mean, and what Cost leaves out. */
const costMeaning = (likely: number, upTo: number): string =>
  `Likely is the ${likely}% figure and up to is the ${upTo}% one. ${COST_LEAVES_OUT}, and each is read on its own: ${upTo}% for the date and ${upTo}% for the ${COST_HEADING} is not ${upTo}% for both.`

/** A Cost figure as said: "$412", or, a subscription's beyond the horizon, "more than $412". */
const figureSaid = ({ dollars: amount, moreThan }: CostAtPercent): string => `${moreThan ? 'more than ' : ''}<span class="cost">${dollars(amount)}</span>`

/** The Agent setups screen, at the costed setup's form. */
const setupPath = (setup: number): string => `${AGENT_SETUPS_PATH}?setup=${setup}`

const NEEDS: Record<SetupNeed, string> = { usage: 'usage per ticket', prices: 'prices', seatsAndFee: 'seats and a fee' }

/** What a setup needs, as the screen says it: "usage per ticket and prices". */
const needsSaid = (needs: readonly SetupNeed[]): string => needs.map((need) => NEEDS[need]).join(' and ')

/**
 * The Cost section, below the dates and apart from them, compared with no amount, and all the screen says of Cost:
 * "Cost: likely $412, up to $584" and what those words mean; spent so far; the costed setup, with Change, and in US
 * dollars; each other setup's difference; the split by token kind, or a subscription's seats, fee and months; and the
 * Cost for each ticket left. A costed setup that needs something says what, under the heading alone; with no costed
 * setup, the heading says Cost needs one, linking to Agent setups. Nothing without a costing.
 */
export function renderCostSection({
  cost,
  costSection: section,
  costNeedsSetup,
}: {
  cost?: CostShown
  costSection?: CostSection
  costNeedsSetup?: true
}): string {
  if (!cost && !costNeedsSetup) return ''
  const heading = section ? `${COST_HEADING}: likely ${figureSaid(section.likely)}, up to ${figureSaid(section.upTo)}` : COST_HEADING
  const body = !cost ? NEEDS_SETUP : cost.kind === 'needs' ? renderNeeds(cost) : renderCosted(cost, section)
  return `
    <section class="brief cost-section" aria-label="${COST_HEADING}" data-tooltip-bound>
      <div class="heading"><h2>${heading}</h2></div>${body}
    </section>
    <style>${FORECAST_COST_STYLE}</style>`
}

/** With no costed setup: what Cost needs, linking to Agent setups, with no figure. */
const NEEDS_SETUP = `
      <p class="note">${COST_HEADING} needs an agent setup: add one, and cost the forecast with it, on <a href="${AGENT_SETUPS_PATH}">Agent setups</a>.</p>`

/** A costed setup that can't be costed yet: what it needs, linking to its form on Agent setups, with no figure. */
function renderNeeds({ setup, needs }: Extract<CostShown, { kind: 'needs' }>): string {
  return `
      <p class="warning">⚠ ${escapeHtml(setup.name)}, the costed setup, needs ${needsSaid(needs)} before the forecast can be costed: <a href="${setupPath(setup.id)}">Agent setups</a>.</p>`
}

/** A costed setup's Cost, under the heading line, in the section's order. */
function renderCosted(cost: Costed, section: CostSection | undefined): string {
  const meaning = section ? `\n      <p class="note">${costMeaning(section.likely.percent, section.upTo.percent)}</p>` : ''
  const costedWith = (limits: string): string => `
      <p class="note costed-setup">Costed with ${escapeHtml(cost.setup.name)}, ${escapeHtml(cost.setup.plan)}. <a href="${setupPath(cost.setup.id)}">Change</a></p>
      <p class="note">${limits}In US dollars.</p>`
  if (cost.billing === 'subscription')
    return `${meaning}${renderSubscriptionSpent(cost)}${costedWith('Assumes usage fits the plan’s limits. ')}${renderOthers(cost)}${renderSubscription(cost)}`
  return `${meaning}${renderMeteredSpent(cost)}${costedWith('')}${renderOthers(cost)}${renderSplit(cost)}${renderPerTicket(cost)}`
}

/** A metered setup's Cost for each ticket left: "$2.10 a ticket, typically; $1.20–$3.40", and what it is measured from. */
function renderPerTicket({ perTicket: { typical, low, high }, measured }: MeteredBreakdown): string {
  const from = measured ? `, measured from ${measured.tickets} ${measured.tickets === 1 ? 'ticket' : 'tickets'}` : ''
  return `
      <p class="note per-ticket">${dollars(typical)} a ticket, typically; ${dollars(low)}–${dollars(high)}${from}</p>`
}

/** A difference in US dollars, signed: +$120 more, −$85 less, ±$0.00 the same to the cent. */
function signed(difference: number): string {
  const said = dollars(Math.abs(difference))
  return `${said === dollars(0) ? '±' : difference > 0 ? '+' : '−'}${said}`
}

/**
 * Every other setup of the team's, beside the costed one: how much more or less it would bill at 85%, with its plan;
 * or what it needs, linking to its form. Nothing with no other setup.
 */
function renderOthers({ others: { percent, setups } }: Costed): string {
  if (setups.length === 0) return ''
  const items = setups
    .map((other: OtherSetupCost) => {
      const named = `<span class="other-name">${escapeHtml(other.setup.name)} · ${escapeHtml(other.setup.plan)}</span>`
      const said =
        other.kind === 'differs'
          ? `<span class="difference">${signed(other.dollars)}${other.toHorizon ? ' to the horizon' : ''}</span>`
          : `<a class="warning" href="${setupPath(other.setup.id)}">needs ${needsSaid(other.needs)}</a>`
      return `<li>${named} ${said}</li>`
    })
    .join('')
  return `
      <p class="note">Other setups at ${percent}%, against the costed one:</p>
      <ul class="others" aria-label="Other setups at ${percent}%">${items}</ul>`
}

/** A subscription's spent so far, estimated. */
function renderSubscriptionSpent({ spent }: SubscriptionBreakdown): string {
  return `
      <p class="note spent">Spent so far: ${dollars(spent)}, estimated</p>`
}

/**
 * In place of the split, where a subscription's cost comes from: its seats × its fee, as of the date typed, × the
 * months to the 85% finish, prorated.
 */
function renderSubscription({ seats, fee, feeAsOf, months }: SubscriptionBreakdown): string {
  const asOf = feeAsOf === undefined ? '' : ` (as of ${formatDate(feeAsOf)})`
  const monthsSaid = `${months.moreThan ? 'more than ' : ''}${months.months.toFixed(1)} months`
  return `
      <p class="note subscription">${seats} ${seats === 1 ? 'seat' : 'seats'} × ${dollars(fee)} a seat a month${asOf} × ${monthsSaid} to the ${months.percent}% finish, prorated</p>`
}

/** How a metered setup's spent so far is estimated, shown in a tooltip on hovering or focusing its line. */
const SPENT_HOW_ESTIMATED =
  'This is an estimate as unmeasured finished tickets are estimated from the forecast’s cost per ticket, and measured ones are priced from their usage records.'

/** How shared usage not yet spread is priced, added to the tooltip where spent so far holds some. */
const SHARED_HOW_PRICED =
  'Shared usage is what was recorded on a parent ticket, such as a spec’s own runs. Until one of the parent’s tickets finishes, the cost is split evenly over all of them. This milestone counts the shares of its own tickets.'

/**
 * A metered setup's spent so far, said as an estimate at the confidence the other setups are compared at (85%), not
 * as a bill's "no more than", which would read as a chance of what was spent (#510): from how many finished tickets,
 * and how many of them are measured, with how it is estimated in a tooltip; nothing where the costing gives none.
 */
function renderMeteredSpent(cost: Costed & MeteredBreakdown): string {
  const stated = spentStated(cost)
  if (!stated) return ''
  const { at, spent } = stated
  const tickets = `${spent.finished} finished ${spent.finished === 1 ? 'ticket' : 'tickets'}`
  // shared usage not yet spread: a parent's records, priced in shares over its leaves in the milestone (ADR 0012)
  const shared = spent.shared
    ? ` This includes ${dollars(spent.shared.dollars)} of shared usage from parent tickets, split over ${spent.shared.tickets} of this milestone’s tickets.`
    : ''
  return `
      <p class="note spent has-tooltip" ${focusableTrigger('cost-spent')}>Spent so far: <span class="estimate">an estimated <span class="cost">${dollars(at.dollars)}</span> or less (${at.percent}% confident)</span>, from ${tickets}, ${spent.measured} of them measured.${shared}${tooltip('cost-spent', spent.shared ? `${SPENT_HOW_ESTIMATED} ${SHARED_HOW_PRICED}` : SPENT_HOW_ESTIMATED)}</p>`
}

/** Each kind's shade in the split, by its place in it: the screen's bar colours, darkest last. */
const SHADES = ['var(--bar-light)', 'var(--bar)', 'var(--faint)', 'var(--link)']

/** What each kind of token is, shown in a tooltip on hovering it in the split, or focusing it in the legend, so its name needs no knowledge of how models bill. */
const KIND_MEANINGS: Record<TokenKind, string> = {
  input: 'tokens the model reads afresh, such as the prompt, files and tool results',
  output: 'tokens the model writes, its replies, tool calls and thinking',
  cacheWrite: 'input tokens stored in the prompt cache for later calls to reuse, usually billed above input',
  cacheRead: 'input tokens reused from the prompt cache, billed well below input',
}

/**
 * The split by token kind: a bar whose every segment is named, and a legend naming each kind with its share, so colour
 * never carries it alone. Hovering a kind, in the bar or the legend, or focusing it in the legend, shows what it is in
 * a tooltip, which describes the legend's kind; the bar's segments, inside its image, are for the mouse alone.
 */
function renderSplit({ split }: MeteredBreakdown): string {
  const percent = (share: number): number => Math.round(share * 100)
  const segments = split
    .map(({ kind, name, share }, at) =>
      share === 0
        ? ''
        : `<span class="segment has-tooltip" style="width: ${(share * 100).toFixed(2)}%; background: ${SHADES[at]}" aria-label="${name}: ${percent(share)}%">${tooltip(`cost-segment-${kind}`, `${name}, ${percent(share)}%: ${KIND_MEANINGS[kind]}`)}</span>`,
    )
    .join('')
  const legend = split
    .map(
      ({ kind, name, share }, at) =>
        `<li class="has-tooltip" ${focusableTrigger(`cost-kind-${kind}`)}><span class="swatch" style="background: ${SHADES[at]}"></span><span class="kind">${name}</span> ${percent(share)}%${tooltip(`cost-kind-${kind}`, KIND_MEANINGS[kind])}</li>`,
    )
    .join('')
  return `
      <div class="split" role="img" aria-label="Cost by token kind: ${split.map(({ name, share }) => `${name} ${percent(share)}%`).join(', ')}">${segments}</div>
      <ul class="split-legend">${legend}</ul>`
}

/** The section's style, as the page holds it; the web build's CSP hashes it (#541). */
export const FORECAST_COST_STYLE = `
    /* the Cost section's heading line is its answer, so it reads as one, not as a label */
    .cost-section h2 { font-size: 18px; font-weight: 600; text-transform: none; letter-spacing: 0; }
    .cost-section h2 .cost { font-variant-numeric: tabular-nums; }
    .cost-section p { margin: 0; }
    /* full width, but no line of it, the bar and the other setups' list above all, stretched past reading length */
    .cost-section > :not(.heading) { max-width: 560px; }
    .cost-section .split { display: flex; height: 12px; border-radius: 3px; background: var(--hairline); margin: 8px 0 0; }
    /* the bar's corners rounded on its end segments, not by clipping it, which would clip their tooltips */
    .cost-section .split .segment:first-child { border-top-left-radius: 3px; border-bottom-left-radius: 3px; }
    .cost-section .split .segment:last-child { border-top-right-radius: 3px; border-bottom-right-radius: 3px; }
    .cost-section .split-legend { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 12px; color: var(--muted); }
    .cost-section .others { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; font-size: 13px; }
    .cost-section .others li { display: flex; justify-content: space-between; gap: 8px; }
    .cost-section .others .difference { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .cost-section .split-legend li, .cost-section .spent.has-tooltip { cursor: help; }
    .cost-section .split-legend .kind, .cost-section .spent .estimate { text-decoration: underline dotted; text-underline-offset: 2px; }
    .cost-section .swatch { display: inline-block; width: 10px; height: 10px; margin-right: 4px; border-radius: 2px; vertical-align: -1px; }
`

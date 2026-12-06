import type {
  AddSetupForm,
  AgentSetupForm,
  AgentSetupsOpening,
  AgentSetupsView,
  CostEdit,
  CostWarning,
  PriceShown,
  SetupNeed,
  TokenKind,
} from '../forecast/index.js'
import { AGENT_SETUPS_PATH, escapeHtml, FETCH_PRICES_PATH, formatDate, htmlPage, type PageHeader } from './html.js'
import { INPUTS_SCRIPT } from './inputsScript.js'
import { errorLine, inputSection, radios, type Section } from './lib/inputSection.js'

// The Agent setups screen (spec #451): the team's setups listed on the left, the picked one's form on the right in
// numbered sections, as Inputs has, each saving as it changes (inputsScript.ts); and the forms it posts. A build without
// cost swaps this file for one drawing nothing (scripts/buildWeb.ts).

/** Where each form of the screen posts. */
const PATHS = {
  add: `${AGENT_SETUPS_PATH}/add`,
  plan: `${AGENT_SETUPS_PATH}/plan`,
  usage: `${AGENT_SETUPS_PATH}/usage`,
  prices: `${AGENT_SETUPS_PATH}/prices`,
  follow: `${AGENT_SETUPS_PATH}/follow-models-dev`,
  fetchPrices: FETCH_PRICES_PATH,
  remove: `${AGENT_SETUPS_PATH}/remove`,
  costWith: `${AGENT_SETUPS_PATH}/cost-with`,
  stopCosting: `${AGENT_SETUPS_PATH}/stop-costing`,
} as const

/** Each kind of token, in the order the screen lists them, by its name there. */
const KINDS: Record<TokenKind, string> = { input: 'Input', output: 'Output', cacheWrite: 'Cache write', cacheRead: 'Cache read' }
const KIND_ORDER = Object.keys(KINDS) as TokenKind[]

const NEEDS: Record<SetupNeed, string> = { usage: 'Needs usage per ticket', prices: 'Needs prices', seatsAndFee: 'Needs seats and a fee' }

/** A setup's number as a form posts it, or none if it isn't one. */
const setupOf = (body: URLSearchParams): number => Number(body.get('setup') ?? '')

/** A kind of token as a form posts it; one that isn't, as input. */
const kindOf = (posted: string | null): TokenKind => KIND_ORDER.find((kind) => kind === posted) ?? 'input'

/** Each form the screen posts, by its action's path, and how its fields are read. */
export const AGENT_SETUP_FORMS: ReadonlyMap<string, (body: URLSearchParams) => CostEdit> = new Map<string, (body: URLSearchParams) => CostEdit>([
  [
    PATHS.add,
    (body) => ({
      kind: 'addSetup',
      harness: body.get('harness') ?? '',
      effort: body.get('effort') ?? '',
      provider: body.get('provider') ?? '',
      model: body.get('model') ?? '',
      pick: body.get('pick') ?? '',
      plan: body.get('plan') ?? '',
    }),
  ],
  [
    PATHS.usage,
    (body) => ({
      kind: 'setUsage',
      setup: setupOf(body),
      usage: byKind((kind) => ({ low: body.get(`${kind}-low`) ?? '', high: body.get(`${kind}-high`) ?? '' })),
    }),
  ],
  [
    PATHS.plan,
    (body) => ({
      kind: 'setPlan',
      setup: setupOf(body),
      plan: body.get('plan') ?? '',
      seats: body.get('seats') ?? '',
      fee: body.get('fee') ?? '',
      feeAsOf: body.get('feeAsOf') ?? '',
    }),
  ],
  [PATHS.prices, (body) => ({ kind: 'setPrices', setup: setupOf(body), prices: byKind((kind) => body.get(kind) ?? '') })],
  [PATHS.follow, (body) => ({ kind: 'followModelsDev', setup: setupOf(body), tokenKind: kindOf(body.get('kind')) })],
  [PATHS.fetchPrices, (body) => (body.has('setup') ? { kind: 'fetchPrices', setup: setupOf(body) } : { kind: 'fetchPrices' })],
  [PATHS.remove, (body) => ({ kind: 'removeSetup', setup: setupOf(body) })],
  [PATHS.costWith, (body) => ({ kind: 'costWith', setup: setupOf(body) })],
  [PATHS.stopCosting, (body) => ({ kind: 'stopCosting', setup: setupOf(body) })],
])

/** A warning about the prices the cost is read at, as the Warnings section says it. */
function costWarningSaid(warning: CostWarning): string {
  switch (warning.kind) {
    case 'stale':
      return `<strong>Prices:</strong> ${escapeHtml(warning.model)}’s prices are stale, last fetched from models.dev on ${formatDate(warning.asOf.slice(0, 10))}.`
    case 'delisted':
      return `<strong>Prices:</strong> models.dev no longer lists ${escapeHtml(warning.model)}; prices as of ${formatDate(warning.asOf.slice(0, 10))}.`
    case 'fetchFailed':
      return `<strong>Prices:</strong> they couldn’t be fetched again: ${escapeHtml(warning.reason)}.`
  }
}

/**
 * The Milestone forecast's Warnings section's lines about prices, then "Fetch prices again"; nothing with none. Here,
 * not in lib/forecastCost.ts, so a build without cost holds nothing of models.dev.
 */
export function costWarningLines(warnings: readonly CostWarning[] | undefined): string {
  if (!warnings || warnings.length === 0) return ''
  const lines = warnings
    .map(
      (warning) => `
      <p class="warning">⚠ ${costWarningSaid(warning)}</p>`,
    )
    .join('')
  return `${lines}
      <form method="post" action="${PATHS.fetchPrices}"><button type="submit">Fetch prices again</button></form>`
}

/** How the screen opens, as its URL asks: at a setup (`?setup=2`), or adding one (`?add`). */
export function agentSetupsOpening(searchParams: URLSearchParams): AgentSetupsOpening {
  const setup = Number(searchParams.get('setup'))
  return { ...(Number.isInteger(setup) && setup > 0 && { setup }), ...(searchParams.has('add') && { adding: true }) }
}

/** Where the screen opening at `opening` is served. */
export function agentSetupsPath({ setup, adding }: AgentSetupsOpening): string {
  if (adding) return `${AGENT_SETUPS_PATH}?add`
  return setup === undefined ? AGENT_SETUPS_PATH : `${AGENT_SETUPS_PATH}?setup=${setup}`
}

/** How the screen `view` shows is opened, so a reload finds it again: at its setup's form, or adding one beside setups. */
export function agentSetupsShown({ form, adding, setups }: AgentSetupsView): AgentSetupsOpening {
  if (form) return { setup: form.id }
  return adding && setups.length > 0 ? { adding: true } : {}
}

/** The Agent setups screen: the team's agent setups and the picked one's form, or, until the EM adds one, its empty state and Add a setup. */
export function renderAgentSetupsScreen(view: AgentSetupsView): string {
  const shell = { sidebar: { agentSetups: true }, script: INPUTS_SCRIPT }
  const header = view.setups.length === 0 ? EMPTY_STATE_HEADER : HEADER
  const right = view.form ? setupForm(view.form) : view.adding ? addForm(view.adding, view) : ''
  const main = `${priceFetchLine(view)}
    <div class="agent-setups">
${setupList(view)}
      <div class="setup-form">
${right}
      </div>
    </div>
    <style>${STYLE}</style>`
  return htmlPage(AGENT_SETUPS_PATH, header, main, shell)
}

function setupList({ setups }: AgentSetupsView): string {
  const rows = setups.map(({ id, name, plan, usageTyped, picked, costed, needs }) => {
    // usage is typed only once all four ranges are
    const line = [plan, ...(usageTyped ? ['usage typed'] : []), ...needs.map((need) => NEEDS[need])].join(' · ')
    const badge = costed ? ' <span class="costed">Costs the forecast</span>' : ''
    return `          <li><a href="${agentSetupsPath({ setup: id })}"${picked ? ' aria-current="true"' : ''}>${escapeHtml(name)}</a>${badge} <span class="plan">${escapeHtml(line)}</span></li>`
  })
  const list = rows.length === 0 ? '' : `\n        <ul>\n${rows.join('\n')}\n        </ul>`
  return `      <section class="setup-list" aria-label="Agent setups">${list}
        <a class="add" href="${agentSetupsPath({ adding: true })}">Add a setup</a>
      </section>`
}

/** The sections of a form, numbered from 01. */
const numbered = (sections: Section[]): string => sections.map((section, index) => section(index + 1)).join('\n')

/** When prices were last fetched from models.dev, why the last fetch failed, and "Fetch prices again". */
function priceFetchLine({ priceFetch, form }: AgentSetupsView): string {
  const at = (instant: string): string => formatDate(instant.slice(0, 10))
  const fetched =
    priceFetch?.succeededAt === undefined
      ? 'Prices haven’t been fetched from models.dev yet.'
      : `Prices last fetched from models.dev on ${at(priceFetch.succeededAt)}.`
  const failed =
    priceFetch?.failure === undefined
      ? ''
      : ` <span class="warning">⚠ The fetch on ${at(priceFetch.attemptedAt)} failed: ${escapeHtml(priceFetch.failure)}. Saved prices are kept.</span>`
  const setup = form ? `<input type="hidden" name="setup" value="${form.id}">` : ''
  return `    <form class="price-fetch" method="post" action="${PATHS.fetchPrices}">
      <p>${fetched}${failed}</p>
      ${setup}<button type="submit">Fetch prices again</button>
    </form>`
}

function addForm(adding: AddSetupForm, { harnesses, catalogue }: AgentSetupsView): string {
  const option = (value: string, label: string, chosen: string): string =>
    `<option value="${escapeHtml(value)}"${value === chosen ? ' selected' : ''}>${escapeHtml(label)}</option>`
  const harnessOptions = harnesses.map(({ harness, name }) => option(harness, name, adding.harness)).join('')
  // each harness's own levels, grouped by it: one the harness hasn't is refused
  const effortGroups = harnesses
    .map(
      ({ harness, name, efforts }) =>
        `<optgroup label="${escapeHtml(name)}">${efforts.map((effort) => option(effort, effort, adding.harness === harness ? adding.effort : '')).join('')}</optgroup>`,
    )
    .join('')
  const byName = catalogue.length === 0
  const text = (name: string, label: string, value: string, placeholder: string): string =>
    `<label>${label} <input type="text" name="${name}" value="${escapeHtml(value)}" placeholder="${placeholder}"${byName ? ' required' : ''}></label>`
  const providers = [...new Set(catalogue.map(({ provider }) => provider))]
  const modelGroups = providers
    .map(
      (provider) =>
        `<optgroup label="${escapeHtml(provider)}">${catalogue
          .filter((model) => model.provider === provider)
          .map(({ id, name }) => option(`${provider}/${id}`, `${name} · ${provider} · ${id}`, adding.pick ?? ''))
          .join('')}</optgroup>`,
    )
    .join('')
  // with no catalogue, adding by name is all that's offered
  const picker = byName
    ? `          <p class="hint">models.dev’s catalogue isn’t fetched, so type the model’s provider and id.</p>`
    : `          <div class="fields">
            <label>Model <select name="pick"><option value="">Pick one, or add one by name below</option>${modelGroups}</select></label>
          </div>
          <p class="hint">A model models.dev doesn’t list: add it by its provider and id, and type its prices.</p>`
  return numbered([
    inputSection(
      'Add a setup',
      'Harness and model',
      'Which harness, model and effort the team could build its tickets with. Its effort is one of the harness’s own levels; its model is picked from models.dev’s catalogue, whose prices it follows.',
      `        <form method="post" action="${PATHS.add}">${errorLine(adding.error)}
          <div class="fields">
            <label>Harness <select name="harness" required><option value="">Pick one</option>${harnessOptions}</select></label>
            <label>Effort <select name="effort" required><option value="">Pick one</option>${effortGroups}</select></label>
          </div>
${picker}
          <div class="fields">
            ${text('provider', 'Provider', adding.provider, 'anthropic')}
            ${text('model', 'Model id', adding.model, 'claude-opus-5-5')}
          </div>
${radios('plan', 'Pricing plan', ['metered', 'subscription'] as const, adding.plan === 'subscription' ? 'subscription' : 'metered', (plan) => PLANS[plan])}
          <div class="actions"><button type="submit" class="primary">Add setup</button></div>
        </form>`,
      { postsOnSubmit: true, id: 'add-setup' },
    ),
  ])
}

function setupForm(form: AgentSetupForm): string {
  const error = (section: 'plan' | 'usage' | 'prices'): string => errorLine(form.refused?.section === section ? form.refused.error : undefined)
  const needs = (need: SetupNeed): string => (form.needs.includes(need) ? `\n          <p class="warning">⚠ ${NEEDS[need]}.</p>` : '')
  const hidden = `<input type="hidden" name="setup" value="${form.id}">`
  const usageRows = KIND_ORDER.map((kind) => {
    const field = (end: 'low' | 'high'): string =>
      `<input type="number" name="${kind}-${end}" min="0" step="1" value="${escapeHtml(form.usage[kind][end])}" aria-label="${KINDS[kind]}, ${end}">`
    return `              <tr><td>${KINDS[kind]}</td><td>${field('low')} <span class="to">to</span> ${field('high')} <span class="unit">tokens</span></td></tr>`
  }).join('\n')
  const priceFields = KIND_ORDER.map(
    (kind) =>
      `            <label>${KINDS[kind]} <input type="number" name="${kind}" min="0" step="any" value="${escapeHtml(form.prices[kind])}" placeholder="${escapeHtml(placeholderOf(form.pricesShown.kinds[kind]))}" aria-label="${KINDS[kind]} price, US dollars per million tokens"></label>`,
  ).join('\n')
  const shared = form.sharingPrices.length === 0 ? '' : ` Shared with ${form.sharingPrices.map(escapeHtml).join(', ')}.`
  return `        <h2 class="setup-name">${escapeHtml(form.name)}</h2>
${numbered([
  inputSection(
    'Harness and model',
    'Harness and model',
    'Which harness, model and effort this setup builds with.',
    `        <dl class="setup-model">
          <dt>Harness</dt><dd>${escapeHtml(form.harness)}</dd>
          <dt>Model</dt><dd><code>${escapeHtml(form.model.id)}</code> · ${escapeHtml(form.model.provider)}</dd>
          <dt>Effort</dt><dd>${escapeHtml(form.effort)}</dd>
        </dl>`,
    { id: 'model' },
  ),
  inputSection(
    'Pricing plan',
    'Pricing plan',
    'How the team pays for it: per token, or by subscription. One plan per setup; a setup on the other plan can sit beside it.',
    `        <form method="post" action="${PATHS.plan}">${error('plan')}${needs('seatsAndFee')}
          ${hidden}
${radios('plan', 'Pricing plan', ['metered', 'subscription'] as const, form.plan, (plan) => PLANS[plan])}${form.plan === 'subscription' ? subscriptionFields(form) : ''}
          <div class="actions"><button type="submit">Save plan</button></div>
        </form>`,
    { id: 'plan' },
  ),
  inputSection(
    'Usage per ticket',
    'Usage per ticket',
    'The tokens a ticket takes with this setup, low to high. Each range is the milestone’s average per ticket, not any one ticket’s. Thinking counts as output, and cache reads usually dominate, around a million a ticket.',
    `        <form method="post" action="${PATHS.usage}">${error('usage')}${needs('usage')}
          ${hidden}
          <table class="usage">
            <thead><tr><th>Kind</th><th>Per ticket, on average</th></tr></thead>
            <tbody>
${usageRows}
            </tbody>
          </table>
          <div class="actions"><button type="submit">Save usage</button></div>
        </form>`,
    { id: 'usage' },
  ),
  ...(form.plan === 'subscription'
    ? []
    : [
        inputSection(
          'Prices',
          'Prices',
          `The model’s price per million tokens of each kind, in US dollars. Prices belong to the model, so every setup on it shares them.${shared}`,
          `${pricesShown(form)}${needs('prices')}
          <details class="override"${form.refused?.section === 'prices' || form.needs.includes('prices') ? ' open' : ''}>
            <summary>Override prices</summary>
            <form method="post" action="${PATHS.prices}">${error('prices')}
              ${hidden}
              <p class="hint">A typed price outlasts every fetch and is never stale. Leave one blank to follow models.dev.</p>
              <div class="fields">
${priceFields}
              </div>
              <div class="actions"><button type="submit">Save prices</button></div>
            </form>
          </details>`,
          { id: 'prices' },
        ),
      ]),
])}${
    // a subscription bills no token prices; an empty section stands in for them, so a save in place hides them
    form.plan === 'subscription' ? '\n    <section class="input" id="prices" hidden></section>' : ''
  }
        <div class="setup-foot">
          <form method="post" action="${form.costed ? PATHS.stopCosting : PATHS.costWith}">
            ${hidden}
            <button type="submit"${form.costed ? '' : ' class="primary"'}>${form.costed ? 'Stop costing with this setup' : 'Cost the forecast with this setup'}</button>
          </form>
          <form method="post" action="${PATHS.remove}" class="remove">
            ${hidden}
            <button type="submit">Remove ${escapeHtml(form.name)}</button>
          </form>
        </div>`
}

/** A price per million tokens, in US dollars: as many decimals as it has, at least 2. */
const priceSaid = (dollars: number): string => `$${dollars.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`

/** An override field's placeholder: the price it follows, models.dev's. */
const placeholderOf = ({ fetched }: PriceShown): string => (fetched === undefined ? '' : String(fetched))

/**
 * The model's prices in use, read-only: each kind's price and where it comes from, models.dev's as of its fetch and
 * flagged once stale, or typed and when; a typed one models.dev's differs from carries the chip offering to follow it.
 */
function pricesShown({ id, model, pricesShown: { kinds, fetchedAt, delisted } }: AgentSetupForm): string {
  const day = (instant: string): string => formatDate(instant.slice(0, 10))
  const rows = KIND_ORDER.map((kind) => {
    const price = kinds[kind]
    const amount = price.dollars === undefined ? '—' : priceSaid(price.dollars)
    const source =
      price.source === 'typed'
        ? `typed${price.typedAt === undefined ? '' : ` ${day(price.typedAt)}`}`
        : price.source === 'modelsDev'
          ? `models.dev${fetchedAt === undefined ? '' : `, fetched ${day(fetchedAt)}`}${price.stale ? ' <span class="stale">stale</span>' : ''}`
          : 'no price yet'
    const chip = !price.readsDifferently
      ? ''
      : ` <details class="reads-differently">
                <summary>models.dev reads differently</summary>
                <div class="reads-differently-panel">
                  <p>models.dev lists ${priceSaid(price.fetched ?? 0)} per million tokens.</p>
                  <div class="reads-differently-actions"><button type="submit" form="follow-${kind}" class="primary">Follow models.dev</button></div>
                </div>
              </details>`
    return `              <tr><td>${KINDS[kind]}</td><td>${amount}</td><td>${source}${chip}</td></tr>`
  }).join('\n')
  const follows = KIND_ORDER.filter((kind) => kinds[kind].readsDifferently)
    .map(
      (kind) => `
          <form method="post" action="${PATHS.follow}" id="follow-${kind}"><input type="hidden" name="setup" value="${id}"><input type="hidden" name="kind" value="${kind}"></form>`,
    )
    .join('')
  const gone =
    delisted && fetchedAt !== undefined
      ? `\n          <p class="warning">⚠ models.dev no longer lists ${escapeHtml(model.id)}; prices as of ${day(fetchedAt)}.</p>`
      : ''
  return `${gone}
          <table class="prices">
            <thead><tr><th>Kind</th><th>Per million tokens, US dollars</th><th>From</th></tr></thead>
            <tbody>
${rows}
            </tbody>
          </table>${follows}`
}

const PLANS = { metered: 'Metered: billed per token, at the model’s prices', subscription: 'Subscription: seats × a fee per seat a month' } as const

/**
 * A subscription's seats, its fee per seat a month and the date the fee is as of: typed, never fetched, so never
 * stale; with the hint to type an annual fee ÷ 12, and the provider's plan page where known.
 */
function subscriptionFields({ subscription: { seats, fee, feeAsOf, planPage }, refused }: AgentSetupForm): string {
  const page =
    planPage === undefined ? '' : ` Check it on <a href="${escapeHtml(planPage)}" target="_blank" rel="noopener noreferrer">the provider’s plan page</a>.`
  // the as-of date said as saved; one refused is shown only as typed
  const asOf = feeAsOf === '' || refused?.section === 'plan' ? '' : ` The fee is as of ${formatDate(feeAsOf)}, as typed.`
  return `
          <div class="fields">
            <label>Seats <input type="number" name="seats" min="0" step="1" value="${escapeHtml(seats)}"></label>
            <label>Fee per seat a month, US dollars <input type="number" name="fee" min="0" step="any" value="${escapeHtml(fee)}"></label>
            <label>As of <input type="date" name="feeAsOf" value="${escapeHtml(feeAsOf)}"></label>
          </div>
          <p class="hint">On an annual plan, type the annual fee ÷ 12.${page}${asOf} The cost is prorated, part months by their days, and assumes the team’s usage fits the plan’s limits.</p>`
}

const byKind = <T>(make: (kind: TokenKind) => T): Record<TokenKind, T> =>
  // Object.fromEntries can't know its keys are each kind once, so the cast says so
  Object.fromEntries(KIND_ORDER.map((kind) => [kind, make(kind)])) as Record<TokenKind, T>

const HEADER: PageHeader = {
  heading: 'Agent setups',
  lede: 'The ways your team builds its tickets with AI agents, and what each bills.',
}

const EMPTY_STATE_HEADER: PageHeader = { ...HEADER, heading: 'No agent setups yet.' }

/** The screen's own layout: the list beside the picked setup's form. */
const STYLE = `
    .agent-setups { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 40px; align-items: start; }
    .setup-list ul { list-style: none; margin: 0 0 16px; padding: 0; display: flex; flex-direction: column; gap: 12px; }
    .setup-list li { display: flex; flex-direction: column; gap: 2px; }
    .setup-list a[aria-current] { font-weight: 600; color: var(--ink); }
    .setup-list .plan { font-size: 12px; color: var(--muted); }
    .setup-form { display: flex; flex-direction: column; gap: 28px; }
    .setup-form h2.setup-name { margin: 0; font-size: 20px; }
    .setup-model { display: grid; grid-template-columns: max-content 1fr; gap: 4px 16px; margin: 0; }
    .setup-model dt { color: var(--muted); }
    .setup-model dd { margin: 0; }
    table.usage input[type=number] { width: 110px; }
    .setup-list .costed { align-self: flex-start; font-size: 11px; font-weight: 600; padding: 1px 6px; border-radius: 4px; border: 1px solid var(--good); color: var(--good); }
    .price-fetch { display: flex; align-items: center; gap: 16px; margin-bottom: 24px; font-size: 13px; color: var(--muted); }
    .price-fetch p { margin: 0; }
    table.prices td { padding-right: 16px; }
    table.prices .stale { font-size: 11px; font-weight: 600; padding: 1px 6px; border-radius: 4px; border: 1px solid var(--risk); color: var(--risk); }
    details.override > summary { cursor: pointer; margin-top: 12px; }
    .setup-foot { display: flex; justify-content: space-between; gap: 16px; }
    @media (max-width: 720px) { .agent-setups { grid-template-columns: 1fr; } }
`

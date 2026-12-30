import type { AgentSetupForm, AgentSetupsView, CostWarning, PriceShown, TokenKind } from '../../forecast/index.js'
import { AGENT_SETUPS_PATH, escapeHtml, FETCH_PRICES_PATH, formatDate } from '../html.js'

// Behind agentSetupsScreen.ts: prices following models.dev (ticket #459): when they were last fetched, a setup's 04
// Prices read-only with the chip on a typed price models.dev reads differently, and the forecast's Warnings about
// them. Reached only through agentSetupsScreen.ts, which a build without cost swaps for a stub, so it holds none of this.

/** Each kind of token, in the order the screen lists them, by its name there. */
export const KIND_NAMES: Record<TokenKind, string> = { input: 'Input', output: 'Output', cacheWrite: 'Cache write', cacheRead: 'Cache read' }
const KINDS = KIND_NAMES
const KIND_ORDER = Object.keys(KINDS) as TokenKind[]

/** Where a kind's "Follow models.dev" posts. */
export const FOLLOW_PATH = `${AGENT_SETUPS_PATH}/follow-models-dev`
const PATHS = { follow: FOLLOW_PATH, fetchPrices: FETCH_PRICES_PATH } as const

/**
 * The price table's layout. Each row keeps two lines for its source (three below 1100 px, where it wraps more) and one
 * for the chip, so a typed price moves nothing (spec #641). The chip adds nothing to its column's width: left-aligned
 * where it fits, it ends at the column's edge where its label is wider, spilling left under the price, shown whole; and
 * its panel opens leftward from the chip's right edge, so neither crosses the window's (#681).
 */
export const PRICES_STYLE = `
    table.prices td { padding-right: 16px; }
    table.prices .source { display: block; min-height: 3em; }
    table.prices .chip-place { display: flex; justify-content: flex-end; min-height: 22px; width: 0; min-width: 100%; }
    table.prices .chip-place details.reads-differently { flex: none; margin-right: auto; }
    table.prices .reads-differently-panel { left: auto; right: 0; }
    table.prices .stale { font-size: 11px; font-weight: 600; padding: 1px 6px; border-radius: 4px; border: 1px solid var(--risk); color: var(--risk); }
    @media (max-width: 1100px) { table.prices .source { min-height: 4.5em; } }
`

/** An instant's date, as the screens say it: 6 Dec 2026. */
const day = (instant: string): string => formatDate(instant.slice(0, 10))

/** A warning about the prices the cost is read at, as the Warnings section says it. */
function costWarningSaid(warning: CostWarning): string {
  switch (warning.kind) {
    case 'stale':
      return `<strong>Prices:</strong> ${escapeHtml(warning.model)}’s prices are stale, last fetched from models.dev on ${day(warning.asOf)}.`
    case 'delisted':
      return `<strong>Prices:</strong> models.dev no longer lists ${escapeHtml(warning.model)}; prices as of ${day(warning.asOf)}.`
    case 'fetchFailed':
      return `<strong>Prices:</strong> they couldn’t be fetched again: ${escapeHtml(warning.reason)}.`
  }
}

/**
 * The Milestone forecast's Warnings section's lines about prices, then "Fetch prices again"; nothing with none. Here,
 * not in lib/forecastCost.ts, which every build holds, so a build without cost holds nothing of models.dev.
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

/** When prices were last fetched from models.dev, why the last fetch failed, and "Fetch prices again". */
export function priceFetchLine({ priceFetch, form }: AgentSetupsView): string {
  const fetched =
    priceFetch?.succeededAt === undefined
      ? 'Prices haven’t been fetched from models.dev yet.'
      : `Prices last fetched from models.dev on ${day(priceFetch.succeededAt)}.`
  const failed =
    priceFetch?.failure === undefined
      ? ''
      : ` <span class="warning">⚠ The fetch on ${day(priceFetch.attemptedAt)} failed: ${escapeHtml(priceFetch.failure)}. Saved prices are kept.</span>`
  const setup = form ? `<input type="hidden" name="setup" value="${form.id}">` : ''
  return `    <form class="price-fetch" method="post" action="${PATHS.fetchPrices}">
      <p>${fetched}${failed}</p>
      ${setup}<button type="submit">Fetch prices again</button>
    </form>`
}

/** A price per million tokens, in US dollars: as many decimals as it has, at least 2. */
const priceSaid = (dollars: number): string => `$${dollars.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`

/** An override field's placeholder: the price it follows, models.dev's. */
export const placeholderOf = ({ fetched }: PriceShown): string => (fetched === undefined ? '' : String(fetched))

/**
 * The model's prices in use, read-only: each kind's price and where it comes from, models.dev's as of its fetch and
 * flagged once stale, or typed and when; a typed one models.dev's differs from carries the chip offering to follow it.
 */
export function pricesShown({ id, model, pricesShown: { kinds, fetchedAt, delisted } }: AgentSetupForm): string {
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
      : `<details class="reads-differently" data-kind="${kind}">
                <summary>models.dev reads differently</summary>
                <div class="reads-differently-panel">
                  <p>models.dev lists ${priceSaid(price.fetched ?? 0)} per million tokens.</p>
                  <div class="reads-differently-actions"><button type="submit" form="follow-${kind}" class="primary">Follow models.dev</button></div>
                </div>
              </details>`
    // the source's and the chip's lines are kept on every row (PRICES_STYLE)
    return `              <tr><td>${KINDS[kind]}</td><td>${amount}</td><td><span class="source">${source}</span><span class="chip-place">${chip}</span></td></tr>`
  }).join('\n')
  const follows = KIND_ORDER.filter((kind) => kinds[kind].readsDifferently)
    .map(
      (kind) => `
          <form method="post" action="${PATHS.follow}" id="follow-${kind}" hidden><input type="hidden" name="setup" value="${id}"><input type="hidden" name="kind" value="${kind}"></form>`,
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

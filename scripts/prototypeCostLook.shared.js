// PROTOTYPE, throwaway (#435). Shared by the variants: the scenarios, formatting, and the Milestone forecast screen's
// existing sections (dates, week-by-week graph, pace), drawn with the app's own classes so cost sits beside the real look.

const P = CostModel.PERCENTILES
const KIND_COLOURS = { input: '#257de0', output: '#f47230', cacheWrite: '#00b894', cacheRead: '#f2a600' }

/** The team's agent setups in each scenario, as actions on the model's initial state (Opus 5.5 · medium, metered). */
const SCENARIOS = {
  one: { name: 'One setup', actions: [] },
  three: {
    name: 'Three setups',
    actions: [
      { type: 'addSetup', preset: 'sonnetHigh', plan: 'metered' },
      { type: 'addSetup', preset: 'haikuLow', plan: 'metered' },
    ],
  },
  mixed: {
    name: 'Metered and subscription',
    actions: [
      { type: 'addSetup', preset: 'opusMedium', plan: 'subscription' },
      { type: 'addSetup', preset: 'sonnetHigh', plan: 'metered' },
    ],
  },
  stale: {
    name: 'Stale prices, one typed',
    actions: [
      { type: 'addSetup', preset: 'sonnetHigh', plan: 'metered' },
      { type: 'timePasses', days: 30 },
      { type: 'typePrice', model: 'Opus 5.5', kind: 'output', perMillion: 30 },
    ],
  },
  none: { name: 'No setups yet', actions: [{ type: 'removeSetup', id: 's1' }] },
}

function scenarioState(key) {
  let s = CostModel.initialState()
  for (const a of SCENARIOS[key].actions) s = CostModel.reduce(s, a)
  return s
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function fmtDate(iso) {
  return `${+iso.slice(8, 10)} ${MONTHS[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`
}
function addDaysIso(iso, days) {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
function money(n) {
  if (n == null) return '—'
  return '$' + (n >= 100 ? Math.round(n).toLocaleString('en-US') : n.toFixed(2))
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}
/** "Opus 5.5 · medium": the harness is the same for every sample setup, so the variants may drop it where space is short. */
function shortName(setup) {
  return `${setup.model} · ${setup.effort}`
}
function planWords(r, state) {
  const s = r.setup
  if (s.plan.kind === 'metered') return `metered · ${money(r.perTicket.mid)} a ticket, typically`
  const months = state.rules.months === 'started' ? 'months started' : 'months'
  return `subscription · ${s.plan.seats} seats × $${s.plan.feePerSeatMonth} a month · ${r.medianMonths.toFixed(1)} ${months} to the finish`
}

/** The context the variants render from. */
function makeContext(scenario) {
  const state = scenarioState(scenario)
  const r = CostModel.forecast(state)
  return { scenario, state, r, setups: r.setups, headline: 85 }
}

/** The screen's header, as the app writes it, with the variant's own heading if it gives one. */
function renderHeader(ctx, heading, lede) {
  const m = ctx.state.milestone
  const header = document.querySelector('main > header')
  const ledeHtml = lede ? `\n      <p class="lede">${lede}</p>` : ''
  header.innerHTML = `
      <p class="context">Launch · ${m.ticketsRemaining} tickets remaining</p>
      <h1>${heading ?? dateHeading(ctx)}</h1>${ledeHtml}`
}
function dateHeading(ctx) {
  return `Starting ${fmtDate(ctx.state.milestone.startDate)}: 85% confident of finishing by <span class="good">${fmtDate(ctx.r.dates[85])}</span>`
}

/** Stale fetched prices, in the screen's Warnings section, as the app says its other warnings. */
function renderPriceWarnings(ctx) {
  const stale = ctx.setups.filter((s) => s.stalePrices.length && s.setup.plan.kind === 'metered')
  if (!stale.length) return ''
  const fetchedOn = ctx.state.prices[stale[0].setup.model].fetchedOn
  const days = Math.round((Date.parse(ctx.state.today) - Date.parse(fetchedOn)) / 864e5)
  return `
    <section class="brief" aria-label="Warnings">
      <p class="warning">⚠ <strong>Prices:</strong> fetched ${days} days ago, on ${fmtDate(fetchedOn)}. Costs may be out of date. <button class="link">Fetch again</button></p>
    </section>`
}

/** Where prices come from, in a quiet line. */
function pricesNote(ctx) {
  const fetched = ctx.state.prices['Opus 5.5'].fetchedOn
  const typed = ctx.setups.flatMap((s) => s.typedPrices.map((k) => `${s.setup.model} ${CostModel.KIND_NAMES[k].toLowerCase()}`))
  const typedText = typed.length ? ` Typed by you: ${[...new Set(typed)].join(', ')}.` : ''
  return `Prices from models.dev, fetched ${fmtDate(fetched)}.${typedText}`
}

function renderDatesList(ctx, extra) {
  const items = P.map(
    (p) => `          <li><span class="percent">${p}%</span> confident by <span class="date">${fmtDate(ctx.r.dates[p])}</span>${extra ? extra(p) : ''}</li>`,
  ).join('\n')
  return `      <ul class="dates">\n${items}\n      </ul>`
}

function renderWhen(ctx, extra) {
  const m = ctx.state.milestone
  return `
    <section class="brief" aria-label="Forecast">
      <div class="heading"><h2>When it could finish</h2><a href="#">Edit</a></div>
${renderDatesList(ctx, extra)}
      <p class="note">Ambiguity: could grow ${m.growthLow.toFixed(1)}–${m.growthHigh.toFixed(1)}×</p>
    </section>`
}

/** The week-by-week graph, in the app's finish-graph classes, simplified: bars and the 85% marker. */
function renderFinishGraph(ctx) {
  const counts = ctx.r.finishCounts
  const first = counts.findIndex((n) => n > 0)
  const bars = counts.slice(first)
  const tallest = Math.max(...bars)
  const total = bars.reduce((a, b) => a + b, 0)
  const start = ctx.state.milestone.startDate
  const at85 = ctx.r.periodAt[85] - first
  const left = ((at85 + 0.5) / bars.length) * 100
  const cols = bars
    .map((n, i) => {
      const date = addDaysIso(start, (first + i) * 7)
      return `<div class="bar" tabindex="0"><span class="fill" style="height:${(n / tallest) * 100}%"></span><span class="tip">${fmtDate(date)}: ${Math.round((n / total) * 100)}% of simulations finish this week.</span></div>`
    })
    .join('')
  return `
    <section class="brief" aria-label="Finish graph">
      <div class="heading"><h2>Week by week</h2></div>
      <figure class="finish-graph">
        <div class="plot" style="padding-top:30px">
          <div class="marker headline" style="left:${left}%;top:0"><span class="mark headline">85% <span class="date">${fmtDate(ctx.r.dates[85])}</span></span></div>
          <div class="bars">${cols}</div>
        </div>
        <div class="axis"><span>${fmtDate(addDaysIso(start, first * 7))}</span><span>${fmtDate(addDaysIso(start, (first + bars.length - 1) * 7))}</span></div>
        <figcaption class="note">Share of simulations finishing each week, from the start date. The 85% date is the headline.</figcaption>
      </figure>
    </section>`
}

/** The Pace side, as the screen has it, with any variant's own sections under it. */
function renderSide(ctx, below = '') {
  const m = ctx.state.milestone
  return `
      <aside class="side" aria-label="Pace">
        <div class="heading"><h2>Pace</h2><a href="#">Change</a></div>
        <p class="note">${m.paceLow}–${m.paceHigh} tickets a week, typed.</p>
        <details class="capacity"><summary>Capacity: usual throughout</summary></details>${below}
      </aside>`
}

function layout(main, side) {
  return `
    <div class="forecast-layout">
      <div class="forecast-main">${main}
      </div>${side}
    </div>`
}

/** A setup's spend by token kind: a bar of shares, every segment named with its share and tokens, so colour never carries it alone. */
function kindSplit(r, { tokens = true } = {}) {
  const K = CostModel.KINDS
  const segs = K.map((k) => {
    const share = r.kindShare[k]
    return `<span style="width:${(share * 100).toFixed(2)}%;background:${KIND_COLOURS[k]}" tabindex="0"><i class="tip">${CostModel.KIND_NAMES[k]}: ${Math.round(share * 100)}% of the cost, ${CostModel.tokens(r.midTokens[k])} tokens</i></span>`
  }).join('')
  const legend = K.map(
    (k) =>
      `<span><i class="key" style="background:${KIND_COLOURS[k]}"></i>${CostModel.KIND_NAMES[k]} <b>${Math.round(r.kindShare[k] * 100)}%</b>${tokens ? ` <span class="faint">${CostModel.tokens(r.midTokens[k])}</span>` : ''}</span>`,
  ).join('')
  return `<div class="kind-bar">${segs}</div><div class="kind-legend">${legend}</div>`
}

function noSetups() {
  return `<p class="note">No agent setups yet. Add the harness, model and effort your team builds with on the <a href="#">Inputs screen</a> to see what agents would bill.</p>`
}

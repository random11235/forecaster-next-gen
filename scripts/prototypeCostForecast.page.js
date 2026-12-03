// PROTOTYPE, throwaway (#435). The page: rendering and free play, a thin shell over CostModel.
// ===================================================================
// The page: a thin shell over CostModel.
// ===================================================================
const { KINDS, KIND_NAMES, PERCENTILES } = CostModel
const KIND_COLOURS = { input: '#3b5bdb', output: '#f08c00', cacheWrite: '#2f9e44', cacheRead: '#adb5bd' }
const money = (n) => (n == null ? '—' : '$' + (n >= 100 ? Math.round(n).toLocaleString('en-US') : n.toFixed(2)))
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

let state = CostModel.initialState()
state = { ...state, notice: null }
let result = CostModel.forecast(state)
let changes = null
let walk = { tab: 0, step: 0 }

function dispatch(action) {
  const before = result
  state = CostModel.reduce(state, action)
  result = CostModel.forecast(state)
  changes = state.notice?.refused ? null : diff(before, result)
  render()
}

function diff(a, b) {
  const lines = []
  if (a.dates[85] !== b.dates[85]) lines.push(`85% date: ${a.dates[85]} → ${b.dates[85]}`)
  for (const sb of b.setups) {
    const sa = a.setups.find((x) => x.setup.id === sb.setup.id)
    const label = `${sb.name} (${sb.setup.plan.kind})`
    if (!sa) {
      lines.push(`${label}: new, ${money(sb.own[85])} at 85%`)
      continue
    }
    if (Math.abs(sa.own[85] - sb.own[85]) > 0.005) {
      const change = ((sb.own[85] - sa.own[85]) / sa.own[85]) * 100
      lines.push(`${label}: ${money(sa.own[85])} → ${money(sb.own[85])} at 85% (${change > 0 ? '+' : ''}${change.toFixed(0)}%)`)
    }
  }
  for (const sa of a.setups) if (!b.setups.some((x) => x.setup.id === sa.setup.id)) lines.push(`${sa.name} (${sa.setup.plan.kind}): gone`)
  return lines
}

// --- rendering -------------------------------------------------------
function render() {
  renderChanged()
  renderState()
  renderForecast()
  renderFreeplay()
  renderWalkthroughs()
}

function renderChanged() {
  const n = state.notice
  const el = document.getElementById('changed')
  if (!n) return (el.innerHTML = '')
  if (n.refused) return (el.innerHTML = `<div class="changed refused"><b>Refused.</b> ${esc(n.text)} Nothing changed.</div>`)
  el.innerHTML = `<div class="changed"><b>Just now:</b> ${esc(n.text)}${
    changes && changes.length ? `<ul>${changes.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : `<div class="small muted">No date or 85% cost moved.</div>`
  }</div>`
}

function renderState() {
  const m = state.milestone
  const r = state.rules
  const priceRows = Object.keys(state.prices)
    .map((model) => {
      const cells = KINDS.map((k) => {
        const p = CostModel.priceInUse(state, model, k)
        const tag = p.source === 'typed' ? ' <span class="tag plain">typed</span>' : p.stale ? ' <span class="tag warn">stale</span>' : ''
        return `<td>$${p.perMillion}${tag}</td>`
      }).join('')
      const pr = state.prices[model]
      const age = CostModel.priceInUse(state, model, 'input')
      return `<tr><td>${model}</td>${cells}<td>${pr.fetchedOn} <span class="muted small">(${Math.max(0, Math.round((Date.parse(state.today) - Date.parse(pr.fetchedOn)) / 864e5))} days ago)</span></td></tr>`
    })
    .join('')

  const setupCards = state.setups.length
    ? state.setups
        .map((s) => {
          const plan =
            s.plan.kind === 'metered'
              ? "Metered: per token at the model's prices"
              : `Subscription: ${s.plan.seats} seat${s.plan.seats === 1 ? '' : 's'} × $${s.plan.feePerSeatMonth} a month, over the months to the finish`
          const usage = KINDS.map(
            (k) => `<tr><td>${KIND_NAMES[k]}</td><td>${CostModel.tokens(s.usage[k][0])} – ${CostModel.tokens(s.usage[k][1])}</td></tr>`,
          ).join('')
          return `<div class="card setup">
            <h3><span>${esc(CostModel.setupName(s))}</span><span class="tag">${s.plan.kind}</span></h3>
            <p class="small">${plan}</p>
            <table class="small"><tr><th>Usage per ticket</th><th>typed range</th></tr>${usage}</table>
            <div style="margin-top:8px">
              <button data-act='${JSON.stringify({ type: 'switchPlan', id: s.id })}'>Switch to ${s.plan.kind === 'metered' ? 'subscription' : 'metered'}</button>
              ${
                s.plan.kind === 'subscription'
                  ? `<button data-act='${JSON.stringify({ type: 'changeSeats', id: s.id, by: 1 })}'>Add a seat</button><button data-act='${JSON.stringify({ type: 'changeSeats', id: s.id, by: -1 })}'>Remove a seat</button>`
                  : ''
              }
              <button data-act='${JSON.stringify({ type: 'removeSetup', id: s.id })}'>Remove setup</button>
            </div>
            <div class="usage-form small" data-id="${s.id}">
              Type usage:
              <select>${KINDS.map((k) => `<option value="${k}">${KIND_NAMES[k]}</option>`).join('')}</select>
              <input placeholder="low (k)" /> to <input placeholder="high (k)" /> k tokens
              <button data-type-usage="${s.id}">Type range</button>
            </div>
          </div>`
        })
        .join('')
    : `<div class="card muted">The team has no agent setups, so no cost is forecast. The date still is.</div>`

  document.getElementById('state').innerHTML = `
    <div class="grid cols-3">
      <div class="card"><h3>Milestone</h3><dl>
        <dt>Start</dt><dd>${m.startDate}, weekly</dd>
        <dt>Tickets remaining</dt><dd>${m.ticketsRemaining}</dd>
        <dt>Ambiguity</dt><dd>could grow by ${CostModel.pct(m.growthLow)} to ${CostModel.pct(m.growthHigh)}</dd>
        <dt>Pace</dt><dd>${m.paceLow} to ${m.paceHigh} tickets a week</dd>
      </dl></div>
      <div class="card"><h3>Rules being tried</h3><dl>
        <dt>Usage draw</dt><dd>${r.usageDraw === 'perTicket' ? 'afresh for every ticket' : 'once per trial, shared by all its tickets'}</dd>
        <dt>Subscription months</dt><dd>${r.months === 'fractional' ? 'part-months as fractions' : 'every month started, in full'}</dd>
        <dt>Fetched price stale after</dt><dd>${r.staleAfterDays} days</dd>
        <dt>Typed prices</dt><dd>never flagged stale; kept when prices are fetched again</dd>
      </dl></div>
      <div class="card"><h3>Today</h3><p class="headline">${state.today}</p></div>
    </div>
    <div class="card" style="margin-top:16px"><h3>Prices in use, $ per million tokens</h3>
      <table><tr><th>Model</th>${KINDS.map((k) => `<th>${KIND_NAMES[k]}</th>`).join('')}<th>Fetched on</th></tr>${priceRows}</table>
    </div>
    <h3 style="margin-top:18px">The team's agent setups</h3>
    <div class="setups">${setupCards}</div>`
}

function renderForecast() {
  const r = result
  const dateRow = PERCENTILES.map((p) => `<td>${r.dates[p]}</td>`).join('')
  const ticketRow = PERCENTILES.map((p) => `<td>${r.ticketsAt[p]}</td>`).join('')
  const head = `<tr><th></th>${PERCENTILES.map((p) => `<th>${p}% sure</th>`).join('')}</tr>`
  let html = `<div class="card"><h3>Date (untouched by cost)</h3><table>${head}
    <tr><td>Finished by</td>${dateRow}</tr>
    <tr><td class="muted">Tickets built (its own percentile)</td>${ticketRow}</tr></table></div>`

  html += `<div class="setups" style="margin-top:16px">`
  for (const s of r.setups) {
    const flags = [
      s.stalePrices.length
        ? `<span class="tag warn">stale prices: ${s.stalePrices.map((k) => KIND_NAMES[k].toLowerCase()).join(', ')}${s.setup.plan.kind === 'subscription' ? ' (only the metered-instead line uses them)' : ''}</span>`
        : '',
      s.typedPrices.length ? `<span class="tag plain">typed: ${s.typedPrices.map((k) => KIND_NAMES[k].toLowerCase()).join(', ')}</span>` : '',
    ].join(' ')
    const ownRow = PERCENTILES.map((p) => `<td><b>${money(s.own[p])}</b></td>`).join('')
    const dateRowCost = PERCENTILES.map((p) => `<td>${money(s.onDate[p].cost)} <span class="muted small">(${s.onDate[p].trials})</span></td>`).join('')
    const metered = s.setup.plan.kind === 'metered'
    const bar = metered
      ? `<div class="bar">${KINDS.map((k) => `<span style="width:${(s.kindShare[k] * 100).toFixed(1)}%;background:${KIND_COLOURS[k]}"></span>`).join('')}</div>
         <div class="legend small">${KINDS.map((k) => `<span><i class="swatch" style="background:${KIND_COLOURS[k]}"></i>${KIND_NAMES[k]} ${(s.kindShare[k] * 100).toFixed(0)}% <span class="muted">(${CostModel.tokens(s.midTokens[k])})</span></span>`).join('')}</div>`
      : `<p class="small muted">A flat fee: no split by token kind. The same tickets would use ${KINDS.map((k) => `${CostModel.tokens(s.midTokens[k])} ${KIND_NAMES[k].toLowerCase()}`).join(', ')} (median trial).</p>`
    html += `<div class="card">
      <h3><span>${esc(s.name)}</span><span class="tag">${s.setup.plan.kind}</span></h3>
      <div>${flags}</div>
      <p class="headline">${money(s.own[85])} <span class="small muted">85% sure it costs no more</span></p>
      <table class="small" style="margin-top:8px">${head}
        <tr><td>Cost, its own percentile</td>${ownRow}</tr>
        <tr><td>Cost of trials finishing on that date <span class="muted">(how many)</span></td>${dateRowCost}</tr>
      </table>
      <p class="small muted" style="margin-top:6px">95% is ${s.spread.toFixed(2)}× the 50% cost.${s.medianMonths != null ? ` Median ${s.medianMonths.toFixed(1)} months billed.` : ''}</p>
      <h3 style="margin-top:10px">By token kind</h3>${bar}
      <h3 style="margin-top:10px">By ticket</h3>
      ${
        metered
          ? `<p class="small">Every ticket: ${money(s.perTicket.low)} – ${money(s.perTicket.high)} (10%–90%), ${money(s.perTicket.mid)} typical. The ${state.milestone.ticketsRemaining} remaining and the ~${r.medianTickets - state.milestone.ticketsRemaining} that growth adds all cost the same range: usage belongs to the setup, not the ticket.</p>`
          : `<p class="small">A flat fee has no cost per ticket. Spread over the median trial's ${r.medianTickets} tickets, it averages ${money(s.own[50] / r.medianTickets)} each.</p>
             <p class="small muted">Metered instead, these tickets would cost ${money(s.meteredEquivalent)} at 85%.</p>`
      }
    </div>`
  }
  html += `</div>`
  document.getElementById('forecast').innerHTML = html
}

function act(label, action, extraClass = '') {
  return `<button class="${extraClass}" data-act='${JSON.stringify(action)}'>${label}</button>`
}

function renderFreeplay() {
  const r = state.rules
  document.getElementById('freeplay').innerHTML = `
    <div class="grid cols-2">
    <div>
    <div class="group"><div class="label">Milestone</div>
      ${act('10 more tickets', { type: 'changeTickets', by: 10 })}
      ${act('10 fewer tickets', { type: 'changeTickets', by: -10 })}
      ${act('Widen ambiguity', { type: 'changeAmbiguity', widen: true })}
      ${act('Narrow ambiguity', { type: 'changeAmbiguity', widen: false })}
      ${act('Slower pace', { type: 'changePace', faster: false })}
      ${act('Faster pace', { type: 'changePace', faster: true })}
    </div>
    <div class="group"><div class="label">Add an agent setup</div>
      ${act('Opus 5.5 · medium, metered', { type: 'addSetup', preset: 'opusMedium', plan: 'metered' })}
      ${act('Opus 5.5 · medium, subscription', { type: 'addSetup', preset: 'opusMedium', plan: 'subscription' })}
      ${act('Sonnet 5.5 · high, metered', { type: 'addSetup', preset: 'sonnetHigh', plan: 'metered' })}
      ${act('Haiku 5.5 · low, metered', { type: 'addSetup', preset: 'haikuLow', plan: 'metered' })}
      <div class="small muted">Each setup card above has its own buttons: switch plan, seats, remove, type usage.</div>
    </div>
    </div>
    <div>
    <div class="group"><div class="label">Time and prices</div>
      ${act('A week passes', { type: 'timePasses', days: 7 })}
      ${act('A month passes', { type: 'timePasses', days: 30 })}
      ${act('Fetch prices again', { type: 'refreshPrices' })}
      ${act('Type Opus 5.5 output price: $30', { type: 'typePrice', model: 'Opus 5.5', kind: 'output', perMillion: 30 })}
      ${act('Type Sonnet 5.5 cache read price: $0.40', { type: 'typePrice', model: 'Sonnet 5.5', kind: 'cacheRead', perMillion: 0.4 })}
      ${act('Clear typed prices', { type: 'clearTypedPrices' })}
    </div>
    <div class="group"><div class="label">Rules being tried</div>
      ${act('Draw usage per ticket', { type: 'setRule', name: 'usageDraw', value: 'perTicket' }, r.usageDraw === 'perTicket' ? 'on' : '')}
      ${act('Draw usage once per trial', { type: 'setRule', name: 'usageDraw', value: 'perTrial' }, r.usageDraw === 'perTrial' ? 'on' : '')}
      <br />
      ${act('Bill part-months as fractions', { type: 'setRule', name: 'months', value: 'fractional' }, r.months === 'fractional' ? 'on' : '')}
      ${act('Bill every month started', { type: 'setRule', name: 'months', value: 'started' }, r.months === 'started' ? 'on' : '')}
    </div>
    <div class="group">${act('Start over', { type: '__reset' })}</div>
    </div>
    </div>`
}

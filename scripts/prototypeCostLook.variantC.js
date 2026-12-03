// PROTOTYPE, throwaway (#435). Variant C, "Setups compared": the date screen stays as it is; under it, a full-width
// comparison puts every setup's cost range on one shared axis, then where each one's spend goes, then the prices used.

function variantC(ctx) {
  const sorted = [...ctx.setups].sort((a, b) => a.own[85] - b.own[85])
  const lede =
    sorted.length > 1
      ? `<span class="quiet">At 85%, agents would bill ${money(sorted[0].own[85])} with ${esc(nameC(sorted[0]))} up to ${money(sorted[sorted.length - 1].own[85])} with ${esc(nameC(sorted[sorted.length - 1]))}.</span>`
      : sorted.length
        ? `<span class="quiet">At 85%, agents would bill no more than ${money(sorted[0].own[85])} with ${esc(shortName(sorted[0].setup))}.</span>`
        : undefined
  renderHeader(ctx, undefined, lede)
  const compared = ctx.setups.length ? `${rangeChartC(ctx, sorted)}${splitsC(sorted)}${pricesC(ctx)}` : noSetups()
  return `${renderPriceWarnings(ctx)}${layout(`${renderWhen(ctx)}${renderFinishGraph(ctx)}`, renderSide(ctx))}
    <section class="brief wide" aria-label="Cost">
      <div class="heading"><h2>What agents could bill, by setup</h2><a href="#">Agent setups</a></div>
${compared}
    </section>`
}

/** One row per setup on one dollar axis: a line from the 50% to the 95% cost, a dot at each confidence, 85% stressed. */
function rangeChartC(ctx, sorted) {
  const hi = Math.max(...sorted.map((r) => r.own[95]))
  const lo = Math.min(...sorted.map((r) => r.own[50]))
  const step = niceStep(hi - lo)
  const floor = Math.max(0, Math.floor((lo - (hi - lo) * 0.08) / step) * step)
  const top = hi + (hi - floor) * 0.08
  const x = (v) => ((v - floor) / (top - floor)) * 100
  const ticks = []
  for (let t = floor; t <= top; t += step) ticks.push(t)
  const grid = ticks.map((t) => `<span class="tick" style="left:${x(t)}%"><i>${money(t)}</i></span>`).join('')
  const rows = sorted
    .map((r) => {
      const dots = P.map(
        (p) =>
          `<span class="dot${p === 85 ? ' stress' : ''}" style="left:${x(r.own[p])}%" tabindex="0"><i class="tip">${p}% confident it bills no more than ${money(r.own[p])}</i></span>`,
      ).join('')
      const stale = r.stalePrices.length && r.setup.plan.kind === 'metered' ? ' <span class="tag risk">stale prices</span>' : ''
      const plan = r.setup.plan.kind === 'metered' ? `${money(r.perTicket.mid)} a ticket` : `${r.setup.plan.seats} seats, ${r.medianMonths.toFixed(1)} months`
      return `
        <div class="range-row">
          <div class="who"><b>${esc(shortName(r.setup))}</b>${stale}<span class="faint">${esc(r.setup.harness)} · ${r.setup.plan.kind}</span></div>
          <div class="track"><span class="span" style="left:${x(r.own[50])}%;width:${x(r.own[95]) - x(r.own[50])}%"></span>${dots}<span class="label" style="left:${x(r.own[85])}%">${money(r.own[85])}</span></div>
          <div class="per">${plan}</div>
        </div>`
    })
    .join('')
  return `
      <div class="range-chart">
        <div class="range-row axis-row"><div class="who"></div><div class="track axis">${grid}</div><div class="per faint">per ticket</div></div>${rows}
      </div>
      <p class="note">Each line runs from the 50% to the 95% cost, on an axis that doesn't start at $0; the dots are 50, 70, 85 and 95% confident, and the labelled one is 85%, the date's confidence. AI spend only. The dates don't change.</p>`
}

function niceStep(span) {
  return [25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find((s) => span / s <= 6) ?? 10000
}
/** The setup's name, saying which is the subscription when two share a model and effort. */
function nameC(r) {
  return `${shortName(r.setup)}${r.setup.plan.kind === 'subscription' ? ' (subscription)' : ''}`
}

/** Where each metered setup's spend goes, as small multiples on the same 100%. */
function splitsC(sorted) {
  const metered = sorted.filter((r) => r.setup.plan.kind === 'metered')
  if (!metered.length) return ''
  const rows = metered.map((r) => `<div class="split-row"><div class="who"><b>${esc(shortName(r.setup))}</b></div><div>${kindSplit(r)}</div></div>`).join('')
  const flat = sorted.filter((r) => r.setup.plan.kind === 'subscription')
  const flatNote = flat.length
    ? `<p class="note">${flat.map((r) => `${esc(nameC(r))} is a flat fee, so its spend doesn't split by token; metered, the same tickets would bill ${money(r.meteredEquivalent)} at 85%.`).join(' ')}</p>`
    : ''
  return `
      <h3 class="minor">Where the spend goes</h3>
      <div class="splits">${rows}</div>
      <p class="note">Share of each setup's cost by token kind; the tokens are the median simulation's. Cache reads are most of the tokens but, at a tenth of the input price, a smaller share of the cost.</p>${flatNote}`
}

function pricesC(ctx) {
  const models = [...new Set(ctx.setups.map((r) => r.setup.model))]
  const rows = models
    .map((model) => {
      const cells = CostModel.KINDS.map((k) => {
        const p = CostModel.priceInUse(ctx.state, model, k)
        const mark = p.source === 'typed' ? ' <span class="tag">typed</span>' : p.stale ? ' <span class="tag risk">stale</span>' : ''
        return `<td>$${p.perMillion}${mark}</td>`
      }).join('')
      return `<tr><td>${model}</td>${cells}<td>${fmtDate(ctx.state.prices[model].fetchedOn)}</td></tr>`
    })
    .join('')
  return `
      <details class="prices"><summary>Prices used, $ per million tokens</summary>
        <table class="compared">
          <thead><tr><th>Model</th>${CostModel.KINDS.map((k) => `<th>${CostModel.KIND_NAMES[k]}</th>`).join('')}<th>Fetched</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <p class="note">From models.dev. Type a price to override one; a typed price is kept when prices are fetched again.</p>
      </details>`
}

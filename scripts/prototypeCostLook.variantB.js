// PROTOTYPE, throwaway (#435). Variant B, "One answer": date and cost read as one sentence. The EM picks the setup to
// cost with; the headline and every date row carry its cost, and the side compares the other setups against it.

function variantB(ctx) {
  const picked = ctx.setups.find((r) => r.setup.id === ctx.picked) ?? ctx.setups[0]
  if (!picked) {
    renderHeader(ctx, undefined, noSetups())
    return `${layout(`${renderWhen(ctx)}${renderFinishGraph(ctx)}`, renderSide(ctx))}`
  }
  const end = `<span class="good">${fmtDate(ctx.r.dates[85])}</span>`
  renderHeader(
    ctx,
    `Starting ${fmtDate(ctx.state.milestone.startDate)}: 85% confident of finishing by ${end}, for no more than <span class="cost-figure">${money(picked.own[85])}</span>`,
    `<span class="quiet">Costed with ${esc(CostModel.setupName(picked.setup))}, ${picked.setup.plan.kind}. AI spend only.</span>`,
  )
  const chooser = ctx.setups.length > 1 ? setupChooserB(ctx, picked) : ''
  const extra = (p) => `<span class="row-cost">and bills no more than <b>${money(picked.own[p])}</b></span>`
  const main = `${renderPriceWarnings(ctx)}${layout(`${chooser}${renderWhen(ctx, extra)}${renderFinishGraph(ctx)}`, renderSide(ctx, sideB(ctx, picked)))}`
  return main
}

function setupChooserB(ctx, picked) {
  const buttons = ctx.setups
    .map(
      (r) =>
        `<button class="${r === picked ? 'on' : ''}" onclick="pickSetup('${r.setup.id}')">${esc(shortName(r.setup))}${r.setup.plan.kind === 'subscription' ? ' (subscription)' : ''}</button>`,
    )
    .join('')
  return `
    <div class="chooser"><span class="label">Cost with</span><div class="modes">${buttons}</div></div>`
}

function sideB(ctx, picked) {
  const others = ctx.setups
    .filter((r) => r !== picked)
    .map((r) => {
      const d = r.own[85] - picked.own[85]
      const cls = d > 0 ? 'later' : 'sooner'
      return `<li><span>${esc(shortName(r.setup))}${r.setup.plan.kind === 'subscription' ? ' <span class="faint">subscription</span>' : ''}</span><span class="${cls}">${d > 0 ? '+' : '−'}${money(Math.abs(d))}</span></li>`
    })
    .join('')
  const compare = others ? `<p class="sub">At 85%, against ${esc(shortName(picked.setup))}</p><ul class="compare">${others}</ul>` : ''
  const where =
    picked.setup.plan.kind === 'metered'
      ? `${kindSplit(picked, { tokens: false })}<p class="note">${money(picked.perTicket.mid)} a ticket, typically; ${money(picked.perTicket.low)}–${money(picked.perTicket.high)}.</p>`
      : `<p class="note">${picked.setup.plan.seats} seats × $${picked.setup.plan.feePerSeatMonth} a month, ${picked.medianMonths.toFixed(1)} months to the finish. Metered instead: ${money(picked.meteredEquivalent)}.</p>`
  return `
        <div class="side-section">
          <div class="heading"><h2>Agent setup</h2><a href="#">Change</a></div>
          <p class="note">${esc(CostModel.setupName(picked.setup))}, ${picked.setup.plan.kind}.</p>
          ${where}
          ${compare}
          <p class="note quiet">${pricesNote(ctx)}</p>
        </div>`
}

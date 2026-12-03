// PROTOTYPE, throwaway (#435). Variant A, "Its own section": the date keeps the headline; a "What it could cost"
// section under the dates gives a row per agent setup at the same four confidences, each opening to where its cost goes.

function variantA(ctx) {
  renderHeader(ctx)
  const cost = ctx.setups.length ? costTableA(ctx) : noSetups()
  const main = `${renderPriceWarnings(ctx)}${layout(
    `${renderWhen(ctx)}
    <section class="brief" aria-label="Cost">
      <div class="heading"><h2>What agents could bill</h2><a href="#">Agent setups</a></div>
${cost}
    </section>${renderFinishGraph(ctx)}`,
    renderSide(ctx),
  )}`
  return main
}

function costTableA(ctx) {
  const rows = ctx.setups
    .map((r) => {
      const cells = P.map((p) => `<td class="${p === 85 ? 'stress' : ''}">${money(r.own[p])}</td>`).join('')
      const stale = r.stalePrices.length && r.setup.plan.kind === 'metered' ? ' <span class="tag risk">stale prices</span>' : ''
      const typed = r.typedPrices.length ? ' <span class="tag">typed price</span>' : ''
      return `
        <tbody class="setup-rows">
          <tr><th scope="row">${esc(CostModel.setupName(r.setup))}${stale}${typed}<div class="plan">${planWords(r, ctx.state)}</div></th>${cells}</tr>
          <tr class="more"><td colspan="5">
            <details><summary>Where it goes</summary>${whereItGoesA(r, ctx)}</details>
          </td></tr>
        </tbody>`
    })
    .join('')
  return `      <table class="compared cost">
        <thead><tr><th></th>${P.map((p) => `<th>${p}% confident</th>`).join('')}</tr></thead>${rows}
      </table>
      <p class="note">AI spend only, never more than this in ${ctx.headline}% of simulations: each simulation costs every ticket it builds. The dates don't change. ${pricesNote(ctx)}</p>`
}

function whereItGoesA(r, ctx) {
  if (r.setup.plan.kind === 'subscription') {
    return `<div class="where">
        <p class="note">A flat fee, so it doesn't follow tokens: it grows with the months to the finish, not the tickets. Over the median simulation's ${ctx.r.medianTickets} tickets it averages ${money(r.own[50] / ctx.r.medianTickets)} a ticket.</p>
        <p class="note">Metered instead, the same tickets would bill ${money(r.meteredEquivalent)} at 85%.</p>
      </div>`
  }
  return `<div class="where">
        ${kindSplit(r)}
        <p class="note">A ticket bills ${money(r.perTicket.low)}–${money(r.perTicket.high)}, ${money(r.perTicket.mid)} typically, from the setup's usage per ticket. Tokens are the median simulation's.</p>
      </div>`
}

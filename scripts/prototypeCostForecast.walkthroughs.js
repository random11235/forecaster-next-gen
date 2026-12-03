// PROTOTYPE, throwaway (#435). Guided walkthroughs, click handling and start-up.
// --- walkthroughs ------------------------------------------------------
const OPUS_SUB = { type: 'addSetup', preset: 'opusMedium', plan: 'subscription' }
const SCENARIOS = [
  {
    title: 'Cheap per token, dear per ticket',
    start: [],
    text: `The team has Claude Code · Opus 5.5 · medium on a metered plan. Add two more setups and compare them side by side.`,
    watch: `Sonnet 5.5's prices are 40% below Opus 5.5's, yet at high effort it costs more per ticket: it uses about three times the tokens. Haiku 5.5 at low effort is far cheaper. Under <b>By token kind</b>, see how much of the bill is output and cache, not input. Under <b>By ticket</b>, every ticket costs the same range: is a breakdown by ticket worth showing while usage belongs to the setup?`,
    steps: [
      ['Add Sonnet 5.5 · high, metered', { type: 'addSetup', preset: 'sonnetHigh', plan: 'metered' }],
      ['Add Haiku 5.5 · low, metered', { type: 'addSetup', preset: 'haikuLow', plan: 'metered' }],
    ],
  },
  {
    title: 'A slower team on a subscription',
    start: [OPUS_SUB],
    text: `The same setup twice: Opus 5.5 · medium, once metered and once on a subscription (2 seats × $200 a month). Slow the pace down, then add a seat.`,
    watch: `Metered cost doesn't move when the pace slows: the same tickets take the same tokens. The subscription grows with every month to the finish, so a slower team pays more for the same work. Compare the subscription's cost with its <b>metered instead</b> line: at these usages a seat only pays off if it builds a lot of tickets a month, and it charges for whole months whatever share of them goes to this milestone. Also: the glossary says a setup is harness · model · effort, yet here one setup appears twice, once per plan. Should the plan be part of what makes a setup?`,
    steps: [
      ['Slower pace', { type: 'changePace', faster: false }],
      ['Slower pace again', { type: 'changePace', faster: false }],
      ['Add a seat to the subscription', { type: 'changeSeats', id: 's2', by: 1 }],
      ['Bill every month started', { type: 'setRule', name: 'months', value: 'started' }],
    ],
  },
  {
    title: 'How sure is the cost?',
    start: [{ type: 'addSetup', preset: 'sonnetHigh', plan: 'metered' }],
    text: `By default each ticket draws its own usage from the setup's range. Switch to one draw per trial, shared by all its tickets, and back.`,
    watch: `With a draw per ticket, a hundred-odd tickets average out: the 95% cost sits close to the 50% cost, and nearly all the spread comes from growth. With one draw per trial the range opens up. The engine shares one growth draw per trial for the same reason ("don't average several draws"). Which is honest: are a milestone's tickets heavy or light together, the way its epics over-run together?`,
    steps: [
      ['Draw usage once per trial', { type: 'setRule', name: 'usageDraw', value: 'perTrial' }],
      ['Widen ambiguity', { type: 'changeAmbiguity', widen: true }],
      ['Back to a draw per ticket', { type: 'setRule', name: 'usageDraw', value: 'perTicket' }],
    ],
  },
  {
    title: 'Two ways to read 85%',
    start: [OPUS_SUB],
    text: `"Read at the same confidence" can mean two things: the cost's own 85th percentile, or the cost of the trials that finish on the 85% date. Each setup card shows both rows. Widen the ambiguity to pull them apart.`,
    watch: `For the subscription the two rows agree: its cost is a function of the date. For the metered setup they differ: its cost follows tickets built, and trials finishing on a given date span a range of ticket counts, so the second row can be below the first. The second row also rests on only the trials that finish that week (the number in brackets). Which reading should the headline be?`,
    steps: [
      ['Widen ambiguity', { type: 'changeAmbiguity', widen: true }],
      ['Widen ambiguity again', { type: 'changeAmbiguity', widen: true }],
      ['Faster pace', { type: 'changePace', faster: true }],
    ],
  },
  {
    title: 'Prices go stale',
    start: [{ type: 'addSetup', preset: 'sonnetHigh', plan: 'metered' }],
    text: `Prices were fetched on 2026-12-01 and are flagged stale after 14 days. Let time pass, type a price, then fetch again.`,
    watch: `A month on, both setups carry a stale flag and the cost still uses the old prices. A typed price is never flagged stale, and fetching again keeps it, so it can silently drift from the live price: should a typed price show the fetched price beside it, or lapse when a new fetch differs?`,
    steps: [
      ['A month passes', { type: 'timePasses', days: 30 }],
      ['Type Opus 5.5 output price: $30', { type: 'typePrice', model: 'Opus 5.5', kind: 'output', perMillion: 30 }],
      ['Fetch prices again', { type: 'refreshPrices' }],
      ['A month passes', { type: 'timePasses', days: 30 }],
      ['Clear typed prices', { type: 'clearTypedPrices' }],
    ],
  },
  {
    title: 'Things that should be refused',
    start: [],
    text: `Try the inputs the model should turn away, and one it lets through.`,
    watch: `A duplicate setup, a usage range upside down and a subscription with no seats are refused and nothing changes. Removing the last setup is allowed: the date is still forecast, with no cost. Should a team with no setups see a prompt to add one instead?`,
    steps: [
      ['Add Opus 5.5 · medium, metered (again)', { type: 'addSetup', preset: 'opusMedium', plan: 'metered' }],
      ['Type Opus output usage: 90k to 30k', { type: 'typeUsage', id: 's1', kind: 'output', low: 90e3, high: 30e3 }],
      ['Switch Opus to a subscription', { type: 'switchPlan', id: 's1' }],
      ['Remove a seat', { type: 'changeSeats', id: 's1', by: -1 }],
      ['Remove another seat', { type: 'changeSeats', id: 's1', by: -1 }],
      ['Remove the last setup', { type: 'removeSetup', id: 's1' }],
    ],
  },
]

function startScenario(i) {
  let s = CostModel.initialState()
  for (const a of SCENARIOS[i].start) s = CostModel.reduce(s, a)
  state = { ...s, notice: { refused: false, text: `Walkthrough “${SCENARIOS[i].title}” started from a fresh state.` } }
  result = CostModel.forecast(state)
  changes = null
  walk = { tab: i, step: 0 }
  render()
}

function renderWalkthroughs() {
  const sc = SCENARIOS[walk.tab]
  const tabs = SCENARIOS.map((s, i) => `<button class="${i === walk.tab ? 'active' : ''}" data-tab="${i}">${i + 1}. ${s.title}</button>`).join('')
  const steps = sc.steps
    .map(
      ([label], i) =>
        `<li class="${i < walk.step ? 'done' : ''}"><button ${i === walk.step ? 'class="primary"' : 'disabled'} data-step="${i}">${label}</button></li>`,
    )
    .join('')
  document.getElementById('walkthroughs').innerHTML = `
    <div class="tabs">${tabs}</div>
    <p class="intro">${sc.text}</p>
    <div class="watch"><b>Watch for:</b> ${sc.watch}</div>
    <button data-start="${walk.tab}">Start this walkthrough (resets)</button>
    <ol class="steps">${steps}</ol>
    ${walk.step >= sc.steps.length ? `<p class="muted small">Done. Free play still works from here.</p>` : ''}`
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b) return
  if (b.dataset.act) {
    const a = JSON.parse(b.dataset.act)
    if (a.type === '__reset') {
      state = { ...CostModel.initialState(), notice: { refused: false, text: 'Started over.' } }
      result = CostModel.forecast(state)
      changes = null
      return render()
    }
    return dispatch(a)
  }
  if (b.dataset.typeUsage) {
    const form = b.closest('.usage-form')
    const [lo, hi] = [...form.querySelectorAll('input')].map((x) => parseFloat(x.value) * 1e3)
    return dispatch({ type: 'typeUsage', id: b.dataset.typeUsage, kind: form.querySelector('select').value, low: lo, high: hi })
  }
  if (b.dataset.tab) {
    walk = { tab: +b.dataset.tab, step: 0 }
    return startScenario(+b.dataset.tab)
  }
  if (b.dataset.start) return startScenario(+b.dataset.start)
  if (b.dataset.step) {
    const i = +b.dataset.step
    if (i !== walk.step) return
    walk.step++
    return dispatch(SCENARIOS[walk.tab].steps[i][1])
  }
})

startScenario(0)

// PROTOTYPE, throwaway (#450, map #435). Where the EM enters the team's agent setups and their usage per ticket.
// Shared by the three variants: the sample catalogue and scenarios, the team's state (in memory only), field widgets,
// the Inputs screen's existing sections (mocked in the app's own classes), and the floating switcher.

const KINDS = ['input', 'output', 'cacheWrite', 'cacheRead']
const KIND_NAMES = { input: 'Input', output: 'Output', cacheWrite: 'Cache write', cacheRead: 'Cache read' }
const HARNESSES = ['Claude Code', 'Codex']
const EFFORTS = ['low', 'medium', 'high', 'xhigh']

/** A slice of models.dev's catalogue: provider + API id, with the $/M prices as fetched. Sample figures. */
const CATALOGUE = [
  { provider: 'Anthropic', id: 'claude-opus-5-5', name: 'Opus 5.5', price: { input: 5, output: 25, cacheWrite: 6.25, cacheRead: 0.5 } },
  { provider: 'Anthropic', id: 'claude-sonnet-5-5', name: 'Sonnet 5.5', price: { input: 3, output: 15, cacheWrite: 3.75, cacheRead: 0.3 } },
  { provider: 'Anthropic', id: 'claude-haiku-5-5', name: 'Haiku 5.5', price: { input: 1, output: 5, cacheWrite: 1.25, cacheRead: 0.1 } },
  { provider: 'OpenAI', id: 'gpt-5.5-codex', name: 'GPT-5.5 Codex', price: { input: 1.25, output: 10, cacheWrite: 0, cacheRead: 0.125 } },
  { provider: 'OpenAI', id: 'gpt-5.5-mini', name: 'GPT-5.5 mini', price: { input: 0.25, output: 2, cacheWrite: 0, cacheRead: 0.025 } },
]
const modelOf = (id) => CATALOGUE.find((m) => m.id === id)

/** Starting ranges a new setup is offered (SWE-rebench's middle half, per #438), in tokens per ticket. */
const BENCH = {
  input: [40e3, 120e3],
  output: [25e3, 80e3],
  cacheWrite: [80e3, 250e3],
  cacheRead: [0.6e6, 2.0e6],
}

const k = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : `${Math.round(n / 1e3)}k`)
const money = (n) => '$' + (n >= 100 ? Math.round(n).toLocaleString('en-US') : n.toFixed(2))
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const fmtDate = (iso) => `${+iso.slice(8, 10)} ${MONTHS[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`

function newSetup(id, over = {}) {
  return {
    id,
    harness: 'Claude Code',
    modelId: 'claude-opus-5-5',
    effort: 'medium',
    plan: { kind: 'metered', seats: 4, fee: 200, feeAsOf: '2026-12-05' },
    overrides: {},
    source: 'typed',
    usage: structuredClone(BENCH),
    measured: { tickets: 0, usage: null },
    ...over,
  }
}

const SCENARIOS = {
  three: {
    name: 'Three setups',
    make: () => ({
      setups: [
        newSetup('s1', {
          source: 'measured',
          measured: { tickets: 12, usage: { input: [55e3, 140e3], output: [30e3, 95e3], cacheWrite: [110e3, 300e3], cacheRead: [0.9e6, 2.6e6] } },
        }),
        newSetup('s2', {
          modelId: 'claude-sonnet-5-5',
          effort: 'high',
          plan: { kind: 'subscription', seats: 4, fee: 200, feeAsOf: '2026-11-20' },
          usage: { input: [120e3, 350e3], output: [100e3, 280e3], cacheWrite: [250e3, 600e3], cacheRead: [2.5e6, 6e6] },
          measured: { tickets: 3, usage: null },
        }),
        newSetup('s3', { harness: 'Codex', modelId: 'gpt-5.5-codex', effort: 'high', overrides: { output: 12 } }),
      ],
      costedId: 's1',
    }),
  },
  one: { name: 'One setup, 3 measured', make: () => ({ setups: [newSetup('s1', { measured: { tickets: 3, usage: null } })], costedId: 's1' }) },
  none: { name: 'No setups yet', make: () => ({ setups: [], costedId: null }) },
}

const params = new URLSearchParams(location.search)
let scenario = SCENARIOS[params.get('scenario')] ? params.get('scenario') : 'three'
/** The team's state, in memory. `open` is the setup being edited; `wizard` is variant C's add/edit steps. */
let team = { ...SCENARIOS[scenario].make(), fetchedOn: '2026-12-04', today: '2026-12-05', open: null, wizard: null, nextId: 10 }

const setupById = (id) => team.setups.find((s) => s.id === id)
const setupName = (s) => `${s.harness} · ${modelOf(s.modelId).name} · ${s.effort}`
const priceOf = (s, kind) => s.overrides[kind] ?? modelOf(s.modelId).price[kind]
const usageInUse = (s) => (s.source === 'measured' && s.measured.usage ? s.measured.usage : s.usage)
const MEASURED_FROM = 5

/** A typical ticket's cost: midpoints of usage × price. Rough, for the prototype's hints only. */
function perTicket(s, usage = usageInUse(s)) {
  return KINDS.reduce((sum, kind) => sum + (((usage[kind][0] + usage[kind][1]) / 2) * priceOf(s, kind)) / 1e6, 0)
}
function totalTokens(usage) {
  return [KINDS.reduce((a, kd) => a + usage[kd][0], 0), KINDS.reduce((a, kd) => a + usage[kd][1], 0)]
}
function planLine(s) {
  return s.plan.kind === 'metered' ? `metered, ${money(perTicket(s))} a ticket typically` : `subscription, ${s.plan.seats} seats × ${money(s.plan.fee)} a month`
}
function usageLine(s) {
  const [lo, hi] = totalTokens(usageInUse(s))
  return `${k(lo)}–${k(hi)} tokens a ticket, ${s.source === 'measured' ? `measured on ${s.measured.tickets} tickets` : 'typed'}`
}

// ---- state changes: every widget calls these, then the page draws again ----

function set(id, path, value) {
  const s = id === 'draft' ? team.wizard.draft : setupById(id)
  const keys = path.split('.')
  let o = s
  for (const key of keys.slice(0, -1)) o = o[key]
  o[keys.at(-1)] = value
  draw()
}
function setRange(id, kind, end, value) {
  const s = id === 'draft' ? team.wizard.draft : setupById(id)
  s.usage[kind][end] = Number(value) * 1e3
  draw()
}
function setOverride(id, kind, value) {
  const s = id === 'draft' ? team.wizard.draft : setupById(id)
  if (value === '') delete s.overrides[kind]
  else s.overrides[kind] = Number(value)
  draw()
}
function openSetup(id) {
  team.open = team.open === id ? null : id
  draw()
}
function addSetup() {
  const s = newSetup('s' + team.nextId++)
  team.setups.push(s)
  team.costedId ??= s.id
  team.open = s.id
  draw()
}
function removeSetup(id) {
  team.setups = team.setups.filter((s) => s.id !== id)
  if (team.costedId === id) team.costedId = team.setups[0]?.id ?? null
  if (team.open === id) team.open = null
  draw()
}
function costWith(id) {
  team.costedId = id
  draw()
}

// ---- field widgets, each a piece of a setup's form; the variants lay them out ----

function sel(id, path, options, value, label) {
  return `<select onchange="set('${id}','${path}',this.value)" aria-label="${label}">${options
    .map(([v, t]) => `<option value="${v}"${v === value ? ' selected' : ''}>${esc(t)}</option>`)
    .join('')}</select>`
}

function modelFields(s, id = s.id) {
  const models = CATALOGUE.map((m) => [m.id, `${m.name} (${m.provider})`])
  return `<div class="pf-row">
      <label>Harness ${sel(
        id,
        'harness',
        HARNESSES.map((h) => [h, h]),
        s.harness,
        'Harness',
      )}</label>
      <label>Model ${sel(id, 'modelId', models, s.modelId, 'Model')} <span class="faint">from models.dev: <code>${esc(modelOf(s.modelId).id)}</code></span></label>
      <label>Effort ${sel(
        id,
        'effort',
        EFFORTS.map((e) => [e, e]),
        s.effort,
        'Effort',
      )}</label>
    </div>`
}

function planFields(s, id = s.id) {
  const sub = s.plan.kind === 'subscription'
  const subFields = sub
    ? `<div class="pf-row">
        <label>Seats <input type="number" min="1" value="${s.plan.seats}" onchange="set('${id}','plan.seats',+this.value)"></label>
        <label>Fee per seat a month <span>$<input type="number" min="0" value="${s.plan.fee}" onchange="set('${id}','plan.fee',+this.value)"></span></label>
        <label>As of <input type="date" value="${s.plan.feeAsOf}" onchange="set('${id}','plan.feeAsOf',this.value)"></label>
      </div>
      <p class="note">Costed as seats × fee × the months from the start date to each simulation's finish.</p>`
    : `<p class="note">Costed per token, at the model's prices below.</p>`
  return `<fieldset class="levels" aria-label="Pricing plan">
      <label><input type="radio" name="plan-${id}" ${!sub ? 'checked' : ''} onchange="set('${id}','plan.kind','metered')"> Metered</label>
      <label><input type="radio" name="plan-${id}" ${sub ? 'checked' : ''} onchange="set('${id}','plan.kind','subscription')"> Subscription</label>
    </fieldset>${subFields}`
}

function priceFields(s, id = s.id) {
  const m = modelOf(s.modelId)
  const stale = (Date.parse(team.today) - Date.parse(team.fetchedOn)) / 864e5 > 7
  const rows = KINDS.map((kind) => {
    const typed = s.overrides[kind]
    const chip =
      typed != null && typed !== m.price[kind]
        ? `<span class="chip">reads differently: models.dev has $${m.price[kind]} <button class="link" onclick="setOverride('${id}','${kind}','')">Follow models.dev</button></span>`
        : ''
    return `<tr><td>${KIND_NAMES[kind]}</td><td class="num">$${m.price[kind]}</td>
      <td><input type="number" step="any" min="0" placeholder="—" value="${typed ?? ''}" onchange="setOverride('${id}','${kind}',this.value)" aria-label="${KIND_NAMES[kind]} price, yours"> ${chip}</td></tr>`
  }).join('')
  return `<table class="pf-table"><thead><tr><th>Per million tokens</th><th>models.dev</th><th>Yours</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="note quiet">Fetched ${fmtDate(team.fetchedOn)}${stale ? ', <span class="risk">stale</span>' : ''}. Type a price to use yours instead.${
      s.plan.kind === 'subscription' ? ' On a subscription, prices only give the "metered instead" comparison.' : ''
    }</p>`
}

function usageFields(s, id = s.id) {
  const n = s.measured.tickets
  const canMeasure = n >= MEASURED_FROM
  const measuredLabel = canMeasure
    ? `Measured <span class="faint">last ${Math.min(n, 20)} of ${n} tickets built with this setup</span>`
    : `Measured <span class="faint">offered once ${MEASURED_FROM} tickets are measured: ${n} so far</span>`
  const measured = s.source === 'measured' && s.measured.usage
  const rows = KINDS.map((kind) => {
    const [lo, hi] = s.usage[kind]
    const m = s.measured.usage?.[kind]
    return `<tr><td>${KIND_NAMES[kind]}</td>
      <td class="${measured ? 'dim' : ''}"><input type="number" min="0" value="${lo / 1e3}" onchange="setRange('${id}','${kind}',0,this.value)" aria-label="${KIND_NAMES[kind]} low"> <span class="to">to</span>
        <input type="number" min="0" value="${hi / 1e3}" onchange="setRange('${id}','${kind}',1,this.value)" aria-label="${KIND_NAMES[kind]} high"> <span class="unit">k</span></td>
      ${canMeasure ? `<td class="num ${measured ? '' : 'dim'}">${m ? `${k(m[0])}–${k(m[1])}` : '—'}</td>` : ''}</tr>`
  }).join('')
  return `<fieldset class="levels" aria-label="Source of usage">
      <label><input type="radio" name="src-${id}" ${s.source === 'typed' ? 'checked' : ''} onchange="set('${id}','source','typed')"> Typed</label>
      <label><input type="radio" name="src-${id}" ${s.source === 'measured' ? 'checked' : ''} ${canMeasure ? '' : 'disabled'} onchange="set('${id}','source','measured')"> ${measuredLabel}</label>
    </fieldset>
    <table class="pf-table"><thead><tr><th>Tokens a ticket</th><th>Typed range</th>${canMeasure ? '<th>Measured</th>' : ''}</tr></thead><tbody>${rows}</tbody></table>
    <p class="note quiet">Typed ranges start at SWE-rebench's middle half for a ticket. Thinking counts as output.</p>`
}

// ---- the Inputs screen's existing sections, mocked in the app's own markup ----

function section(n, label, hint, body, id = label.toLowerCase().replace(/\W+/g, '-')) {
  return `<section class="input" id="${id}" aria-label="${label}">
      <div class="label"><span class="number">${String(n).padStart(2, '0')}</span><h2>${label}</h2><p>${hint}</p></div>
      <div class="body">${body}</div>
    </section>`
}
const HOST = [
  ['Milestone', 'The milestone and where it starts.', `<p>Launch · starts 7 Dec 2026 · 120 tickets remaining</p>`],
  ['Cadence', 'The length of period sampled.', `<p>7 days</p>`],
  ['Pace', 'Tickets finished a period.', `<p>8–16 tickets a week, typed</p>`],
  ['Ambiguity', 'How well the work is understood.', `<p>Medium <span class="range">1.0–1.5×</span></p>`],
  ['Growth', 'How much the work may grow, by ambiguity.', `<p class="note">Low 1.0–1.2× · Medium 1.0–1.5× · High 1.2–2.0×</p>`],
]
function hostSections(from = 1) {
  return HOST.map(([l, h, b], i) => section(from + i, l, h, b)).join('\n')
}

function setHeader(heading, lede, context = 'Launch') {
  document.querySelector('main > header').innerHTML = `<p class="context">${context}</p><h1>${heading}</h1>${lede ? `<p class="lede">${lede}</p>` : ''}`
}
/** Adds (or takes away) a sidebar link to a screen of its own, marking which screen is current. */
function setNav(current, extra) {
  const links = document.querySelector('nav .links')
  const screens = [['/', 'Milestone forecast'], ['/inputs', 'Inputs'], ...(extra ? [['/setups', extra]] : []), ['/how-it-works', 'How it works']]
  links.innerHTML = screens.map(([p, n]) => `<a href="#"${p === current ? ' aria-current="page"' : ''}>${n}</a>`).join('')
}

// ---- the switcher ----

const VARIANTS = { A: 'A section on Inputs', B: 'A screen of its own', C: 'Add-a-setup steps' }
const RENDER = { A: () => variantA(), B: () => variantB(), C: () => variantC() }
let variant = VARIANTS[params.get('variant')] ? params.get('variant') : 'A'

function draw() {
  const p = new URLSearchParams(location.search)
  p.set('variant', variant)
  p.set('scenario', scenario)
  history.replaceState(null, '', '?' + p)
  document.getElementById('proto').innerHTML = RENDER[variant]()
  document.getElementById('state').textContent = JSON.stringify(
    {
      costedId: team.costedId,
      open: team.open,
      wizard: team.wizard && { step: team.wizard.step, editing: team.wizard.editing },
      setups: team.setups.map((s) => ({ id: s.id, name: setupName(s), plan: s.plan, source: s.source, overrides: s.overrides })),
    },
    null,
    1,
  )
  document.getElementById('switcher').innerHTML =
    `<button onclick="cycle(-1)" aria-label="Previous variant">←</button><b>${variant} (${VARIANTS[variant]})</b><button onclick="cycle(1)" aria-label="Next variant">→</button>` +
    `<select onchange="pickScenario(this.value)">${Object.entries(SCENARIOS)
      .map(([key, sc]) => `<option value="${key}"${key === scenario ? ' selected' : ''}>${sc.name}</option>`)
      .join('')}</select>`
}
function cycle(d) {
  const ks = Object.keys(VARIANTS)
  variant = ks[(ks.indexOf(variant) + d + ks.length) % ks.length]
  team.open = null
  team.wizard = null
  draw()
}
function pickScenario(key) {
  scenario = key
  team = { ...team, ...SCENARIOS[key].make(), open: null, wizard: null }
  draw()
}
document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea, select, [contenteditable]')) return
  if (e.key === 'ArrowLeft') cycle(-1)
  if (e.key === 'ArrowRight') cycle(1)
})

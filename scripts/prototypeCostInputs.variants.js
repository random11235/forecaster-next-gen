// PROTOTYPE, throwaway (#450). The three variants, each its own layout.

// ---- A: a section on Inputs. Setups are a table under Growth; a row opens its form in place. The costed setup is a
// radio in the table. Everything that drives the forecast stays on one screen.
function variantA() {
  setNav('/inputs')
  setHeader('Inputs', 'What drives the forecast: the milestone, the team’s pace, how work grows, and what agents would bill.')
  const rows = team.setups
    .map((s) => {
      const open = team.open === s.id
      const form = open
        ? `<tr class="pf-open"><td colspan="5">
            <h3>Harness and model</h3>${modelFields(s)}
            <h3>Pricing plan</h3>${planFields(s)}
            <h3>Usage per ticket</h3>${usageFields(s)}
            <h3>Prices</h3>${priceFields(s)}
            <div class="actions"><button onclick="openSetup('${s.id}')">Done</button><button class="link risk" onclick="removeSetup('${s.id}')">Remove setup</button></div>
          </td></tr>`
        : ''
      return `<tr>
          <td><input type="radio" name="costed" ${team.costedId === s.id ? 'checked' : ''} onchange="costWith('${s.id}')" aria-label="Cost with this setup"></td>
          <td><b>${esc(setupName(s))}</b></td>
          <td>${planLine(s)}</td>
          <td>${usageLine(s)}</td>
          <td><button class="link" onclick="openSetup('${s.id}')">${open ? 'Close' : 'Edit'}</button></td>
        </tr>${form}`
    })
    .join('')
  const table = team.setups.length
    ? `<table class="pf-table pf-setups"><thead><tr><th title="The setup the forecast's headline costs with">Cost with</th><th>Setup</th><th>Plan</th><th>Usage per ticket</th><th></th></tr></thead><tbody>${rows}</tbody></table>`
    : `<p class="note">No agent setups yet: the forecast shows no cost.</p>`
  const body = `${table}<div class="actions"><button class="primary" onclick="addSetup()">Add a setup</button></div>`
  return (
    hostSections() +
    section(
      6,
      'Agent setups',
      'The harness, model and effort the team could build with, how each is billed, and what a ticket takes. The forecast costs with the one picked; the others show as differences.',
      body,
    )
  )
}

// ---- B: a screen of its own, "Agent setups", in the sidebar. A list on the left; the picked setup's whole form on the
// right, in numbered sections like Inputs. Inputs keeps only the date's drivers.
function variantB() {
  setNav('/setups', 'Agent setups')
  setHeader(
    'Agent setups',
    'What agents would bill to finish the milestone: the setups the team could build with, how each is billed, and what a ticket takes.',
    'Launch · costs the milestone, never moves its date',
  )
  const current = setupById(team.open) ?? team.setups[0]
  const list = team.setups
    .map(
      (s) => `<li class="${s === current ? 'on' : ''}"><button class="pf-pick" onclick="team.open='${s.id}';draw()">
          <b>${esc(`${modelOf(s.modelId).name} · ${s.effort}`)}</b>${team.costedId === s.id ? ' <span class="pf-badge">costed</span>' : ''}
          <span class="faint">${esc(s.harness)} · ${s.plan.kind}</span></button></li>`,
    )
    .join('')
  const aside = `<aside class="pf-list"><ul>${list}</ul><button class="primary" onclick="addSetup()">Add a setup</button></aside>`
  if (!current)
    return `<div class="pf-master">${aside}<div><p class="note">No agent setups yet. Add one to see a cost on the Milestone forecast.</p></div></div>`
  const costed =
    team.costedId === current.id
      ? `<p class="note">The forecast's headline costs with this setup.</p>`
      : `<button onclick="costWith('${current.id}')">Cost the forecast with this setup</button>`
  const sections = [
    section(1, 'Harness and model', 'The model is picked from models.dev, so its prices follow it.', modelFields(current), 'b-model'),
    section(2, 'Pricing plan', 'How this setup is billed.', planFields(current), 'b-plan'),
    section(3, 'Usage per ticket', 'Tokens one ticket takes with this setup, by kind.', usageFields(current), 'b-usage'),
    section(4, 'Prices', 'Fetched daily from models.dev; type one to override it.', priceFields(current), 'b-prices'),
  ].join('')
  return `<div class="pf-master">${aside}<div class="pf-detail">
      <div class="pf-detail-head"><h2>${esc(setupName(current))}</h2>${costed}<button class="link risk" onclick="removeSetup('${current.id}')">Remove</button></div>
      ${sections}</div></div>`
}

// ---- C: add-a-setup steps. Inputs lists each setup as one sentence; adding or editing one opens steps like the
// tracker's setup (Model, Plan, Usage, Check), held in a draft until "Use this setup". No costed-setup choice here:
// the forecast's "Cost with" picks it.
const C_STEPS = ['model', 'plan', 'usage', 'check']
const C_NAMES = { model: 'Model', plan: 'Plan', usage: 'Usage', check: 'Check' }

function startWizard(id) {
  const base = id ? setupById(id) : newSetup('s' + team.nextId++)
  team.wizard = { step: 'model', editing: id ?? null, draft: structuredClone(base) }
  draw()
}
function wizardGo(step) {
  team.wizard.step = step
  draw()
}
function wizardUse() {
  const { draft, editing } = team.wizard
  if (editing) team.setups = team.setups.map((s) => (s.id === editing ? draft : s))
  else team.setups.push(draft)
  team.costedId ??= draft.id
  team.wizard = null
  draw()
}

function variantC() {
  setNav('/inputs')
  setHeader('Inputs', 'What drives the forecast: the milestone, the team’s pace, how work grows, and what agents would bill.')
  return (team.wizard ? wizardSection() : summarySection()) + hostSections(2)
}

function summarySection() {
  const lines = team.setups
    .map(
      (s) => `<li><b>${esc(setupName(s))}</b>: ${planLine(s)}; ${usageLine(s)}.
          <button class="link" onclick="startWizard('${s.id}')">Change</button> <button class="link risk" onclick="removeSetup('${s.id}')">Remove</button></li>`,
    )
    .join('')
  const body = `<div class="setup-summary pf-summary">
      ${team.setups.length ? `<ul class="pf-lines">${lines}</ul>` : '<p class="note">No agent setups yet: the forecast shows no cost.</p>'}
      <p class="note quiet">Prices from models.dev, fetched ${fmtDate(team.fetchedOn)}. The Milestone forecast's "Cost with" picks which setup its headline costs.</p>
    </div><div class="actions"><button class="primary" onclick="startWizard()">Add a setup</button></div>`
  return section(1, 'Agent setups', 'What the team could build with, and what each would bill.', body)
}

function wizardSection() {
  const { step, draft } = team.wizard
  const at = C_STEPS.indexOf(step)
  const steps = C_STEPS.map((s, i) =>
    s === step
      ? `<li aria-current="step">${C_NAMES[s]}</li>`
      : i < at
        ? `<li class="done"><a href="#" onclick="wizardGo('${s}');return false">${C_NAMES[s]}</a></li>`
        : `<li>${C_NAMES[s]}</li>`,
  ).join('')
  const body = {
    model: () =>
      `<p class="muted">Which harness, model and effort. The model comes from models.dev's catalogue, so its prices follow it.</p>${modelFields(draft, 'draft')}`,
    plan: () => `<p class="muted">How the team pays for it.</p>${planFields(draft, 'draft')}`,
    usage: () =>
      `<p class="muted">Tokens a ticket takes with ${esc(setupName(draft))}. Start from the benchmark's ranges and narrow them as you learn; once ${MEASURED_FROM} tickets are measured, use what they took.</p>${usageFields(draft, 'draft')}`,
    check: () => `<table class="pf-table check"><tbody>
        <tr><th>Setup</th><td>${esc(setupName(draft))}</td></tr>
        <tr><th>Plan</th><td>${planLine(draft)}</td></tr>
        <tr><th>Usage</th><td>${usageLine(draft)}</td></tr>
        <tr><th>A typical ticket</th><td>${money(perTicket(draft))} at metered prices</td></tr>
      </tbody></table>
      <details><summary>Prices (${Object.keys(draft.overrides).length ? 'some typed' : 'from models.dev'})</summary>${priceFields(draft, 'draft')}</details>`,
  }[step]()
  const back = at > 0 ? `<button onclick="wizardGo('${C_STEPS[at - 1]}')">Back</button>` : ''
  const next =
    step === 'check'
      ? `<button class="primary" onclick="wizardUse()">Use this setup</button>`
      : `<button class="primary" onclick="wizardGo('${C_STEPS[at + 1]}')">Next</button>`
  const nav = `<div class="actions setup-nav"><button onclick="team.wizard=null;draw()">Cancel</button>${back}${next}</div>`
  return section(
    1,
    team.wizard.editing ? 'Change a setup' : 'Add a setup',
    'Nothing changes until "Use this setup".',
    `<ol class="setup-steps" aria-label="Setup steps">${steps}</ol>${body}${nav}`,
  )
}

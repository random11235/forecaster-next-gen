// Prototype for epic #524, throwaway. The page: a thin shell over window.Model.
{
  // ============================================================
  // The page: a thin shell over the model.
  // ============================================================
  const Model = window.Model
  const SCENARIOS = window.SCENARIOS
  let scen = SCENARIOS[0],
    stepAt = 0
  let state = Model.initial(scen.setup)
  const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const { dayMonth, counted, pickSaid } = Model

  function dispatch(a) {
    state = Model.act(state, a)
    render()
  }
  function start(s) {
    scen = s
    stepAt = 0
    state = Model.initial(s.setup)
    render()
  }

  function bars(periods, extra = []) {
    const all = [...periods.map((p) => ({ ...p, kind: '' })), ...extra]
    all.sort((a, b) => a.start - b.start)
    const max = Math.max(1, ...all.map((p) => p.count))
    return `<div class="bars">${all.map((p) => `<div class="bar ${p.kind} ${p.count === 0 ? 'zero' : ''}"><span>${p.kind === 'skip' ? '' : p.count}</span><i style="height:${p.kind === 'skip' ? 100 : Math.max(2, (p.count / max) * 74)}px"></i></div>`).join('')}</div><div class="ticks">${all.map((p) => `<em>${dayMonth(p.start)}</em>`).join('')}</div>`
  }

  function column(which) {
    const v = Model.view(state, which),
      after = which === 'after',
      side = state[which]
    const c = state.cadence,
      p = v.period
    const m = side.milestone
    const failed =
      side.failed && after
        ? `<div class="note risk">Couldn’t read GitHub on ${dayMonth(side.failed.at)}: it couldn’t be reached. Pace is from the read of ${dayMonth(m.lastRead)}. <button class="link" data-a='{"type":"readAgain","label":"Try again"}'>Try again</button></div>`
        : side.failed
          ? `<div class="prob">Couldn’t reach GitHub.</div>`
          : ''
    const summary = after
      ? `<div class="kv"><span>Milestone</span><span>${v.picks.map((x) => `<div class="pick"><span>${esc(pickSaid(x.pick))} <span class="small">(${x.pick.kind})</span></span><span class="n ${x.finished === 0 ? 'zero' : ''}">${x.open} open · ${x.finished} finished</span></div>`).join('')}<div class="small">A ticket counts when any pick matches it.</div></span>${v.cPicks.length ? `<span>Comparable</span><span>${v.cPicks.map((x) => `<div class="pick"><span>${esc(pickSaid(x.pick))} <span class="small">(${x.pick.kind})</span></span><span class="n ${x.finished === 0 ? 'zero' : ''}">${x.open} open · ${x.finished} finished</span></div>`).join('')}</span>` : ''}<span>Spent so far</span><span>${v.spent} finished tickets since ${dayMonth(Model.START)}</span></div>`
      : `<div class="kv"><span>Milestone</span><span>${state.milestonePicks.map((x) => `${esc(pickSaid(x))} <span class="small">(${x.kind})</span>`).join(', ')} · ${v.open}</span>${state.comparablePicks.length ? `<span>Comparable</span><span>${state.comparablePicks.map((x) => `${esc(pickSaid(x))} <span class="small">(${x.kind})</span>`).join(', ')}</span>` : ''}<span>Spent so far</span><span>${v.spent} finished tickets since ${dayMonth(Model.START)}</span></div>`
    const conn = `<div class="box"><div class="top"><span><span class="dot ${state.online ? '' : 'off'}"></span>GitHub · <b>shop-team/shop</b> <span class="small">read ${dayMonth(side.readAt)}${state.online ? '' : ' · offline'}</span></span><button class="link" data-a='{"type":"readAgain","label":"Read again"}'>Read again</button></div>${summary}${failed}</div>`

    const typedNotice =
      after && side.typedNotice
        ? `<div class="note">Typed counts cleared: ${side.typedNotice.counts.length} were counts of ${side.typedNotice.at === 7 ? 'weeks' : side.typedNotice.at + '-day periods'}, and the cadence is now ${side.typedNotice.to} days. Type counts of ${side.typedNotice.to}-day sprints, or follow GitHub. <button class="link" data-a='{"type":"retype","label":"Type counts again"}'>Type counts again</button></div>`
        : ''
    const cadence = `<div class="sec"><div class="num">02</div><div class="ttl">Cadence</div><span class="big">${c}</span> day${c === 1 ? '' : 's'} <span class="small">· a ${p}</span>${typedNotice}</div>`

    let pace
    if (state.paceSource === 'typed') {
      const t = side.typed.counts
      const dated = t.map((n, i) => ({ start: Model.START + (Math.floor((state.today - Model.START) / c) - t.length + i) * c, count: n }))
      pace = `<div class="eyebrow">TYPED COUNTS</div>${t.length ? bars(dated) : ''}<div class="typed">${t.join(', ') || '<span class="small">none typed</span>'}</div>${t.length ? `<div class="line">Typed counts: ${counted(t.length, p)} entered.` : '<div class="line">'}${!after && side.typed.at !== c ? ` <span class="small">(typed as ${side.typed.at === 7 ? 'weeks' : side.typed.at + '-day periods'})</span>` : ''}</div>${t.length ? `<div class="line">Median ${Model.round1(medianOf(t))} a ${p}.</div>` : ''}${t.length < 4 ? `<div class="prob">Typed counts: ${counted(t.length, p)} entered. The forecast needs at least 4.</div>` : t.length < 8 ? `<div class="prob">${t.length} of 8 needed for reliable results</div>` : ''}`
    } else {
      const skipped = v.win.passed.map((x) => ({ ...x, kind: 'skip' }))
      const basis = after
        ? v.usesComparable
          ? `<div class="small">Pace basis: comparable work (${state.comparablePicks.map(pickSaid).join(', ')}).</div>`
          : v.fellBack
            ? ''
            : `<div class="small">Pace basis: the milestone’s own tickets, since ${dayMonth(Model.START)}.</div>`
        : ''
      const fallback =
        after && v.fellBack
          ? `<div class="note">Pace is the milestone’s own: comparable work (${state.comparablePicks.map(pickSaid).join(', ')}) finished no tickets in the ${counted(v.cRead, p)} read, so its pace can’t be the basis.</div>`
          : ''
      pace = `<div class="eyebrow">GITHUB</div>${v.win.periods.length ? bars(v.win.periods, skipped) : ''}${v.notes.lines.map((l) => `<div class="line">${esc(l)}</div>`).join('')}${v.counts.length ? `<div class="line"><b>${Model.round1(v.median)} a ${p}</b> <span class="small">median, range ${Math.min(...v.counts)}–${Math.max(...v.counts)}</span></div>` : ''}${basis}${fallback}${v.notes.problem ? `<div class="prob">${esc(v.notes.problem)}</div>` : ''}${v.notes.warning ? `<div class="prob">${esc(v.notes.warning)}</div>` : ''}`
    }
    const paceSec = `<div class="sec"><div class="num">03</div><div class="ttl">Pace</div><div class="grp"><button class="btn ${state.paceSource === 'tracker' ? 'on' : ''}" data-a='{"type":"source","value":"tracker","label":"Pace follows GitHub"}'>GitHub</button><button class="btn ${state.paceSource === 'typed' ? 'on' : ''}" data-a='{"type":"source","value":"typed","label":"Pace follows typed counts"}'>Typed counts</button></div>${pace}</div>`

    const st = v.step
    const stepSec = `<div class="sec"><div class="num">Setup</div><div class="ttl">Comparable work step</div>${st ? `<div><span class="big">${Model.round1(st.median)} a ${p}</span> <span class="small">pace, from ${st.from}, range ${st.low}–${st.high}, over ${counted(st.periods, p)}</span></div>${st.flag ? `<div class="small" style="color:var(--risk)">${esc(st.flag)}</div>` : ''}` : '<div class="small">No comparable work added.</div>'}<h3>Candidates (pace chips)</h3>${v.chips.map((x) => `<span class="chip">${esc(pickSaid(x.pick))} <span class="m">${Model.round1(x.median)} a ${p} · ${x.finished} finished · ${counted(x.periods, p)}</span></span>`).join('')}<div class="small">${after ? 'Each chip over its own pace window: from its first finished ticket, to its last if it has ended.' : 'Each chip read back from today, every whole period counted.'}</div></div>`

    const reads = after
      ? `<div class="store"><b>What the app holds</b><table>${[
          ['Milestone', side.milestone],
          ['Comparable', side.comparable],
        ]
          .filter(([, x]) => x)
          .map(
            ([n, x]) =>
              `<tr><td>${n} store</td><td>${x.tickets.length} tickets, from ${dayMonth(x.heldFrom)} · last read ${dayMonth(x.lastRead)} · membership checked ${dayMonth(x.membershipAt)}${x.incomplete ? ' · <b style="color:var(--risk)">incomplete</b>' : ''}</td></tr>`,
          )
          .join(
            '',
          )}<tr><td>Fixed reach</td><td>${Model.reachAfter(state.settings)} days = max(16 weeks, ${state.settings.longestCadence} × (9 + ${state.settings.mostSkips}))</td></tr></table></div>`
      : `<div class="store"><b>What the app holds</b><table>${[
          ['Milestone', side.milestone],
          ['Comparable', side.comparable],
        ]
          .filter(([, x]) => x)
          .map(
            ([n, x]) =>
              `<tr><td>${n} read</td><td>${x.tickets.length} tickets, finished since ${dayMonth(x.finishedSince)} · read ${dayMonth(x.readAt)}${x.incomplete ? ' · <b style="color:var(--risk)">incomplete</b>' : ''}</td></tr>`,
          )
          .join(
            '',
          )}<tr><td>Reach</td><td>${Model.reachBefore(c, state.skips.length)} days for this cadence and skips; changing either reads again (reachBack)</td></tr></table></div>`

    return `<section><div class="colhead ${after ? 'after' : ''}">${after ? 'After epic #524' : 'Today · Forecaster 3.3'}</div>${conn}${cadence}${paceSec}${stepSec}${reads}</section>`
  }
  function medianOf(xs) {
    const s = [...xs].sort((a, b) => a - b),
      m = s.length >> 1
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
  }

  function rail() {
    const steps = scen.steps
      .map(
        ([label, a], i) =>
          `<button class="btn ${i === stepAt ? 'next' : i < stepAt ? 'done' : ''}" ${i === stepAt ? '' : 'disabled'} data-step="${i}">${i + 1}. ${esc(label)}</button>`,
      )
      .join('')
    const sel = (key, label, opts) =>
      `<label class="set" for="set-${key}">${label}</label><select id="set-${key}" data-set="${key}">${opts.map(([v, t]) => `<option value="${v}" ${String(state.settings[key]) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select>`
    const b = (label, a) => `<button class="btn" data-a='${esc(JSON.stringify({ ...a, label }))}'>${esc(label)}</button>`
    return `<h2 style="margin-top:0">Walkthroughs</h2><div class="tabs">${SCENARIOS.map((s) => `<button class="tab ${s === scen ? 'on' : ''}" data-scen="${s.id}">${esc(s.title)}</button>`).join('')}</div>
  <div class="scen"><div class="tickets">${scen.tickets}</div><p>${esc(scen.text)}</p><p class="watch"><b>Watch:</b> ${esc(scen.watch)}</p>${steps}<button class="link" data-scen="${scen.id}">Start over</button></div>
  <h2>Free play</h2>
  <div class="small">Cadence</div><div class="grp">${[1, 3, 7, 14].map((n) => `<button class="btn ${state.cadence === n ? 'on' : ''}" data-a='{"type":"cadence","value":${n},"label":"Cadence ${n} days"}'>${n}d</button>`).join('')}</div>
  <div class="grp"><button class="btn ${state.online ? 'on' : ''}" data-a='{"type":"online","value":true,"label":"Online"}'>Online</button><button class="btn ${state.online ? '' : 'on'}" data-a='{"type":"online","value":false,"label":"Offline"}'>Offline</button></div>
  ${b('Read again', { type: 'readAgain' })}${b('A week passes', { type: 'week' })}${b('Skip the latest whole period (or count it again)', { type: 'skip' })}
  <div class="small">In GitHub</div>
  ${b('Close a milestone ticket as completed', { type: 'close', reason: 'completed' })}${b('Close a milestone ticket as a duplicate', { type: 'close', reason: 'duplicate' })}${b('Close a milestone ticket as not planned', { type: 'close', reason: 'not planned' })}${b('Finish a ready-for-human ticket', { type: 'rfh' })}${b('Reopen and close again a finished ticket', { type: 'reopen' })}${b('Move a finished ticket out of the milestone', { type: 'moveOut' })}${b('Add a new ticket to the milestone', { type: 'newTicket' })}
  ${b(state.capHit ? 'GitHub returns every result' : 'GitHub caps results at 1,000', { type: 'cap', value: !state.capHit })}
  <div class="small">Comparable work</div><div class="grp">${[null, ...Model.CANDIDATES].map((p) => `<button class="btn ${(p ? state.comparablePicks[0]?.name === p.name : !state.comparablePicks.length) ? 'on' : ''}" data-a='${esc(JSON.stringify({ type: 'comparable', value: p, label: p ? 'Comparable work: ' + pickSaid(p) : 'No comparable work' }))}'>${p ? esc(p.name) : 'None'}</button>`).join('')}</div>
  <h2>Calls still open</h2>
  ${sel('longestCadence', 'Longest cadence allowed (#516)', [
    [14, '14 days'],
    [21, '21 days'],
    [28, '28 days'],
  ])}
  ${sel('mostSkips', 'Most skips allowed (#516)', [
    [2, '2'],
    [4, '4'],
    [8, '8'],
  ])}
  ${sel('membership', 'Membership re-read (#516)', [
    ['every', 'On every Read again'],
    ['daily', 'At most once a day'],
  ])}
  ${sel('notPlannedSpent', 'Not-planned closes in spent so far (#517)', [
    ['false', 'Don’t count'],
    ['true', 'Count them'],
  ])}
  <p class="small">Not modelled: how to migrate typed counts saved at an unknown cadence (#522); whether chips read through the same store (#516) — here they use the same window either way.</p>`
  }

  function render() {
    document.getElementById('rail').innerHTML = rail()
    const w = state.what
    document.getElementById('what').innerHTML =
      `<b>Just now: ${esc(w.label)}</b><div class="row"><span>Today</span><span>${esc(w.before)}</span></div><div class="row"><span>After epic</span><span>${esc(w.after)}</span></div>`
    document.getElementById('cols').innerHTML = column('before') + column('after')
  }

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-a],[data-step],[data-scen]')
    if (!el) return
    if (el.dataset.scen) return start(SCENARIOS.find((s) => s.id === el.dataset.scen))
    if (el.dataset.step !== undefined) {
      const [label, a] = scen.steps[+el.dataset.step]
      stepAt++
      return dispatch({ ...a, label })
    }
    dispatch(JSON.parse(el.dataset.a))
  })
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-set]')
    if (!el) return
    const raw = el.value,
      value = raw === 'true' ? true : raw === 'false' ? false : isNaN(+raw) ? raw : +raw
    dispatch({ type: 'setting', key: el.dataset.set, value, label: `${el.previousElementSibling.textContent}: ${el.selectedOptions[0].textContent}` })
  })
  render()
}

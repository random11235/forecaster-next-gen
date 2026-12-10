// Prototype for epic #524, throwaway. The model, 3 of 3: the actions.
// ---------- the reducer ----------
const clone = (s) => structuredClone(s)
function readAll(s, which) {
  const capHit = s.capHit
  if (which === 'before') {
    const reach = reachBefore(s.cadence, s.skips.length)
    s.before.milestone = readBefore(s.tracker, s.milestonePicks, reach, s.today, capHit)
    s.before.comparable = s.comparablePicks.length ? readBefore(s.tracker, s.comparablePicks, reach, s.today, capHit) : null
    s.before.readAt = s.today
    // with a costing, spent so far is read from the start date too
    s.before.spentSince = s.tracker.filter((t) => matchesAny(s.milestonePicks, t) && t.closedAt !== null && t.closedAt >= START).length
  } else {
    s.after.milestone = readStore(s.after.milestone, s.tracker, s.milestonePicks, s.today, s.settings, capHit)
    s.after.comparable = s.comparablePicks.length ? readStore(s.after.comparable, s.tracker, s.comparablePicks, s.today, s.settings, capHit) : null
    s.after.readAt = s.today
  }
}
// today: reachBack after a cadence or skip change; a failed read keeps the old one, saying nothing
function reachBack(s) {
  const reach = reachBefore(s.cadence, s.skips.length)
  const shortOf = (read, picks) =>
    read &&
    read.finishedSince >
      anchorOf(
        s.tracker.filter((t) => matchesAny(picks, t)),
        finishedBefore,
        s.today,
      ) -
        reach
  const short = shortOf(s.before.milestone, s.milestonePicks) || shortOf(s.before.comparable, s.comparablePicks)
  if (!short) return 'Its reads already reach far enough: nothing read.'
  if (!s.online)
    return `Its reads reach too little for ${s.cadence}-day periods. It tried to read further back, failed (offline), and kept the old read. Nothing on screen says so.`
  readAll(s, 'before')
  return `Its reads reached too little, so it read both queries again, further back (${reach} days).`
}

function initial(opt = {}) {
  const s = {
    today: TODAY,
    cadence: opt.cadence ?? 7,
    skips: [],
    online: true,
    capHit: false,
    paceSource: opt.paceSource ?? 'tracker',
    tracker: seedTracker(),
    milestonePicks: MILESTONE_PICKS,
    comparablePicks: opt.comparable ? [opt.comparable] : [],
    settings: { longestCadence: 14, mostSkips: 4, membership: 'every', notPlannedSpent: false },
    before: { failed: null, typed: { counts: [2, 4, 6, 8, 4, 5, 3, 3, 0, 5], at: 7 } },
    after: { failed: null, typed: { counts: [2, 4, 6, 8, 4, 5, 3, 3, 0, 5], at: 7 }, typedNotice: null },
    what: { label: 'Start', before: 'Read both queries.', after: 'Read each query once, into its store, over the fixed reach.' },
    log: [],
  }
  readAll(s, 'before')
  readAll(s, 'after')
  return s
}

function didSaid(did) {
  if (!did) return ''
  if (did.first) return `${did.added} tickets read into the store`
  const parts = [`${did.added} added`, `${did.updated} updated`, `${did.dropped} dropped`, `${did.trimmed} trimmed`]
  return parts.join(', ') + (did.membership ? '; membership checked' : '; membership not checked (once a day)')
}

function act(prev, a) {
  const s = clone(prev)
  const w = { label: a.label ?? a.type, before: '—', after: '—' }
  const pickTicket = (pred) => s.tracker.find(pred)
  const touch = (t) => {
    t.updatedAt = s.today
  }
  switch (a.type) {
    case 'cadence': {
      if (s.cadence === a.value) {
        w.before = w.after = 'Already that cadence.'
        break
      }
      s.cadence = a.value
      s.skips = []
      w.before = reachBack(s)
      w.after = `Nothing read: the store already holds ${reachAfter(s.settings)} days, enough for any cadence up to ${s.settings.longestCadence} days with ${s.settings.mostSkips} skips.`
      if (s.before.typed.counts.length && s.paceSource === 'typed') w.before += ` Typed counts kept, now read as ${s.cadence}-day periods.`
      const t = s.after.typed
      if (t.counts.length && t.at !== s.cadence) {
        s.after.typedNotice = { counts: t.counts, at: t.at, to: s.cadence }
        s.after.typed = { counts: [], at: s.cadence }
        w.after += ' Typed counts cleared, with a notice.'
      }
      break
    }
    case 'skip': {
      const k = Math.floor((s.today - START) / s.cadence) - 1,
        start = START + k * s.cadence
      s.skips = s.skips.includes(start) ? s.skips.filter((x) => x !== start) : [...s.skips, start]
      w.before = reachBack(s)
      w.after = 'Nothing read: the fixed reach already covers the skip.'
      break
    }
    case 'online':
      s.online = a.value
      w.before = w.after = a.value ? 'Back online. Nothing is read until something asks.' : 'Offline: any read now fails.'
      break
    case 'readAgain': {
      if (!s.online) {
        s.before.failed = s.after.failed = { at: s.today }
        w.before = 'Read again failed: GitHub couldn’t be reached.'
        w.after = 'Read again failed: said on the Inputs screen, with a way to try again. The stores are kept as they were.'
        break
      }
      s.before.failed = s.after.failed = null
      readAll(s, 'before')
      readAll(s, 'after')
      w.before = `Read both queries again in full (${reachBefore(s.cadence, s.skips.length)} days back).`
      w.after =
        `Milestone store: ${didSaid(s.after.milestone.did)}.` + (s.after.comparable ? ` Comparable work store: ${didSaid(s.after.comparable.did)}.` : '')
      break
    }
    case 'week':
      s.today += 7
      w.before = w.after = `Now ${dayMonth(s.today)}. Nothing read yet: press Read again.`
      break
    case 'close': {
      const t = pickTicket((t) => t.milestone === 'MLP' && t.closedAt === null && !t.labels.length)
      if (!t) {
        w.before = w.after = 'No open milestone ticket left to close.'
        break
      }
      t.closedAt = s.today
      t.reason = a.reason
      touch(t)
      w.before = w.after = `Ticket ${t.id} closed today as ${a.reason}. Nothing read yet.`
      break
    }
    case 'rfh': {
      const t = pickTicket((t) => t.labels.includes('ready-for-human') && t.closedAt === null && !t.milestone)
      if (!t) {
        w.before = w.after = 'No ready-for-human ticket outside the milestone left.'
        break
      }
      t.closedAt = s.today
      t.reason = 'completed'
      t.labels = t.labels.filter((l) => l !== 'ready-for-human')
      touch(t)
      w.before = w.after = `Ticket ${t.id}, matched only by ready-for-human, was finished; the label came off as it closed. Nothing read yet.`
      break
    }
    case 'reopen': {
      const t = [...s.tracker].reverse().find((t) => t.milestone === 'MLP' && t.reason === 'completed' && t.closedAt < s.today - 14)
      const was = t.closedAt
      t.closedAt = s.today
      touch(t)
      w.before = w.after = `Ticket ${t.id}, finished ${dayMonth(was)}, was reopened and closed again today. Nothing read yet.`
      break
    }
    case 'moveOut': {
      const t = [...s.tracker].reverse().find((t) => t.milestone === 'MLP' && t.reason === 'completed' && !t.labels.length)
      t.milestone = null
      touch(t)
      w.before = w.after = `Ticket ${t.id} (finished ${dayMonth(t.closedAt)}) was moved out of milestone MLP. Nothing read yet.`
      break
    }
    case 'newTicket': {
      s.tracker.push({ id: 900 + s.tracker.length, milestone: 'MLP', labels: [], epic: null, closedAt: null, reason: null, updatedAt: s.today })
      w.before = w.after = 'A new open ticket was added to milestone MLP. Nothing read yet.'
      break
    }
    case 'comparable': {
      s.comparablePicks = a.value ? [a.value] : []
      s.before.comparable = s.after.comparable = null
      if (a.value && !s.online) {
        w.before = w.after = 'Offline: comparable work couldn’t be read.'
        s.comparablePicks = []
        break
      }
      if (a.value) {
        s.before.comparable = readBefore(s.tracker, s.comparablePicks, reachBefore(s.cadence, s.skips.length), s.today, s.capHit)
        s.after.comparable = readStore(null, s.tracker, s.comparablePicks, s.today, s.settings, s.capHit)
        w.before = `Read comparable work (${pickSaid(a.value)}) back ${reachBefore(s.cadence, s.skips.length)} days from ${pickSaid(a.value)}'s end or today.`
        w.after = `Read comparable work (${pickSaid(a.value)}) into its own store: ${didSaid(s.after.comparable.did)}.`
      } else w.before = w.after = 'Comparable work removed.'
      break
    }
    case 'source':
      s.paceSource = a.value
      w.before = w.after = `Pace now follows ${a.value === 'typed' ? 'the typed counts' : 'GitHub'}.`
      break
    case 'cap':
      s.capHit = a.value
      w.before = w.after = a.value
        ? 'GitHub will now stop at 1,000 results for these queries. Press Read again.'
        : 'GitHub returns every result again. Press Read again.'
      break
    case 'retype':
      s.after.typed = { counts: [...s.before.typed.counts], at: s.cadence }
      s.after.typedNotice = null
      w.after = `Counts typed again, as ${s.cadence}-day periods.`
      break
    case 'setting': {
      s.settings[a.key] = a.value
      if (a.key === 'longestCadence' || a.key === 'mostSkips') {
        s.after.milestone = readStore(null, s.tracker, s.milestonePicks, s.today, s.settings, s.capHit)
        if (s.comparablePicks.length) s.after.comparable = readStore(null, s.tracker, s.comparablePicks, s.today, s.settings, s.capHit)
        w.after = `The fixed reach is now ${reachAfter(s.settings)} days; the stores were read once at the new reach.`
      } else w.after = 'Setting changed.'
      break
    }
  }
  s.log = [w, ...s.log].slice(0, 6)
  s.what = w
  return s
}

window.Model = { initial, act, view, reachAfter, reachBefore, dayMonth, counted, periodName, pickSaid, round1, CANDIDATES, START }

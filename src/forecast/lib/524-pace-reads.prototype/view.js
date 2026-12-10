// Prototype for epic #524, throwaway. The model, 2 of 3: the pace window, and what each version shows.
// The pace window (#520): one function every screen reads from.
function windowOf({ finished, cadence, today, skips, from, ownOnly, endAtLast }) {
  const kOf = (day) => Math.floor((day - START) / cadence)
  const startOf = (k) => START + k * cadence
  const cur = kOf(today)
  let lo = Math.ceil((from - START) / cadence)
  if (ownOnly) lo = Math.max(0, lo)
  let hi = cur - 1
  const lastFinished = finished.length ? Math.max(...finished) : undefined
  const ended = endAtLast && lastFinished !== undefined
  if (ended) hi = Math.min(hi, kOf(lastFinished))
  const count = (k) => finished.filter((x) => kOf(x) === k).length
  const isSkipped = (k) => skips.includes(startOf(k))
  const period = (k) => ({ start: startOf(k), count: count(k) })
  const untrimmed = []
  for (let k = lo; k <= cur - 1; k++) untrimmed.push(period(k))
  let first = null
  for (let k = lo; k <= hi; k++)
    if (count(k) > 0 && !isSkipped(k)) {
      first = k
      break
    }
  const finishedInRead = untrimmed.some((p) => p.count > 0)
  if (first === null) return { periods: [], passed: [], untrimmed, bound: 'nothingFinished', finishedInRead, readsFrom: startOf(lo) }
  const kept = [],
    passed = []
  for (let k = hi; k >= first && kept.length < WINDOW; k--) (isSkipped(k) ? passed : kept).unshift(period(k))
  const bound = kept.length === WINDOW ? 'full' : first > lo ? 'firstFinished' : 'reach'
  return { periods: kept, passed, untrimmed, bound, finishedInRead, readsFrom: startOf(lo), lastFinished: ended ? lastFinished : undefined }
}

const finishedDays = (tickets, finished) => tickets.filter(finished).map((t) => t.closedAt)

// What one version of the app shows, as plain data.
function view(state, which) {
  const after = which === 'after'
  const v = state[which]
  const finished = after ? finishedAfter : finishedBefore
  const c = state.cadence,
    period = periodName(c)
  const m = v.milestone,
    cw = v.comparable
  const fromM = after ? m.heldFrom : m.finishedSince
  const fromC = cw && (after ? cw.heldFrom : cw.finishedSince)
  // today: periods are laid from the later of the two reads, so one read can cut the other's (#516)
  const layFrom = after ? null : Math.max(fromM, fromC ?? -Infinity)
  const base = { cadence: c, today: state.today, skips: state.skips }
  const mWin = windowOf({
    ...base,
    finished: finishedDays(
      m.tickets.filter((t) => t.milestone === 'MLP' || matchesAny(state.milestonePicks, t)),
      finished,
    ),
    from: after ? fromM : layFrom,
    ownOnly: true,
    endAtLast: false,
  })
  const cEnded = cw && !cw.tickets.some((t) => t.closedAt === null)
  const cWin = cw && windowOf({ ...base, finished: finishedDays(cw.tickets, finished), from: after ? fromC : layFrom, ownOnly: false, endAtLast: cEnded })
  const usesComparable = !!(cw && cWin.finishedInRead)
  const win = usesComparable ? cWin : mWin
  const fellBack = !!cw && !usesComparable

  // the pace line and its notes, as the Inputs screen says them
  const counts = win.periods.map((p) => p.count)
  const notes = { problem: null, warning: null, lines: [] }
  const incomplete = (usesComparable ? cw : m).incomplete
  if (state.paceSource === 'tracker') {
    if (incomplete)
      notes.problem = `GitHub gave only the first 1,000 tickets its query matches${after ? ` (read of ${dayMonth((usesComparable ? cw : m).lastRead)})` : ''}, so its pace isn’t known. Narrow the query, or type counts.`
    else if (win.bound === 'nothingFinished')
      notes.problem = `GitHub has no finished tickets in the ${period}s it read, so there is no pace. Type counts, or switch pace to the range.`
    else {
      const n = counts.length
      let periods = win.bound === 'full' ? `last ${counted(WINDOW, period)}` : counted(n, period)
      if (win.bound === 'reach') periods += ` · the read reaches back to ${period === 'week' ? 'w/c' : 'the sprint of'} ${dayMonth(win.periods[0].start)}`
      notes.lines.push(`${periods} · read ${dayMonth(v.readAt ?? m.lastRead ?? m.readAt)}`)
      if (win.bound === 'firstFinished') notes.lines.push(`From the first finished ticket, ${dayMonth(win.periods[0].start)}.`)
      if (win.lastFinished !== undefined) notes.lines.push(`To the last finished ticket, ${dayMonth(win.lastFinished)}: comparable work has no open tickets.`)
      if (win.passed.length) notes.lines.push(`${win.passed.length} skipped (${win.passed.map((p) => dayMonth(p.start)).join(', ')})`)
      const readAgain =
        !after && win.bound === 'reach'
          ? 'Read again to reach further back, type counts, or switch pace to the range.'
          : 'Type counts, or switch pace to the range.'
      if (n < FOR_FORECAST) notes.problem = `GitHub’s pace: ${periods}. The forecast needs at least ${FOR_FORECAST}. ${readAgain}`
      else if (n < RELIABLE) notes.warning = `${n} of ${RELIABLE} needed for reliable results`
    }
  }

  // the Comparable work step: today it counts every whole period read, untrimmed (#520)
  const stepCounts = after ? counts : win.untrimmed.map((p) => p.count)
  const step = cw
    ? {
        median: median(stepCounts),
        low: stepCounts.length ? Math.min(...stepCounts) : 0,
        high: stepCounts.length ? Math.max(...stepCounts) : 0,
        periods: stepCounts.length,
        from: usesComparable ? 'comparable work' : 'the milestone’s own tickets',
        flag: fellBack
          ? `This query matches nothing finished in the ${counted(after ? cWin.untrimmed.length : win.untrimmed.length, 'whole ' + period)} ${after ? 'read' : 'pace counts'}, so pace comes from the milestone’s own tickets.`
          : null,
      }
    : null

  // candidate chips: today read back from today and counted untrimmed; after, the same window as everything else
  const chips = CANDIDATES.map((p) => {
    const picks = [p]
    if (after) {
      const s = readStore(null, state.tracker, picks, state.today, state.settings, false)
      const ended = !s.tickets.some((t) => t.closedAt === null)
      const w = windowOf({ ...base, finished: finishedDays(s.tickets, finishedAfter), from: s.heldFrom, ownOnly: false, endAtLast: ended })
      const xs = w.periods.map((q) => q.count)
      return { pick: p, median: median(xs), periods: xs.length, finished: xs.reduce((a, b) => a + b, 0) }
    }
    const matching = state.tracker.filter((t) => matchesAny(picks, t))
    const from = state.today - reachBefore(c, state.skips.length)
    const w = windowOf({
      ...base,
      finished: matching.filter((t) => t.closedAt !== null && t.closedAt >= from).map((t) => t.closedAt),
      from,
      ownOnly: false,
      endAtLast: false,
    })
    const xs = w.untrimmed.map((q) => q.count)
    return { pick: p, median: median(xs), periods: xs.length, finished: xs.reduce((a, b) => a + b, 0) }
  })

  // the query summary: today one line; after, each pick's own open and finished counts (#518)
  const open = m.tickets.filter((t) => t.closedAt === null)
  const picks = state.milestonePicks.map((p) => ({
    pick: p,
    open: m.tickets.filter((t) => matches(p, t) && t.closedAt === null).length,
    finished: m.tickets.filter((t) => matches(p, t) && finished(t)).length,
  }))
  const cPicks = cw
    ? state.comparablePicks.map((p) => ({
        pick: p,
        open: cw.tickets.filter((t) => matches(p, t) && t.closedAt === null).length,
        finished: cw.tickets.filter((t) => matches(p, t) && finished(t)).length,
      }))
    : []
  const spent = !after
    ? v.spentSince
    : m.tickets.filter((t) => t.closedAt !== null && t.closedAt >= START && (after ? t.reason === 'completed' || state.settings.notPlannedSpent : true)).length

  return {
    which,
    period,
    win,
    cRead: cw ? cWin.untrimmed.length : 0,
    usesComparable,
    fellBack,
    counts,
    median: median(counts),
    notes,
    step,
    chips,
    open: open.length,
    picks,
    cPicks,
    spent,
    cEnded,
  }
}

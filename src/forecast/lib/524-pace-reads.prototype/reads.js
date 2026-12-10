// Prototype for epic #524, throwaway. The model, 1 of 3: the made-up tracker, and how each version reads it.
const DAY = 86400000
const d = (s) => Math.round(Date.parse(s + 'T00:00:00Z') / DAY)
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dayMonth = (n) => {
  const x = new Date(n * DAY)
  return `${x.getUTCDate()} ${MON[x.getUTCMonth()]}`
}
const TODAY = d('2026-12-10'),
  START = d('2026-10-05')
const WINDOW = 8,
  FOR_FORECAST = 4,
  RELIABLE = 8
const periodName = (c) => (c === 7 ? 'week' : 'sprint')
const counted = (n, p) => `${n} ${p}${n === 1 ? '' : 's'}`
const median = (xs) => {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b),
    m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const round1 = (x) => Math.round(x * 10) / 10

const MILESTONE_PICKS = [
  { kind: 'milestone', name: 'MLP' },
  { kind: 'label', name: 'ready-for-human' },
]
const CANDIDATES = [
  { kind: 'epic', name: '#152' },
  { kind: 'epic', name: '#201' },
  { kind: 'label', name: 'spike' },
]
const pickSaid = (p) => (p.kind === 'epic' ? `Epic ${p.name} ${p.name === '#152' ? 'Checkout' : 'Search'}` : p.name)
const matches = (p, t) => (p.kind === 'milestone' ? t.milestone === p.name : p.kind === 'label' ? t.labels.includes(p.name) : t.epic === p.name)
const matchesAny = (picks, t) => picks.some((p) => matches(p, t))

function seedTracker() {
  const t = []
  let id = 600
  const add = (o) => t.push({ id: id++, milestone: null, labels: [], epic: null, closedAt: null, reason: null, updatedAt: d('2026-06-01'), ...o })
  const weekly = (from, counts, extra) =>
    counts.forEach((n, w) => {
      for (let i = 0; i < n; i++) {
        const day = from + w * 7 + [0, 2, 3, 1, 4][i % 5]
        add({ ...extra, closedAt: day, reason: 'completed', updatedAt: day })
      }
    })
  weekly(d('2026-09-07'), [1, 1, 1], { milestone: 'MLP' }) // finished before the start date
  weekly(START, [2, 3, 1, 4, 2, 3, 2, 3, 1, 1], { milestone: 'MLP' })
  ;[
    ['2026-10-21', 'duplicate'],
    ['2026-11-04', 'not planned'],
    ['2026-11-18', 'not planned'],
    ['2026-12-02', 'duplicate'],
  ].forEach(([day, reason]) => add({ milestone: 'MLP', closedAt: d(day), reason, updatedAt: d(day) }))
  for (let i = 0; i < 12; i++) add({ milestone: 'MLP', labels: i < 2 ? ['ready-for-human'] : [] })
  for (let i = 0; i < 4; i++) add({ labels: ['ready-for-human'] })
  weekly(d('2026-08-03'), [1, 3, 2, 4, 3, 2, 3, 4, 2, 3, 3, 1], { epic: '#152' })
  ;[
    ['2026-09-09', 'not planned'],
    ['2026-09-23', 'not planned'],
    ['2026-10-07', 'duplicate'],
  ].forEach(([day, reason]) => add({ epic: '#152', closedAt: d(day), reason, updatedAt: d(day) }))
  weekly(d('2026-09-28'), [1, 2, 0, 2, 3, 1, 2, 2, 1, 2, 1], { epic: '#201' })
  for (let i = 0; i < 4; i++) add({ epic: '#201' })
  weekly(d('2026-05-04'), [2, 1], { labels: ['spike'] })
  for (let i = 0; i < 2; i++) add({ labels: ['spike'] })
  return t
}

const finishedBefore = (t) => t.closedAt !== null // today: any close
const finishedAfter = (t) => t.reason === 'completed' // after #517
const reachBefore = (c, skips) => Math.max(14, c * (9 + skips))
const reachAfter = (s) => Math.max(112, s.longestCadence * (9 + s.mostSkips))
const copy = (t) => ({ ...t, labels: [...t.labels] })
// where a query's reach is measured back from: today, or for work with no open tickets, its last close (#424)
function anchorOf(tickets, finished, today) {
  if (tickets.some((t) => t.closedAt === null)) return today
  const last = Math.max(...tickets.filter(finished).map((t) => t.closedAt))
  return Number.isFinite(last) ? last + 1 : today
}

// today's read: everything matching now, reaching back `reach` from its anchor
function readBefore(tracker, picks, reach, today, capHit) {
  const matching = tracker.filter((t) => matchesAny(picks, t))
  const from = anchorOf(matching, finishedBefore, today) - reach
  return { finishedSince: from, readAt: today, incomplete: capHit, tickets: matching.filter((t) => t.closedAt === null || t.closedAt >= from).map(copy) }
}

// after: a store per query, upserted by id, membership re-read, trimmed to the fixed reach
function readStore(store, tracker, picks, today, settings, capHit) {
  const R = reachAfter(settings)
  const now = tracker.filter((t) => matchesAny(picks, t))
  let added = 0,
    updated = 0,
    dropped = 0
  const held = new Map(store ? store.tickets.map((t) => [t.id, t]) : [])
  if (!store) {
    now.forEach((t) => held.set(t.id, copy(t)))
    added = now.length
  } else {
    for (const t of now.filter((t) => t.updatedAt >= store.lastRead)) {
      const was = held.get(t.id)
      if (!was) added++
      else if (was.closedAt !== t.closedAt || was.reason !== t.reason || was.milestone !== t.milestone || was.labels.join() !== t.labels.join()) updated++
      held.set(t.id, copy(t))
    }
  }
  const membershipDue = !store || settings.membership === 'every' || store.membershipAt < today
  if (membershipDue && store) {
    const ids = new Set(now.map((t) => t.id))
    for (const id of [...held.keys()])
      if (!ids.has(id)) {
        held.delete(id)
        dropped++
      }
    for (const t of now)
      if (!held.has(t.id)) {
        held.set(t.id, copy(t))
        added++
      }
  }
  const all = [...held.values()]
  const heldFrom = anchorOf(all, finishedAfter, today) - R
  let trimmed = 0
  for (const t of all)
    if (t.closedAt !== null && t.closedAt < heldFrom) {
      held.delete(t.id)
      trimmed++
    }
  return {
    tickets: [...held.values()],
    heldFrom,
    lastRead: today,
    membershipAt: membershipDue ? today : store.membershipAt,
    incomplete: capHit,
    did: store ? { added, updated, dropped, trimmed, membership: membershipDue } : { first: true, added: held.size },
  }
}

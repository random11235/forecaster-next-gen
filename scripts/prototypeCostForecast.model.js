// PROTOTYPE, throwaway (#435). The pure cost model: no DOM, liftable.
// ===================================================================
// CostModel: the pure, liftable part. No DOM in here.
// ===================================================================
const CostModel = (() => {
  const KINDS = ['input', 'output', 'cacheWrite', 'cacheRead']
  const KIND_NAMES = {
    input: 'Input',
    output: 'Output',
    cacheWrite: 'Cache write',
    cacheRead: 'Cache read',
  }
  const PERCENTILES = [50, 70, 85, 95]
  const TRIALS = 2000
  const MAX_PERIODS = 520
  const DAYS_PER_MONTH = 365.25 / 12

  // Usage per ticket (tokens), as ranges. Belongs to the setup.
  const PRESETS = {
    opusMedium: {
      harness: 'Claude Code',
      model: 'Opus 5.5',
      effort: 'medium',
      usage: {
        input: [40e3, 120e3],
        output: [25e3, 80e3],
        cacheWrite: [80e3, 250e3],
        cacheRead: [0.6e6, 2.0e6],
      },
    },
    sonnetHigh: {
      harness: 'Claude Code',
      model: 'Sonnet 5.5',
      effort: 'high',
      usage: {
        input: [120e3, 350e3],
        output: [100e3, 280e3],
        cacheWrite: [250e3, 600e3],
        cacheRead: [2.5e6, 6.0e6],
      },
    },
    haikuLow: {
      harness: 'Claude Code',
      model: 'Haiku 5.5',
      effort: 'low',
      usage: {
        input: [60e3, 200e3],
        output: [30e3, 100e3],
        cacheWrite: [120e3, 350e3],
        cacheRead: [1.0e6, 3.0e6],
      },
    },
  }

  // $ per million tokens. Sample figures, as fetched on asOf.
  const FETCHED_PRICES = {
    'Opus 5.5': { input: 5, output: 25, cacheWrite: 6.25, cacheRead: 0.5 },
    'Sonnet 5.5': { input: 3, output: 15, cacheWrite: 3.75, cacheRead: 0.3 },
    'Haiku 5.5': { input: 1, output: 5, cacheWrite: 1.25, cacheRead: 0.1 },
  }

  function initialState() {
    const state = {
      today: '2026-12-03',
      milestone: {
        startDate: '2026-12-07',
        periodDays: 7,
        ticketsRemaining: 120,
        growthLow: 1.0,
        growthHigh: 1.5,
        paceLow: 8,
        paceHigh: 16,
      },
      prices: {},
      setups: [],
      nextId: 1,
      rules: {
        usageDraw: 'perTicket', // or "perTrial"
        months: 'fractional', // or "started"
        staleAfterDays: 14,
      },
      notice: null,
    }
    for (const model of Object.keys(FETCHED_PRICES)) {
      state.prices[model] = {
        fetched: { ...FETCHED_PRICES[model] },
        fetchedOn: '2026-12-01',
        typed: {}, // kind -> { perMillion, on }
      }
    }
    return reduce(state, { type: 'addSetup', preset: 'opusMedium', plan: 'metered' })
  }

  const refuse = (state, text) => ({ ...state, notice: { refused: true, text } })
  const ok = (state, text) => ({ ...state, notice: { refused: false, text } })

  function setupName(s) {
    return `${s.harness} · ${s.model} · ${s.effort}`
  }
  function sameSetup(a, b) {
    return a.harness === b.harness && a.model === b.model && a.effort === b.effort
  }
  function addDays(iso, days) {
    const d = new Date(iso + 'T00:00:00Z')
    d.setUTCDate(d.getUTCDate() + days)
    return d.toISOString().slice(0, 10)
  }
  function daysBetween(a, b) {
    return Math.round((Date.parse(b) - Date.parse(a)) / 86400000)
  }

  function reduce(state, action) {
    const m = state.milestone
    const findSetup = (id) => state.setups.find((s) => s.id === id)
    const withSetup = (id, f) => ({
      ...state,
      setups: state.setups.map((s) => (s.id === id ? f(s) : s)),
    })

    switch (action.type) {
      case 'changeTickets': {
        const n = m.ticketsRemaining + action.by
        if (n < 1) return refuse(state, 'A milestone needs at least one ticket remaining.')
        return ok({ ...state, milestone: { ...m, ticketsRemaining: n } }, `Tickets remaining: ${n}.`)
      }
      case 'changeAmbiguity': {
        const high = +(m.growthHigh + (action.widen ? 0.25 : -0.25)).toFixed(2)
        if (high < m.growthLow) return refuse(state, "Ambiguity can't narrow below no growth at all.")
        return ok({ ...state, milestone: { ...m, growthHigh: high } }, `Ambiguity: the milestone could grow by ${pct(m.growthLow)} to ${pct(high)}.`)
      }
      case 'changePace': {
        const by = action.faster ? 2 : -2
        const low = m.paceLow + by
        const high = m.paceHigh + by
        if (low < 1) return refuse(state, "Pace can't fall below one ticket a week here.")
        return ok({ ...state, milestone: { ...m, paceLow: low, paceHigh: high } }, `Pace: ${low} to ${high} tickets a week.`)
      }
      case 'addSetup': {
        const p = PRESETS[action.preset]
        const twin = state.setups.find((s) => sameSetup(s, p) && s.plan.kind === action.plan)
        if (twin) return refuse(state, `The team already has ${setupName(p)} on a ${action.plan} plan.`)
        const plan = action.plan === 'metered' ? { kind: 'metered' } : { kind: 'subscription', seats: 2, feePerSeatMonth: 200 }
        const setup = {
          id: 's' + state.nextId,
          harness: p.harness,
          model: p.model,
          effort: p.effort,
          usage: structuredClone(p.usage),
          plan,
        }
        return ok({ ...state, setups: [...state.setups, setup], nextId: state.nextId + 1 }, `Added ${setupName(setup)} (${plan.kind}).`)
      }
      case 'removeSetup': {
        const s = findSetup(action.id)
        if (!s) return state
        return ok({ ...state, setups: state.setups.filter((x) => x.id !== action.id) }, `Removed ${setupName(s)} (${s.plan.kind}).`)
      }
      case 'switchPlan': {
        const s = findSetup(action.id)
        const kind = s.plan.kind === 'metered' ? 'subscription' : 'metered'
        if (state.setups.some((x) => x !== s && sameSetup(x, s) && x.plan.kind === kind))
          return refuse(state, `The team already has ${setupName(s)} on a ${kind} plan.`)
        const plan = kind === 'metered' ? { kind } : { kind, seats: 2, feePerSeatMonth: 200 }
        return ok(
          withSetup(action.id, (x) => ({ ...x, plan })),
          `${setupName(s)} is now billed by ${kind}.`,
        )
      }
      case 'changeSeats': {
        const s = findSetup(action.id)
        if (s.plan.kind !== 'subscription') return refuse(state, 'Only a subscription has seats.')
        const seats = s.plan.seats + action.by
        if (seats < 1) return refuse(state, 'A subscription needs at least one seat. Switch it to metered, or remove the setup.')
        return ok(
          withSetup(action.id, (x) => ({ ...x, plan: { ...x.plan, seats } })),
          `${setupName(s)}: ${seats} seat${seats === 1 ? '' : 's'}.`,
        )
      }
      case 'typeUsage': {
        const s = findSetup(action.id)
        const { kind, low, high } = action
        if (!(low >= 0) || !(high >= 0)) return refuse(state, 'Usage must be a number of tokens, 0 or more.')
        if (low > high) return refuse(state, `${KIND_NAMES[kind]} usage: the low end (${tokens(low)}) is above the high end (${tokens(high)}).`)
        return ok(
          withSetup(action.id, (x) => ({ ...x, usage: { ...x.usage, [kind]: [low, high] } })),
          `${setupName(s)}: ${KIND_NAMES[kind].toLowerCase()} usage typed as ${tokens(low)} to ${tokens(high)} a ticket.`,
        )
      }
      case 'timePasses': {
        const today = addDays(state.today, action.days)
        return ok({ ...state, today }, `Today is now ${today}.`)
      }
      case 'refreshPrices': {
        const prices = {}
        for (const [model, p] of Object.entries(state.prices)) prices[model] = { ...p, fetchedOn: state.today }
        return ok({ ...state, prices }, `Prices fetched again on ${state.today}. Typed prices stay in place.`)
      }
      case 'typePrice': {
        const p = state.prices[action.model]
        return ok(
          {
            ...state,
            prices: {
              ...state.prices,
              [action.model]: {
                ...p,
                typed: { ...p.typed, [action.kind]: { perMillion: action.perMillion, on: state.today } },
              },
            },
          },
          `${action.model} ${KIND_NAMES[action.kind].toLowerCase()} price typed as $${action.perMillion} per million tokens.`,
        )
      }
      case 'clearTypedPrices': {
        const prices = {}
        for (const [model, p] of Object.entries(state.prices)) prices[model] = { ...p, typed: {} }
        return ok({ ...state, prices }, 'Typed prices cleared: back to the fetched prices.')
      }
      case 'setRule': {
        return ok({ ...state, rules: { ...state.rules, [action.name]: action.value } }, ruleText(action.name, action.value))
      }
      default:
        throw new Error('Unknown action ' + action.type)
    }
  }

  function ruleText(name, value) {
    if (name === 'usageDraw')
      return value === 'perTicket'
        ? 'Usage is now drawn afresh for every ticket.'
        : 'Usage is now drawn once per trial: every ticket in a trial takes the same draw.'
    if (name === 'months')
      return value === 'fractional' ? 'Subscriptions now cost part-months as fractions.' : 'Subscriptions now bill every month started in full.'
    return `${name} = ${value}`
  }

  // The price in use for one model and token kind, and where it came from.
  function priceInUse(state, model, kind) {
    const p = state.prices[model]
    const typed = p.typed[kind]
    if (typed) return { perMillion: typed.perMillion, source: 'typed', on: typed.on, stale: false }
    const age = daysBetween(p.fetchedOn, state.today)
    return {
      perMillion: p.fetched[kind],
      source: 'fetched',
      on: p.fetchedOn,
      ageDays: age,
      stale: age > state.rules.staleAfterDays,
    }
  }

  function mulberry32(seed) {
    let a = seed >>> 0
    return () => {
      a = (a + 0x6d2b79f5) >>> 0
      let t = a
      t = Math.imul(t ^ (t >>> 15), t | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }
  function seedOf(text) {
    let h = 2166136261
    for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
    return h >>> 0
  }
  function quantile(sorted, p) {
    if (sorted.length === 0) return null
    const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
    return sorted[i]
  }
  const median = (xs) =>
    quantile(
      [...xs].sort((a, b) => a - b),
      50,
    )

  // One run of the forecast: the date trials, then each setup's cost per trial.
  function forecast(state) {
    const m = state.milestone
    const rng = mulberry32(42)
    const trialTickets = new Array(TRIALS)
    const trialPeriods = new Array(TRIALS)
    for (let t = 0; t < TRIALS; t++) {
      const u = rng()
      const growth = m.growthLow + u * (m.growthHigh - m.growthLow)
      const total = Math.ceil(+(m.ticketsRemaining * growth).toFixed(9))
      let left = total
      let periods = 0
      while (left > 0 && periods < MAX_PERIODS) {
        left -= m.paceLow + Math.floor(rng() * (m.paceHigh - m.paceLow + 1))
        periods++
      }
      trialTickets[t] = total
      trialPeriods[t] = periods
    }
    const sortedPeriods = [...trialPeriods].sort((a, b) => a - b)
    const dates = {}
    const periodAt = {}
    for (const p of PERCENTILES) {
      periodAt[p] = quantile(sortedPeriods, p)
      dates[p] = addDays(m.startDate, periodAt[p] * m.periodDays)
    }
    const ticketsAt = {}
    for (const p of PERCENTILES)
      ticketsAt[p] = quantile(
        [...trialTickets].sort((a, b) => a - b),
        p,
      )

    const setups = state.setups.map((s) => costSetup(state, s, trialTickets, trialPeriods, periodAt))
    const finishCounts = []
    for (const p of trialPeriods) finishCounts[p] = (finishCounts[p] || 0) + 1
    return { dates, periodAt, ticketsAt, medianTickets: median(trialTickets), setups, finishCounts: Array.from(finishCounts, (n) => n || 0) }
  }

  function costSetup(state, s, trialTickets, trialPeriods, periodAt) {
    const m = state.milestone
    const rng = mulberry32(seedOf(s.id + setupName(s)))
    const prices = {}
    for (const k of KINDS) prices[k] = priceInUse(state, s.model, k)

    // Tokens (by kind) every trial's tickets take with this setup.
    const meteredCost = new Array(TRIALS)
    const kindCost = { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 }
    const trialTokens = new Array(TRIALS)
    for (let t = 0; t < TRIALS; t++) {
      const n = trialTickets[t]
      const tok = { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 }
      if (state.rules.usageDraw === 'perTrial') {
        const u = rng()
        for (const k of KINDS) {
          const [lo, hi] = s.usage[k]
          tok[k] = n * (lo + u * (hi - lo))
        }
      } else {
        // One draw per ticket, shared by its token kinds: a long ticket is long in every kind.
        for (let i = 0; i < n; i++) {
          const u = rng()
          for (const k of KINDS) {
            const [lo, hi] = s.usage[k]
            tok[k] += lo + u * (hi - lo)
          }
        }
      }
      let cost = 0
      for (const k of KINDS) {
        const c = (tok[k] / 1e6) * prices[k].perMillion
        cost += c
        kindCost[k] += c
      }
      meteredCost[t] = cost
      trialTokens[t] = tok
    }

    let cost = meteredCost
    let months = null
    if (s.plan.kind === 'subscription') {
      months = trialPeriods.map((p) => {
        const exact = (p * m.periodDays) / DAYS_PER_MONTH
        return state.rules.months === 'started' ? Math.ceil(exact) : exact
      })
      cost = months.map((mo) => s.plan.seats * s.plan.feePerSeatMonth * mo)
    }

    const sortedCost = [...cost].sort((a, b) => a - b)
    const own = {}
    const onDate = {}
    for (const p of PERCENTILES) {
      own[p] = quantile(sortedCost, p)
      const sameFinish = []
      for (let t = 0; t < TRIALS; t++) if (trialPeriods[t] === periodAt[p]) sameFinish.push(cost[t])
      onDate[p] = { cost: median(sameFinish), trials: sameFinish.length }
    }

    // One ticket's cost, metered, from a fresh set of draws: the same range for every ticket.
    const one = []
    const rng1 = mulberry32(7)
    for (let i = 0; i < 2000; i++) {
      const u = rng1()
      let c = 0
      for (const k of KINDS) {
        const [lo, hi] = s.usage[k]
        c += ((lo + u * (hi - lo)) / 1e6) * prices[k].perMillion
      }
      one.push(c)
    }
    one.sort((a, b) => a - b)

    const totalKind = KINDS.reduce((a, k) => a + kindCost[k], 0)
    const midTokens = {}
    for (const k of KINDS) midTokens[k] = median(trialTokens.map((x) => x[k]))
    return {
      setup: s,
      name: setupName(s),
      prices,
      stalePrices: KINDS.filter((k) => prices[k].stale),
      typedPrices: KINDS.filter((k) => prices[k].source === 'typed'),
      own,
      onDate,
      spread: own[95] / own[50],
      kindShare: Object.fromEntries(KINDS.map((k) => [k, totalKind ? kindCost[k] / totalKind : 0])),
      midTokens,
      perTicket: { low: quantile(one, 10), mid: quantile(one, 50), high: quantile(one, 90) },
      meteredEquivalent:
        s.plan.kind === 'subscription'
          ? quantile(
              [...meteredCost].sort((a, b) => a - b),
              85,
            )
          : null,
      medianMonths: months ? median(months) : null,
    }
  }

  // Formatting, shared by the model's messages and the page.
  function pct(ratio) {
    return Math.round((ratio - 1) * 100) + '%'
  }
  function tokens(n) {
    if (n >= 1e6) return +(n / 1e6).toFixed(2) + 'M'
    if (n >= 1e3) return Math.round(n / 1e3) + 'k'
    return String(Math.round(n))
  }

  return {
    KINDS,
    KIND_NAMES,
    PERCENTILES,
    PRESETS,
    initialState,
    reduce,
    forecast,
    setupName,
    priceInUse,
    pct,
    tokens,
  }
})()

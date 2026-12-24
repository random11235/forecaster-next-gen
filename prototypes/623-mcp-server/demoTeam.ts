// PROTOTYPE (#623), throwaway: demo mode's canned team, opened in memory, and the two answers the MCP server's tools
// give of it. Everything goes through `forecast/`'s handle, as the screens do, so the Forecaster's own rules (thin
// data, growth, skipped periods, capacity) word the warnings and refusals: nothing here runs the engine itself.
//
// Nothing is saved: each call opens a new in-memory storage, seeds it, and drops it. A what-if is the screens' own
// forms submitted to such a scratch copy, so the forecast ledger it logs to is thrown away with it.

import { demoConnector } from '../../dist/connectors/canned.js'
import { openForecasting, type Edit, type Forecasting, type MilestoneForecastView } from '../../dist/forecast/index.js'
import { openMemorySecrets } from '../../dist/secrets/memorySecrets.js'
import { openSqliteStorage } from '../../dist/storage/sqliteStorage.js'

/** The fixed day the demo is read on: the fixture's tickets finish from Sep to Nov 2026, so the real clock would find a team gone quiet. */
export const NOW = process.env.FORECASTER_MCP_NOW ?? '2026-11-17T09:00:00Z'

const MILESTONE = { name: 'Synthetic launch', startDate: '2026-09-01', query: 'milestone:"Synthetic launch"' }

/** Why a form was refused, as the screen it is shown on again says it. */
class Refused extends Error {}

/** Demo mode's team on a scratch in-memory storage: connected to the canned tracker, its milestone following it. */
async function demoTeam(): Promise<{ team: Forecasting; submit: (edit: Edit) => Promise<void> }> {
  const storage = openSqliteStorage(':memory:')
  const team = openForecasting({
    storage,
    clock: { now: () => NOW, timeZone: 'UTC' },
    // demo mode's connecting, as src/app/main.ts opens it: the canned connector, and a token held in memory only
    connecting: { connections: storage, queries: storage, setup: storage, secrets: openMemorySecrets(), connector: demoConnector },
  })
  const submit = async (edit: Edit): Promise<void> => {
    const outcome = await team.submit(edit)
    if (outcome.kind === 'refused') throw new Refused(refusalOf(outcome.view) ?? 'Refused.')
    if (outcome.kind === 'refusedOnForecast') {
      const view = outcome.view
      throw new Refused(
        (view.kind === 'forecast' && (view.capacity.refusal ?? view.capacity.editing?.refusal)) ||
          (view.kind !== 'empty' && view.paceActionRefusal) ||
          'Refused.',
      )
    }
    if (outcome.kind === 'refusedThere') throw new Refused('Refused by setup.')
  }
  await submit({ form: 'connection', edit: { kind: 'connect', tracker: 'github', repo: 'shop-team/shop', site: '', projectKey: '', email: '', token: 'demo' } })
  await submit({ form: 'stepQuery', step: 'milestone', edit: { kind: 'addPick', choice: { kind: 'milestone', name: MILESTONE.name, query: MILESTONE.query } } })
  await submit({ form: 'setup', edit: { kind: 'useThese' } })
  await submit({ form: 'inputs', edit: { kind: 'setMilestone', name: MILESTONE.name, startDate: MILESTONE.startDate, ticketsRemaining: '0' } })
  await submit({ form: 'inputs', edit: { kind: 'setTicketsSource', ticketsSource: 'tracker' } })
  await submit({ form: 'inputs', edit: { kind: 'setPaceMode', paceMode: 'tracker' } })
  return { team, submit }
}

/** A refused Inputs form's reason: the form's own, or a skip's, said beside the tracker's pace. */
function refusalOf(view: unknown): string | undefined {
  const found = JSON.stringify(view).match(/"(?:error|refusal)":"((?:[^"\\]|\\.)*)"/)
  return found?.[1] && JSON.parse(`"${found[1]}"`)
}

/**
 * A forecast as a tool gives it: figures, confidence levels and warnings, in the glossary's words. No free text from
 * the tracker or the EM: not the milestone's name, a ticket's title, a person, or a capacity entry's note.
 */
function told(view: MilestoneForecastView, inputs: Awaited<ReturnType<Forecasting['inputsScreen']>>) {
  if (view.kind === 'empty') return { forecast: 'none', why: 'No milestone has been entered.' }
  if (view.kind === 'problems')
    return { forecast: 'none', why: 'These inputs cannot be forecast.', problems: view.problems.map(({ input, message }) => ({ input, message })) }
  const { milestone } = inputs.inputs
  const reading = milestone.trackerPace?.reading
  const pattern = view.pacePattern
  const said = view.pace.source === 'tracker' ? Object.values(view.pace.said).filter((line): line is string => typeof line === 'string') : []
  return {
    headline: `Starting ${view.startDate}: ${view.headlinePercent}% confident of finishing by ${view.dates.find(({ percent }) => percent === view.headlinePercent)?.date ?? `later than ${view.horizonDate}`}`,
    today: NOW.slice(0, 10),
    forecastStartsOn: view.startDate,
    finishDates: view.dates.map(({ percent, date }) => ({ confidencePercent: percent, finishBy: date ?? `later than ${view.horizonDate}` })),
    warnings: [
      ...view.warnings.map(({ input, message }) => ({ about: input, warning: message })),
      // the pace pattern's advice is shown under the pace bars, not in the Warnings section; a client has no bars, so it is told here
      ...(pattern?.advice ? [{ about: 'pace', warning: `${pattern.line} ${pattern.meaning ?? ''} ${pattern.advice}`.replace(/\s+/g, ' ') }] : []),
      ...(view.capacity.entries.flatMap(({ warning }) => (warning ? [{ about: 'capacity', warning }] : [])) ?? []),
    ],
    inputs: {
      milestoneStartDate: milestone.startDate,
      ticketsRemaining: { count: view.ticketsRemaining, source: milestone.ticketsSource?.source === 'tracker' ? 'tracker' : 'typed' },
      cadenceDays: view.cadenceDays,
      period: view.period,
      pace: {
        source: view.pace.source === 'tracker' ? 'tracker' : view.pace.source === 'counts' ? 'typed counts' : 'range',
        said: view.paceSaid,
        ...(view.pace.source === 'range'
          ? { ticketsPerPeriod: { low: view.pace.low, high: view.pace.high } }
          : { paceWindow: view.pace.counts, note: `Tickets finished in each ${view.period} of the pace window, oldest first.` }),
        ...(view.pace.source === 'tracker' &&
          reading && { periods: reading.periods.map(({ start, count, skipped }) => ({ periodStarts: start, finished: count, skipped })) }),
        ...(said.length > 0 && { trackerSays: said }),
        ...(pattern && {
          pacePattern: { line: pattern.line, ...(pattern.meaning && { meaning: pattern.meaning }), ...(pattern.applied && { applied: pattern.applied }) },
        }),
      },
      ambiguity: view.ambiguity.level,
      growth: {
        low: view.ambiguity.low,
        high: view.ambiguity.high,
        note: 'Each trial draws how many times its tickets remaining the work ends up from this range.',
      },
      capacity: {
        inUse: view.capacity.on,
        summary: view.capacity.summary,
        entries: view.capacity.entries.map(({ percent, from, to }) => ({ percent, from, to: to ?? 'onward' })),
        ...(view.capacityLine && { effect: view.capacityLine }),
      },
    },
    // the finish graph's bars, as shares of trials finished by each period's end: the chance of finishing by a date the four confidence levels don't name
    chanceFinishedBy: view.finishGraph.bars.map(({ date, finishedBy }) => ({ date, percent: Math.round(finishedBy * 1000) / 10 })),
    howToRead:
      'Dates come from 10,000 trials. "85% confident of finishing by D" means 85% of trials finish by D. Quote a date with its confidence level, and pass on every warning. A period ends on the dates in chanceFinishedBy: finish dates fall on those days.',
  }
}

async function shown(team: Forecasting) {
  return told(await team.milestoneForecastView(), await team.inputsScreen())
}

/** `get_forecast`: the current milestone's forecast, the inputs behind it, and its warnings. */
export async function getForecast() {
  const { team } = await demoTeam()
  return shown(team)
}

/** What a what-if changes, each as the screens' forms take it. */
export interface WhatIf {
  startDate?: string
  ticketsRemaining?: number
  pace?: { ticketsPerPeriod?: { low: number; high: number }; typedCounts?: number[]; skipPeriodsStarting?: string[] }
  ambiguity?: 'low' | 'medium' | 'high'
  growth?: { low: number; high: number }
  capacity?: { percent: number; from: string; to?: string }[]
}

/**
 * `forecast_what_if`: the forecast with `changes` made to a scratch copy of the milestone, beside the current one,
 * from the same seed. A change the Forecaster refuses is told as refused, with its reason, and no dates.
 */
export async function forecastWhatIf(changes: WhatIf) {
  const current = await getForecast()
  const { team, submit } = await demoTeam()
  const applied: string[] = []
  const inputs = (edit: Extract<Edit, { form: 'inputs' }>['edit']) => submit({ form: 'inputs', edit })
  try {
    if (changes.startDate !== undefined || changes.ticketsRemaining !== undefined) {
      await inputs({
        kind: 'setMilestone',
        name: MILESTONE.name,
        startDate: changes.startDate ?? MILESTONE.startDate,
        ticketsRemaining: changes.ticketsRemaining === undefined ? undefined : String(changes.ticketsRemaining),
      })
      if (changes.startDate !== undefined) applied.push(`start date ${changes.startDate}`)
      if (changes.ticketsRemaining !== undefined) applied.push(`tickets remaining typed as ${changes.ticketsRemaining}, not the tracker's`)
    }
    const pace = changes.pace ?? {}
    if (pace.skipPeriodsStarting?.length) {
      await submit({ form: 'skip', edit: { kind: 'skip', periods: pace.skipPeriodsStarting } })
      applied.push(`skipped periods starting ${pace.skipPeriodsStarting.join(', ')}`)
    }
    if (pace.ticketsPerPeriod) {
      await inputs({ kind: 'setPaceRange', low: String(pace.ticketsPerPeriod.low), high: String(pace.ticketsPerPeriod.high) })
      await inputs({ kind: 'setPaceMode', paceMode: 'range' })
      applied.push(`pace typed as a range, ${pace.ticketsPerPeriod.low}–${pace.ticketsPerPeriod.high} tickets per period, not the tracker's`)
    }
    if (pace.typedCounts) {
      await inputs({ kind: 'setPaceCounts', counts: pace.typedCounts.join(', ') })
      await inputs({ kind: 'setPaceMode', paceMode: 'counts' })
      applied.push(`pace from typed counts ${pace.typedCounts.join(', ')}, not the tracker's`)
    }
    if (changes.ambiguity) {
      await inputs({ kind: 'setAmbiguity', level: changes.ambiguity })
      applied.push(`ambiguity ${changes.ambiguity}`)
    }
    if (changes.growth) {
      const now = (await team.inputsScreen()).inputs
      const ranges = Object.fromEntries(Object.entries(now.growth.ranges).map(([level, { low, high }]) => [level, { low: String(low), high: String(high) }]))
      const typed = { low: String(changes.growth.low), high: String(changes.growth.high) }
      await inputs({ kind: 'setAmbiguityRanges', ...ranges, [now.milestone.ambiguity]: typed } as never)
      applied.push(`growth ${typed.low}–${typed.high}× for ${now.milestone.ambiguity} ambiguity`)
    }
    for (const { percent, from, to } of changes.capacity ?? []) {
      await inputs({ kind: 'addCapacity', percent: String(percent), from, to: to ?? '', onward: false, note: '' })
      applied.push(`capacity ${percent}% from ${from}${to ? ` to ${to}` : ''}`)
    }
  } catch (error) {
    if (!(error instanceof Refused)) throw error
    return {
      whatIf: 'refused',
      why: error.message,
      appliedBeforeRefusal: applied,
      note: 'The Forecaster refused this change, so there is no what-if forecast. Do not work out dates yourself.',
      current: { headline: 'headline' in current ? current.headline : undefined, finishDates: 'finishDates' in current ? current.finishDates : undefined },
      saved: 'nothing',
    }
  }
  if (applied.length === 0) return { whatIf: 'refused', why: 'No change was given.', saved: 'nothing' }
  const whatIf = await shown(team)
  const dates = (of: typeof current) => ('finishDates' in of && of.finishDates ? of.finishDates : [])
  return {
    changes: applied,
    comparison: dates(whatIf).map(({ confidencePercent, finishBy }) => {
      const before = dates(current).find((date) => date.confidencePercent === confidencePercent)?.finishBy
      const days = before && /^\d{4}/.test(before) && /^\d{4}/.test(finishBy) ? (Date.parse(finishBy) - Date.parse(before)) / 86_400_000 : null
      return { confidencePercent, current: before, whatIf: finishBy, daysLater: days }
    }),
    whatIf,
    currentWarnings: 'warnings' in current ? current.warnings : [],
    saved: 'nothing: the milestone, its saved inputs and the forecast ledger are unchanged',
  }
}

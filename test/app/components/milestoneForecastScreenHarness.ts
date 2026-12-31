import { INPUT_LABELS } from '../../../src/app/inputsScreen.js'
import { renderMilestoneForecastScreen } from '../../../src/app/milestoneForecastScreen.js'
import type { CostShown, FinishGraph, InputNote, LastFinish, LaterFinishes, MilestoneForecastView } from '../../../src/forecast/index.js'
import type { ForecastingForTest } from '../../forecast/forecastingForTest.js'
import { enter, newTeam } from '../../forecast/forecastViewScenario.js'
import { byRole, render } from '../dom.js'

// What the Milestone forecast screen's component tests share (#236): its views drawn, read as the EM reads them, the
// figures a view gives as the screen says them, and the milestone they enter as Seam B's tests do
// (test/forecast/forecastViewScenario.ts).

export const drawn = (view: MilestoneForecastView) => render(renderMilestoneForecastScreen(view, { agentSetups: false }))
export const finishGraph = (view: MilestoneForecastView) => byRole(drawn(view), 'figure', { name: /^When the simulations finish/ })

type Forecast = Extract<MilestoneForecastView, { kind: 'forecast' }>
type Problems = Extract<MilestoneForecastView, { kind: 'problems' }>

/** `view`, a forecast, failing if it is not. */
export function forecast(view: MilestoneForecastView): Forecast {
  if (view.kind !== 'forecast') throw new Error(`Expected a forecast, but it was ${view.kind}`)
  return view
}
/** `view`, inputs that can't be forecast yet, failing if it is not, or names none. */
export function problems(view: MilestoneForecastView): Problems {
  if (view.kind !== 'problems' || view.problems.length === 0) throw new Error(`Expected problems, but it was ${view.kind}`)
  return view
}
/** A note about an input, as the screen lists it beside its input's label. */
export const labelled = ({ input, message }: InputNote) => `⚠ ${INPUT_LABELS[input]}: ${message}`
/** What to fix, as the screen lists `view`'s problems: each beside its input's label. */
export const whatToFix = (view: Problems) => view.problems.map(labelled).join(' ')

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/**
 * A date the view gives, as the screens say it: `2027-04-06` → `6 Apr 2027`. Written out here, not imported from
 * html.ts's `formatDate`, so the test checks the screen's dates against a reading of its own. The words the screen
 * shows as given, such as `INPUT_LABELS`, are imported instead: they are what it says, not how it works it out.
 */
export function dateSaid(isoDate: string | null): string {
  if (isoDate === null) throw new Error('Expected a date, but it was later than the horizon')
  const [year, month, day] = isoDate.split('-')
  return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}`
}
/** The date `view` gives at its headline's percent, as the screens say it. */
export const headline = (view: Forecast) => dateSaid(view.dates.find(({ percent }) => percent === view.headlinePercent)?.date ?? null)
/** The date `view` gives at 50%, as the screens say it: the lede's half of the simulations. */
export const half = (view: Forecast) => dateSaid(view.dates.find(({ percent }) => percent === 50)?.date ?? null)
/** Whether the screens say `share` of the simulations as under 1%: above none, but fewer than 1 in 200. */
export const saidUnderOnePercent = (share: number) => share > 0 && share < 0.005
/** Whether the screens say `share` of the simulations as a whole percent of 1% or more: 1 in 200 or more. */
export const saidAsAPercent = (share: number) => share >= 0.005
/** A share of the simulations the view gives, from 0 to 1, as the screens say it: a whole percent; under 1% above none. */
export const shareSaid = (share: number) => (saidUnderOnePercent(share) ? 'under 1%' : `${Math.round(share * 100)}%`)
/** The simulations finishing after `graph`'s last bar, the last `kind`, failing unless 1 in 200 or more do. */
export function laterFinishes<K extends LastFinish['kind']>({ later }: Pick<FinishGraph, 'later'>, kind: K) {
  if (later?.last.kind === kind && saidAsAPercent(later.share)) return later as LaterFinishes & { last: Extract<LastFinish, { kind: K }> }
  throw new Error(`Expected 1 in 200 simulations or more to finish later, the last ${kind}`)
}

/**
 * Checkout v2 from `startDate` (1 Sep 2026 unless given), its tickets remaining and pace range entered through Seam
 * B's `enter`, on `team` (a new one unless given): the team. Kept beside `enter`, as every test of the screen starts
 * here: it makes the team and gives the start date they share, so each test writes only the figures it varies.
 */
export async function entered(
  ticketsRemaining: string,
  [low, high]: [string, string],
  { startDate = '2026-09-01', team }: { startDate?: string; team?: ForecastingForTest } = {},
): Promise<ForecastingForTest> {
  const handle = team ?? (await newTeam())
  await enter(handle, { startDate, ticketsRemaining }, { low, high })
  return handle
}

/** A metered setup's cost as a costing would give it, for the screen's cost tests (#456) and the tooltip's script's (#487). */
export const SETUP = { id: 2, name: 'Claude Code · claude-opus-5-5 · medium', plan: 'metered' }
/** What the setup bills at each level, and as the screen says it. */
export const BILLS: Record<number, [number, string]> = { 50: [412.4, '$412'], 70: [497, '$497'], 85: [584.2, '$584'], 95: [1_203.5, '$1,204'] }
export const COSTED: Extract<CostShown, { kind: 'costed' }> = {
  kind: 'costed',
  billing: 'metered',
  setup: SETUP,
  costs: Object.entries(BILLS).map(([percent, [dollars]]) => ({ percent: Number(percent), dollars })),
  split: [
    { kind: 'input', name: 'Input', share: 0.2 },
    { kind: 'output', name: 'Output', share: 0.3 },
    { kind: 'cacheWrite', name: 'Cache write', share: 0 },
    { kind: 'cacheRead', name: 'Cache read', share: 0.5 },
  ],
  perTicket: { typical: 2.1, low: 1.2, high: 3.4 },
  others: { percent: 85, setups: [] },
}

/**
 * `view` with `cost` as a costing gives it, and, costed at 50% and 85%, the Cost section Seam B gives with it
 * (test/forecast/costing.test.ts): its setup and billing, its 50% figure likely and its 85% up to.
 */
export function withCost(view: Forecast, cost: CostShown): Forecast {
  const at = (level: number) => (cost.kind === 'costed' ? cost.costs.find(({ percent }) => percent === level) : undefined)
  const [likely, upTo] = [at(50), at(85)]
  return {
    ...view,
    cost,
    ...(cost.kind === 'costed' && likely && upTo && { costSection: { setup: cost.setup, billing: cost.billing, likely, upTo } }),
  }
}

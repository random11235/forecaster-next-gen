import type { CostShown } from '../costingPort.js'
import type { Figure, FigureSet } from '../figureSet.js'
import { finishedSinceStart } from './finishedSinceStart.js'
import { milestoneForecastView } from './milestoneForecastView.js'
import type { TeamContext } from './teamContext.js'

/**
 * Seam B: the figure set the export gives out (spec #627), from the forecast the Milestone forecast view is built from,
 * as that view: its finish date at each confidence level, but one beyond the horizon, and its tickets remaining; and
 * the milestone's tickets finished since its start date, where the tracker gives them, as spent so far counts them;
 * and, with a costed setup, the view's cost figures (#629). None where the view has no forecast.
 */
export async function figureSet(team: TeamContext): Promise<FigureSet | undefined> {
  const view = await milestoneForecastView(team)
  const startDate = team.storage.milestoneInputs(team.teamId)?.startDate
  if (view.kind !== 'forecast' || startDate === undefined) return undefined
  const finished = finishedSinceStart(team.tracker, team.teamId, startDate)
  const figures: Figure[] = [
    ...view.dates.flatMap(({ percent, date }): Figure[] => (date === null ? [] : [{ figure: 'finishDate', percent, date }])),
    { figure: 'ticketsRemaining', count: view.ticketsRemaining },
    ...(finished ? [{ figure: 'ticketsFinished', count: finished.finished.length } as const] : []),
    ...costFigures(view.cost),
  ]
  const teamName = team.storage.teams().find(({ id }) => id === team.teamId)?.name ?? ''
  return { at: team.at.readAt, day: team.at.today, team: teamName, milestone: view.name, figures }
}

/**
 * The view's cost, as figures, from the costing call that gives the screen its cost, so they can't differ: what the
 * costed setup bills at each level; and spent so far as the screen states it, a metered setup's at the level the other
 * setups are compared at with its finished tickets measured, none where the screen shows none, and a subscription's.
 * None with no costed setup, or one that still needs something.
 */
function costFigures(cost: CostShown | undefined): Figure[] {
  if (cost?.kind !== 'costed') return []
  const costs = cost.costs.map(({ percent, dollars, moreThan }): Figure => ({ figure: 'cost', percent, dollars, ...(moreThan && { moreThan }) }))
  if (cost.billing === 'subscription') return [...costs, { figure: 'spentSoFar', dollars: cost.spent }]
  const spent = cost.spent?.costs.find(({ percent }) => percent === cost.others.percent)
  if (!cost.spent || !spent) return costs
  return [
    ...costs,
    { figure: 'spentSoFar', percent: spent.percent, dollars: spent.dollars },
    { figure: 'ticketsFinishedWithUsage', count: cost.spent.measured },
  ]
}

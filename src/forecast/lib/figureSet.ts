import type { CostAtPercent, CostShown, MeasuredTicket } from '../costingPort.js'
import { APP_VERSION } from './appVersion.js'
import { TOKEN_KIND_ORDER } from './costTerms.js'
import type { Figure, FigureSet } from '../figureSet.js'
import { finishedSinceStart } from './finishedSinceStart.js'
import { milestoneForecastView, type MilestoneForecastView } from './milestoneForecastView.js'
import { spentStated } from './spentStated.js'
import type { TeamContext } from './teamContext.js'

/**
 * Seam B: the figure set the export gives out (spec #627), from the forecast the Milestone forecast view is built from,
 * as that view: its finish date at each confidence level, but one beyond the horizon, and its tickets remaining; and
 * the milestone's tickets finished since its start date, where the tracker gives them, as spent so far counts them;
 * and, with a costed setup, the view's cost figures (#629). None where the view has no forecast.
 */
export async function figureSet(team: TeamContext): Promise<FigureSet | undefined> {
  return figureSetOf(team, await milestoneForecastView(team))
}

/** The figure set of a Milestone forecast view already built, as `figureSet` gives it; none where it has no forecast. */
export function figureSetOf(team: TeamContext, view: MilestoneForecastView): FigureSet | undefined {
  const startDate = team.storage.milestoneInputs(team.teamId)?.startDate
  if (view.kind !== 'forecast' || startDate === undefined) return undefined
  const finished = finishedSinceStart(team.tracker, team.teamId, startDate)
  const figures: Figure[] = [
    ...view.dates.flatMap(({ percent, date }): Figure[] => (date === null ? [] : [{ figure: 'finishDate', percent, date }])),
    { figure: 'ticketsRemaining', count: view.ticketsRemaining },
    ...(finished ? [{ figure: 'ticketsFinished', count: finished.finished.length } as const] : []),
    ...costFigures(view.cost),
  ]
  const teamName = teamNameOf(team)
  return { at: team.at.readAt, day: team.at.today, team: teamName, milestone: view.name, release: APP_VERSION, figures }
}

/**
 * The view's cost, as figures, from the costing call that gives the screen its cost, so they can't differ: what the
 * costed setup bills at each level; and spent so far as the screen states it, a metered setup's at the level the other
 * setups are compared at with its finished tickets measured, as the screen states it (`spentStated`), and a subscription's.
 * None with no costed setup, or one that still needs something.
 */
function costFigures(cost: CostShown | undefined): Figure[] {
  if (cost?.kind !== 'costed') return []
  return [...milestoneCostFigures(cost), ...ticketFigures(cost.measuredTickets ?? [])]
}

/** The cost at each level, and spent so far as the screen states it, with its measured tickets. */
function milestoneCostFigures(cost: Extract<CostShown, { kind: 'costed' }>): Figure[] {
  const costs = cost.costs.map(costFigure)
  if (cost.billing === 'subscription') return [...costs, { figure: 'spentSoFar', dollars: cost.spent }]
  const stated = spentStated(cost)
  if (!stated) return costs
  return [
    ...costs,
    { figure: 'spentSoFar', percent: stated.at.percent, dollars: stated.at.dollars },
    { figure: 'ticketsFinishedWithUsage', count: stated.spent.measured },
  ]
}

/**
 * Each finished ticket measured for a metered setup (#630), as the costing gives it: a row per token kind of its
 * tokens, and one of their price where its setup's model has every price.
 */
function ticketFigures(tickets: readonly MeasuredTicket[]): Figure[] {
  return tickets.flatMap(({ ticket, setup, tokens, dollars }): Figure[] => [
    ...TOKEN_KIND_ORDER.map((tokenKind): Figure => ({ figure: 'ticketUsage', ticket, setup, tokenKind, tokens: tokens[tokenKind] })),
    ...(dollars === undefined ? [] : [{ figure: 'ticketUsagePriced', ticket, setup, dollars } as const]),
  ])
}

/** The team's name, as the export gives it; empty where the team isn't found. */
export const teamNameOf = ({ storage, teamId }: TeamContext): string => storage.teams().find(({ id }) => id === teamId)?.name ?? ''

/** The cost at one level as a figure, `moreThan` where it is. */
export const costFigure = ({ percent, dollars, moreThan }: CostAtPercent): Figure => ({ figure: 'cost', percent, dollars, ...(moreThan && { moreThan }) })

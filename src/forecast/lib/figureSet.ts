import type { Figure, FigureSet } from '../figureSet.js'
import { finishedSinceStart } from './finishedSinceStart.js'
import { milestoneForecastView } from './milestoneForecastView.js'
import type { TeamContext } from './teamContext.js'

/**
 * Seam B: the figure set the export gives out (spec #627), from the forecast the Milestone forecast view is built from,
 * as that view: its finish date at each confidence level, but one beyond the horizon, and its tickets remaining; and
 * the milestone's tickets finished since its start date, where the tracker gives them, as spent so far counts them.
 * None where the view has no forecast.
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
  ]
  const teamName = team.storage.teams().find(({ id }) => id === team.teamId)?.name ?? ''
  return { at: team.at.readAt, day: team.at.today, team: teamName, milestone: view.name, figures }
}

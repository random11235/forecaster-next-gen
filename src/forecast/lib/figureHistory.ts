import { ENGINE_VERSION } from '../../engine/index.js'
import type { ForecastLog } from '../../ledger/ledger.js'
import type { CostAtPercent } from '../costingPort.js'
import type { Figure, FigureHistory, FigureSet } from '../figureSet.js'
import { teamNameOf } from './figureSet.js'
import { calendarDayIn } from './periodCounts.js'
import type { TeamContext } from './teamContext.js'

/**
 * Seam B: the forecast ledger's history the export gives out (#631), a figure set per logged forecast, oldest first, as
 * the forecast shown then gave it: each finish date within the horizon, the tickets remaining, and, where it was
 * costed and there is a costing to read the log, the cost at each level as logged. A forecast another engine ran, or
 * whose cost log this costing can't read, is left out and counted; a ledger storage can't read gives no history.
 */
export async function figureHistory(team: TeamContext): Promise<FigureHistory> {
  const logs = readLogs(team)
  if (!logs) return { sets: [], leftOut: 0, ledgerUnreadable: true }
  const teamName = teamNameOf(team)
  const dayOf = calendarDayIn(team.at.timeZone)
  const sets: FigureSet[] = []
  for (const log of logs) {
    const costs = await loggedCosts(team, log)
    if (log.simulationCase.engineVersion !== ENGINE_VERSION || costs === 'unread') continue
    const figures = [
      ...forecastFigures(log),
      ...costs.map(({ percent, dollars, moreThan }): Figure => ({ figure: 'cost', percent, dollars, ...(moreThan && { moreThan }) })),
    ]
    sets.push({ at: log.createdAt, day: dayOf(log.createdAt), team: teamName, milestone: log.milestoneName, release: log.appVersion, figures })
  }
  return { sets, leftOut: logs.length - sets.length }
}

/** The team's logged forecasts; none where storage can't read the ledger, as a damaged one. */
function readLogs({ storage, teamId }: TeamContext): ForecastLog[] | undefined {
  try {
    return storage.forecastLogs(teamId)
  } catch {
    return undefined
  }
}

/** A logged forecast's finish date at each level its case asked for, but one beyond the horizon, and its tickets remaining. */
function forecastFigures({ simulationCase, result }: ForecastLog): Figure[] {
  const remaining = simulationCase.scope.reduce((sum, { currentCount, doneCount }) => sum + currentCount - doneCount, 0)
  return [
    ...simulationCase.percentiles.flatMap((percent): Figure[] => {
      const date = result.percentileDates[percent]
      return date === undefined || date === null ? [] : [{ figure: 'finishDate', percent, date }]
    }),
    { figure: 'ticketsRemaining', count: remaining },
  ]
}

/** A logged forecast's cost at each level, as logged: none without a cost log or a costing to read it; `unread` where the costing can't. */
async function loggedCosts({ costing }: TeamContext, { costLog }: ForecastLog): Promise<readonly CostAtPercent[] | 'unread'> {
  if (costLog === undefined || !costing) return []
  const read = await costing.loggedCosts(costLog)
  return read.kind === 'read' ? read.costs : 'unread'
}

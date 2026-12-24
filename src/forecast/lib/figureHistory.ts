import { ENGINE_VERSION } from '../../engine/index.js'
import type { ForecastLog, ReadableForecastLogs } from '../../ledger/ledger.js'
import type { CostAtPercent } from '../costingPort.js'
import type { Figure, FigureHistory, FigureSet } from '../figureSet.js'
import { costFigure, teamNameOf } from './figureSet.js'
import { calendarDayIn } from './periodCounts.js'
import type { TeamContext } from './teamContext.js'

/**
 * Seam B: the forecast ledger's history the export gives out (#631), a figure set per logged forecast, oldest first, as
 * the forecast shown then gave it: each finish date within the horizon, the tickets remaining, and, where it was
 * costed and there is a costing to read the log, the cost at each level as logged. A forecast another engine ran, whose
 * case or result storage can't read, or whose cost log this costing can't read, is left out and counted; a ledger storage can't read gives no history.
 */
export async function figureHistory(team: TeamContext): Promise<FigureHistory> {
  const read = readLogs(team)
  if (!read) return { sets: [], leftOut: 0, ledgerUnreadable: true }
  const teamName = teamNameOf(team)
  const dayOf = calendarDayIn(team.at.timeZone)
  const sets: FigureSet[] = []
  for (const log of read.logs) {
    if (log.simulationCase.engineVersion !== ENGINE_VERSION) continue
    const costs = await loggedCosts(team, log)
    if (costs === 'unread') continue
    const figures = [...forecastFigures(log), ...costs.map(costFigure)]
    sets.push({ at: log.createdAt, day: dayOf(log.createdAt), team: teamName, milestone: log.milestoneName, release: log.appVersion, logId: log.id, figures })
  }
  return { sets, leftOut: read.logs.length + read.unreadable - sets.length }
}

/** The team's logged forecasts, each read alone, and how many storage couldn't read; none where it can't read the ledger at all. */
function readLogs({ storage, teamId }: TeamContext): ReadableForecastLogs | undefined {
  try {
    return storage.readableForecastLogs(teamId)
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

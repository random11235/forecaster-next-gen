import { ENGINE_VERSION, simulateCase, type ForecastResult } from '../../engine/index.js'
import type { ForecastLog, Ledger, LoggedForecast } from '../../ledger/ledger.js'
import type { CostingPort, CostRerun } from '../costingPort.js'
import { APP_VERSION } from './appVersion.js'

/**
 * A logged forecast re-run from its case alone, with its logged cost, if it has one, re-run on the case's trials, or
 * not re-checked without a costing; or why it isn't re-run: this engine may not give what another gave.
 */
export type Rerun =
  { kind: 'rerun'; result: ForecastResult; cost?: CostRerun | { kind: 'notRechecked' } } | { kind: 'otherEngine'; loggedWith: string; running: string }

/**
 * Seam B: re-runs the logged forecast's case, as this engine runs it, if this engine's version logged it; and its
 * logged cost, passed on to the costing with the trials kept, or, with none, said not to be re-checked.
 */
export async function rerunForecast(log: ForecastLog, costing: CostingPort | undefined): Promise<Rerun> {
  const loggedWith = log.simulationCase.engineVersion
  if (loggedWith !== ENGINE_VERSION) return { kind: 'otherEngine', loggedWith, running: ENGINE_VERSION }
  if (log.costLog === undefined) return { kind: 'rerun', result: simulateCase(log.simulationCase) }
  if (!costing) return { kind: 'rerun', result: simulateCase(log.simulationCase), cost: { kind: 'notRechecked' } }
  const { result, trials } = simulateCase(log.simulationCase, { keepTrials: true })
  return { kind: 'rerun', result, cost: await costing.rerunCost(log.costLog, trials) }
}

/**
 * Logs the forecast the team is shown in its ledger, made by this release, unless it is the one last logged: the same
 * case run by the same release, with the same cost, gives the same result, so showing it again adds nothing to explain
 * or check.
 */
export function logForecast(ledger: Ledger, forecast: Omit<LoggedForecast, 'appVersion'>): void {
  const last = ledger.lastForecastLog(forecast.teamId)
  if (
    last?.caseHash === forecast.result.caseHash &&
    last.appVersion === APP_VERSION &&
    last.milestoneName === forecast.milestoneName &&
    last.costLog === forecast.costLog
  )
    return
  ledger.saveForecastLog({ ...forecast, appVersion: APP_VERSION })
}

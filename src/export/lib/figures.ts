import type { FigureKind, TokenKind } from '../../forecast/figureSet.js'

/** One figure the export gives out: its name, what it is and per what, and the unit its value is in. */
export interface ExportedFigure {
  name: string
  /** What the figure is, as the Export page and the design doc say it. */
  said: string
  per: string
  unit: string
}

/**
 * The one list of the figures' names (spec #627): the file's rows, the Export page and the design doc's table
 * (docs/design/export.md, which a test holds against it) all take them from here, in this order.
 */
export const EXPORTED_FIGURES = {
  finishDate: { name: 'forecaster.milestone.finish_date', said: 'Finish date', per: 'milestone, confidence level', unit: 'date' },
  ticketsRemaining: { name: 'forecaster.milestone.tickets_remaining', said: 'Tickets remaining', per: 'milestone', unit: 'tickets' },
  ticketsFinished: { name: 'forecaster.milestone.tickets_finished', said: 'Tickets finished', per: 'milestone', unit: 'tickets' },
  cost: { name: 'forecaster.milestone.cost', said: 'Cost', per: 'milestone, confidence level', unit: 'USD' },
  spentSoFar: { name: 'forecaster.milestone.spent_so_far', said: 'Spent so far, estimated', per: 'milestone', unit: 'USD' },
  ticketsFinishedWithUsage: {
    name: 'forecaster.milestone.tickets_finished_with_usage',
    said: 'Finished tickets with usage comments',
    per: 'milestone',
    unit: 'tickets',
  },
  ticketUsage: {
    name: 'forecaster.ticket.token_usage',
    said: 'Measured usage',
    per: 'finished ticket’s key, token kind as gen_ai.token.type, agent setup’s harness, model and effort',
    unit: 'tokens',
  },
  ticketUsagePriced: {
    name: 'forecaster.ticket.usage_priced',
    said: 'Measured usage priced, at today’s prices',
    per: 'finished ticket’s key, agent setup’s harness, model and effort',
    unit: 'USD',
  },
} as const satisfies Record<FigureKind, ExportedFigure>

/**
 * The one row the file adds of its own (#631): how many of the forecast ledger's forecasts its history left out, as
 * this version can't read them; no figure of a forecast, so in no figure set.
 */
export const FORECASTS_LEFT_OUT = {
  name: 'forecaster.ledger.forecasts_left_out',
  said: 'Forecasts left out of the history, as this version can’t read them',
  per: 'milestone',
  unit: 'forecasts',
} as const satisfies ExportedFigure

/** The names that travel with every figure. */
export const TRAVELLING_NAMES: readonly string[] = ['the team’s name', 'the milestone’s name', 'the release that made the forecast']

/** Each token kind as OpenTelemetry's `gen_ai.token.type` names it, the cache kinds as the usage ledger's names say them. */
export const TOKEN_TYPES: Record<TokenKind, string> = { input: 'input', output: 'output', cacheWrite: 'cache_write', cacheRead: 'cache_read' }

import type { Figure, FigureSet } from '../../forecast/figureSet.js'
import { EXPORTED_FIGURES, TOKEN_TYPES } from './figures.js'

/*
 * A figure set as an OTLP metrics request, its JSON body (OpenTelemetry's protocol, OTLP/HTTP with JSON, written here
 * with no dependency: https://opentelemetry.io/docs/specs/otlp/#json-protobuf-encoding). Every figure is a gauge named
 * from export/'s one list; the team and the milestone are resource attributes, and a figure's confidence level, ticket
 * key, agent setup and token kind attributes on its data point.
 */

/** One attribute the push sends: its OTLP key, and what it is, as the Export page and the design doc say it. */
export interface SentAttribute {
  key: string
  said: string
  on: 'resource' | 'figure'
}

/** Each attribute the push sends, by what it holds: the one list the design doc's table of them is held against. */
export const SENT_ATTRIBUTES = {
  service: { key: 'service.name', said: 'The sender, always forecaster', on: 'resource' },
  release: { key: 'service.version', said: 'The release that made the forecast', on: 'resource' },
  team: { key: 'forecaster.team.name', said: 'The team’s name', on: 'resource' },
  milestone: { key: 'forecaster.milestone.name', said: 'The milestone’s name', on: 'resource' },
  level: { key: 'forecaster.confidence_level', said: 'The confidence level, a percent', on: 'figure' },
  qualifier: { key: 'forecaster.qualifier', said: 'estimated, or more_than, as the file’s qualifier', on: 'figure' },
  ticket: { key: 'forecaster.ticket.key', said: 'The finished ticket’s key', on: 'figure' },
  harness: { key: 'forecaster.agent_setup.harness', said: 'The agent setup’s harness', on: 'figure' },
  model: { key: 'forecaster.agent_setup.model', said: 'The agent setup’s model', on: 'figure' },
  effort: { key: 'forecaster.agent_setup.effort', said: 'The agent setup’s effort', on: 'figure' },
  tokenType: { key: 'gen_ai.token.type', said: 'The token kind of measured usage', on: 'figure' },
} as const satisfies Record<string, SentAttribute>

/** Each of the file's units as OTLP gives a unit (UCUM): a finish date in Unix seconds, a count as an annotation. */
const UNITS: Record<(typeof EXPORTED_FIGURES)[keyof typeof EXPORTED_FIGURES]['unit'], string> = {
  date: 's',
  tickets: '{ticket}',
  tokens: '{token}',
  USD: 'USD',
}

/** Each figure the push sends, by its name and the OTLP unit it is sent in: what a dashboard's queries are held against. */
export const SENT_FIGURES: readonly { name: string; unit: string }[] = Object.values(EXPORTED_FIGURES).map(({ name, unit }) => ({ name, unit: UNITS[unit] }))

type AnyValue = { stringValue: string } | { intValue: string }
type KeyValue = { key: string; value: AnyValue }
type DataPoint = { timeUnixNano: string; attributes: KeyValue[] } & ({ asInt: string } | { asDouble: number })
type Metric = { name: string; unit: string; gauge: { dataPoints: DataPoint[] } }

/** A figure set's OTLP request body, and how many figures it holds. */
export function metricsRequest(set: FigureSet): { body: string; figures: number } {
  const time = String(BigInt(Date.parse(set.at)) * 1_000_000n)
  const metrics = new Map<string, Metric>()
  for (const figure of set.figures) {
    const { name, unit } = EXPORTED_FIGURES[figure.figure]
    const metric = metrics.get(name) ?? { name, unit: UNITS[unit], gauge: { dataPoints: [] } }
    metric.gauge.dataPoints.push({ timeUnixNano: time, ...valueOf(figure), attributes: attributesOf(figure) })
    metrics.set(name, metric)
  }
  const resource = [
    text(SENT_ATTRIBUTES.service.key, 'forecaster'),
    text(SENT_ATTRIBUTES.release.key, set.release),
    text(SENT_ATTRIBUTES.team.key, set.team),
    text(SENT_ATTRIBUTES.milestone.key, set.milestone),
  ]
  const body = {
    resourceMetrics: [
      { resource: { attributes: resource }, scopeMetrics: [{ scope: { name: 'forecaster', version: set.release }, metrics: [...metrics.values()] }] },
    ],
  }
  return { body: JSON.stringify(body), figures: set.figures.length }
}

/** A figure's value: a finish date as the Unix seconds of its day's start in UTC, a count whole, an amount to the cent, tokens as counted. */
function valueOf(figure: Figure): { asInt: string } | { asDouble: number } {
  switch (figure.figure) {
    case 'finishDate':
      return { asInt: String(Date.parse(`${figure.date}T00:00:00Z`) / 1000) }
    case 'cost':
    case 'spentSoFar':
    case 'ticketUsagePriced':
      return { asDouble: Math.round(figure.dollars * 100) / 100 }
    case 'ticketUsage':
      return { asDouble: Math.round(figure.tokens * 100) / 100 }
    case 'ticketsRemaining':
    case 'ticketsFinished':
    case 'ticketsFinishedWithUsage':
      return { asInt: String(figure.count) }
  }
}

/** A figure's attributes: its confidence level and qualifier where it has them; a ticket's key, setup and token kind. */
function attributesOf(figure: Figure): KeyValue[] {
  const { level, qualifier, ticket, harness, model, effort, tokenType } = SENT_ATTRIBUTES
  switch (figure.figure) {
    case 'finishDate':
      return [whole(level.key, figure.percent)]
    case 'cost':
      return [whole(level.key, figure.percent), ...(figure.moreThan ? [text(qualifier.key, 'more_than')] : [])]
    case 'spentSoFar':
      return [...(figure.percent === undefined ? [] : [whole(level.key, figure.percent)]), text(qualifier.key, 'estimated')]
    case 'ticketUsage':
    case 'ticketUsagePriced': {
      const { setup } = figure
      const named = [text(ticket.key, figure.ticket), text(harness.key, setup.harness), text(model.key, setup.model), text(effort.key, setup.effort)]
      return figure.figure === 'ticketUsage' ? [...named, text(tokenType.key, TOKEN_TYPES[figure.tokenKind])] : named
    }
    case 'ticketsRemaining':
    case 'ticketsFinished':
    case 'ticketsFinishedWithUsage':
      return []
  }
}

const text = (key: string, value: string): KeyValue => ({ key, value: { stringValue: value } })
const whole = (key: string, value: number): KeyValue => ({ key, value: { intValue: String(value) } })

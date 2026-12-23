import { expect, test } from 'vitest'
import { ATTRIBUTES, GRAFANA_DASHBOARD, SENT_FIGURES } from '../../src/export/exporting.js'

// The Grafana dashboard that ships with the app (#635), held against export/'s lists of what the push sends: every
// figure its queries name is one the export sends, and every label one of the attributes sent with them.

interface Target {
  expr: string
  legendFormat?: string
}
interface Panel {
  title: string
  targets: Target[]
}
interface Variable {
  name: string
  type: string
  query: string | { query: string }
}

const dashboard = JSON.parse(GRAFANA_DASHBOARD) as { panels: Panel[]; templating: { list: Variable[] } }
const panelQueries = dashboard.panels.flatMap((panel) => panel.targets.map((target) => target.expr))
const variableQueries = dashboard.templating.list
  .filter((variable) => variable.type === 'query')
  .map(({ query }) => (typeof query === 'string' ? query : query.query))

/**
 * A name as Prometheus stores what OTLP sends under it, by its default translation (Grafana Cloud's too), as Prometheus
 * 3.1's OTLP receiver was seen to store the export's figures (#635): dots as underscores, and a unit suffix, but none
 * for an annotation in braces.
 */
const SUFFIXES: Record<string, string> = { s: '_seconds', USD: '_USD' }
const stored = (name: string, unit = ''): string => `${name.replaceAll('.', '_')}${SUFFIXES[unit] ?? ''}`
const sentMetrics = SENT_FIGURES.map(({ name, unit }) => stored(name, unit))
const sentLabels = [...ATTRIBUTES.map(({ key }) => stored(key)), 'job']

const metricsIn = (expr: string): string[] => [...expr.matchAll(/([A-Za-z_:][\w:]*)\{/g)].map((match) => match[1] ?? '')
const labelsIn = (expr: string): string[] => [
  ...[...expr.matchAll(/([A-Za-z_]\w*)\s*(?:=~|!=|!~|=)\s*"/g)].map((match) => match[1] ?? ''),
  ...[...expr.matchAll(/\b(?:by|without|on|ignoring)\s*\(([^)]*)\)/g)].flatMap((match) => (match[1] ?? '').split(',').map((label) => label.trim())),
  ...[...expr.matchAll(/label_values\([^,]*,\s*(\w+)\s*\)/g)].map((match) => match[1] ?? ''),
  ...[...expr.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((match) => match[1] ?? ''),
]

test('every figure the dashboard’s queries name is one the export sends', () => {
  const named = [...panelQueries, ...variableQueries].flatMap(metricsIn)
  expect(named.length).toBeGreaterThan(0)
  expect(named.filter((metric) => !sentMetrics.includes(metric))).toEqual([])
})

test('every name the dashboard’s queries spell out is a figure or an attribute the export sends, selector or not', () => {
  const spelt = [...panelQueries, ...variableQueries].flatMap((expr) => [...expr.matchAll(/\b(?:forecaster|gen_ai)_\w+/g)].map((match) => match[0]))
  expect(spelt.filter((name) => !sentMetrics.includes(name) && !sentLabels.includes(name))).toEqual([])
})

test('every label the dashboard reads is an attribute the export sends, so no panel shows a person', () => {
  const legends = dashboard.panels.flatMap((panel) => panel.targets.map((target) => target.legendFormat ?? ''))
  const read = [...panelQueries, ...variableQueries, ...legends].flatMap(labelsIn)
  expect(read.length).toBeGreaterThan(0)
  expect(read.filter((label) => !sentLabels.includes(label))).toEqual([])
})

test('the dashboard has the team and the milestone as variables, the milestone picked from the team’s', () => {
  const variable = (name: string) => dashboard.templating.list.find((each) => each.name === name)
  expect(variableQueries).toEqual([
    'label_values(forecaster_milestone_tickets_remaining{job="forecaster"}, forecaster_team_name)',
    'label_values(forecaster_milestone_tickets_remaining{job="forecaster", forecaster_team_name="$team"}, forecaster_milestone_name)',
  ])
  expect([variable('team')?.type, variable('milestone')?.type]).toEqual(['query', 'query'])
})

test('the dashboard has the prototype’s six panels, each query on the team and the milestone picked', () => {
  expect(dashboard.panels.map((panel) => panel.title)).toEqual([
    'Spent so far against the forecast cost',
    'Finish date at each confidence level',
    'Tickets finished',
    'Usage by token kind',
    'Spent so far by agent setup',
    'Costliest finished tickets',
  ])
  for (const expr of panelQueries) {
    for (const selector of expr.match(/\{[^}]*\}/g) ?? []) expect(selector).toContain('forecaster_team_name="$team", forecaster_milestone_name="$milestone"')
  }
})

test('each panel carries the last value forward, as figures arrive only when the forecast is shown', () => {
  for (const expr of panelQueries) {
    const selectors = metricsIn(expr).length
    const carried = [...expr.matchAll(/last_over_time\(\s*[\w:]+\{[^}]*\}\[\$carry\]\)/g)].length
    expect(selectors).toBeGreaterThan(0)
    expect(carried, expr).toBe(selectors)
  }
})

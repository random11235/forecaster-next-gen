// PROTOTYPE (#623), throwaway: a local, read-only MCP server over stdio, giving demo mode's forecast as two tools.
// Run: npm run build && node prototypes/623-mcp-server/server.ts
// The protocol is written out by hand (newline-delimited JSON-RPC), so the prototype adds no dependency.
// It reads no tracker, no token and none of the owner's saved inputs: only the canned connector's synthetic fixture.

import { createInterface } from 'node:readline'
import { forecastWhatIf, getForecast, type WhatIf } from './demoTeam.ts'

const date = { type: 'string', description: 'ISO calendar date, YYYY-MM-DD.' }
const TOOLS = [
  {
    name: 'get_forecast',
    description:
      "The Forecaster's current forecast of the team's milestone: its finish date at each confidence level (50%, 70%, 85%, 95%), the chance of finishing by each period's end, the inputs behind them (tickets remaining, pace and its pace window, cadence, ambiguity and growth, capacity), and the Forecaster's warnings. Read-only. When you quote a date, give its confidence level, and pass on the warnings. It knows figures only: no ticket titles, no people, no reasons.",
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'forecast_what_if',
    description:
      "The milestone's forecast with some inputs changed, beside the current forecast, from the same simulation seed so the two differ by the changes alone. Nothing is saved and nothing is added to the forecast ledger. Give only the inputs to change; the rest stay as get_forecast shows them. The Forecaster applies its own rules: it may refuse a change (too few typed counts, a growth range out of bounds) or add warnings; pass both on, and never work out dates yourself in their place. To find what must change to hit a date, call it several times. It cannot say which tickets to cut or who is away: it takes counts and percentages.",
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        startDate: { ...date, description: "The milestone's start date. One already past forecasts from today instead." },
        ticketsRemaining: {
          type: 'integer',
          minimum: 0,
          description: "Whole tickets left to do, typed in place of the tracker's count: lower to cut work, higher to add it.",
        },
        pace: {
          type: 'object',
          additionalProperties: false,
          description: 'Tickets the team finishes per period of the cadence. Give one of the three.',
          properties: {
            ticketsPerPeriod: {
              type: 'object',
              description: "A typed range, low to high whole tickets per period, in place of the tracker's counts.",
              properties: { low: { type: 'integer', minimum: 0 }, high: { type: 'integer', minimum: 0 } },
              required: ['low', 'high'],
            },
            typedCounts: {
              type: 'array',
              items: { type: 'integer', minimum: 0 },
              description: "Typed counts: tickets finished in each past period, oldest first, in place of the tracker's.",
            },
            skipPeriodsStarting: {
              type: 'array',
              items: date,
              description:
                "Skipped periods: periods of the tracker's to leave out of pace, such as a holiday week, each named by the date it starts on (a periodStarts from get_forecast).",
            },
          },
        },
        ambiguity: {
          type: 'string',
          enum: ['low', 'medium', 'high'],
          description: "How well the milestone's work is understood. Each level has a growth range.",
        },
        growth: {
          type: 'object',
          description: 'The growth range for the ambiguity level in use: how many times its tickets remaining the work ends up, e.g. 1 to 2.',
          properties: { low: { type: 'number' }, high: { type: 'number' } },
          required: ['low', 'high'],
        },
        capacity: {
          type: 'array',
          description:
            "Capacity entries: the team at a percentage of its usual capacity over some days (100 is usual). For people away, work out the percentage from the team's size, which the Forecaster does not know: ask for it.",
          items: {
            type: 'object',
            properties: { percent: { type: 'number' }, from: date, to: { ...date, description: 'Last day; leave out for the one day `from`.' } },
            required: ['percent', 'from'],
          },
        },
      },
    },
  },
]

const reply = (message: object): void => void process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)

for await (const line of createInterface({ input: process.stdin })) {
  if (!line.trim()) continue
  const { id, method, params } = JSON.parse(line) as { id?: number | string; method: string; params?: Record<string, unknown> }
  if (id === undefined) continue // a notification
  try {
    if (method === 'initialize') {
      reply({
        id,
        result: {
          protocolVersion: (params?.protocolVersion as string) ?? '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: { name: 'forecaster-prototype-623', version: '0.0.0' },
          instructions: 'Demo data only: a synthetic milestone read on a fixed day, which get_forecast gives as `today`.',
        },
      })
    } else if (method === 'ping') reply({ id, result: {} })
    else if (method === 'tools/list') reply({ id, result: { tools: TOOLS } })
    else if (method === 'tools/call') {
      const args = (params?.arguments ?? {}) as WhatIf
      const result = params?.name === 'get_forecast' ? await getForecast() : params?.name === 'forecast_what_if' ? await forecastWhatIf(args) : undefined
      if (result === undefined) reply({ id, error: { code: -32602, message: `Unknown tool: ${String(params?.name)}` } })
      else reply({ id, result: { content: [{ type: 'text', text: JSON.stringify(result, null, 1) }] } })
    } else reply({ id, error: { code: -32601, message: `Method not found: ${method}` } })
  } catch (error) {
    reply({ id, result: { isError: true, content: [{ type: 'text', text: `The Forecaster failed: ${String(error)}` }] } })
  }
}

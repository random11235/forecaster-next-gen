import { checked, refused, type UsageCommentRead } from './usageComment.js'

// A usage comment of a headless Claude Code run (spec #451), built from its `result` event for the command-line
// recorder (scripts/recordUsage.ts), as version 1.

/** What the `result` event doesn't say about a run, which whoever records it gives. */
export interface RunLabels {
  harness: string
  harnessVersion: string
  effort: string
  /** A UTC instant. */
  timestamp: string
}

/**
 * The record of a headless Claude Code run, from its `result` event and what `run` says the event doesn't: tokens by
 * kind per model from `modelUsage`. Claude Code already counts thinking inside `outputTokens`, and 5-minute and 1-hour
 * cache writes inside `cacheCreationInputTokens`, so those are taken as they are, each counted once. An event that
 * isn't a `result`, or has no `modelUsage`, is refused.
 */
export function usageCommentOfResult(event: unknown, run: RunLabels): UsageCommentRead {
  if (!isRecord(event) || event.type !== 'result') {
    return refused(`it isn’t a result event${isRecord(event) && typeof event.type === 'string' ? ` (its type is ${event.type})` : ''}`)
  }
  const usage = event.modelUsage
  if (!isRecord(usage) || Object.keys(usage).length === 0) return refused('the result event has no modelUsage')
  const models: unknown[] = []
  for (const [model, used] of Object.entries(usage)) {
    if (!isRecord(used)) return refused(`modelUsage's ${model} isn’t an object`)
    models.push({
      provider: providerOf(used.provider),
      id: model,
      tokens: { input: used.inputTokens, output: used.outputTokens, cacheWrite: used.cacheCreationInputTokens, cacheRead: used.cacheReadInputTokens },
    })
  }
  if (run.harness !== 'claudeCode') return refused('the recorder records Claude Code runs only: give --harness claudeCode')
  return checked({ version: 1, runId: event.session_id, ...run, models }, 1)
}

/**
 * Who served a model, as models.dev names the provider: Claude Code's `firstParty` (or none given) is Anthropic's own
 * API; Bedrock and Vertex have their own providers on models.dev; any other is kept as Claude Code names it.
 */
function providerOf(provider: unknown): unknown {
  if (provider === undefined || provider === 'firstParty') return 'anthropic'
  const modelsDev: Record<string, string> = { bedrock: 'amazon-bedrock', vertex: 'google-vertex-anthropic' }
  return typeof provider === 'string' && Object.hasOwn(modelsDev, provider) ? modelsDev[provider] : provider
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

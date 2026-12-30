// How the factory's build of a ticket (factory/factoryBuild.ts) ended, as the `result` and `why` it writes to its step's
// outputs, which the `park` job of .github/workflows/factory.yml reads. Only `built` goes on to be checked and pushed.

import { failureOf } from './factorySandcastle.ts'

/**
 * The build's `result`. `started` is written first, so a step left at `started` was stopped mid-run (by its timeout, or
 * killed); one with no result at all crashed before it began.
 */
export type BuildResult = 'started' | 'built' | 'no-commits' | 'dirty' | 'idle-timeout' | 'budget' | 'unbuildable' | 'error'

/** Why the factory won't build on the branch (factory/factoryTree.ts): its fault, not the build's, so building again won't help. */
export class UnbuildableTree extends Error {
  override name = 'UnbuildableTree'
}

/** How the build ended: with the agent's commits, or with what readying the tree or the sandbox's run threw (factory/factorySandcastle.ts). */
export type Ending = { commits: number; preservedWorktreePath?: string | undefined } | { error: unknown }

/** Built, or a failure with why, as a park comment's reason. */
export type Outcome = { result: 'built' } | { result: Exclude<BuildResult, 'started' | 'built'>; why: string }

/** The outcome of a run that ended so, given the stream-json lines Claude Code wrote. */
export function buildOutcome(ending: Ending, transcript: readonly string[]): Outcome {
  const budget = budgetStop(transcript)
  if (budget) return { result: 'budget', why: budget }
  if ('error' in ending) {
    if (ending.error instanceof UnbuildableTree) return { result: 'unbuildable', why: ending.error.message }
    const failure = failureOf(ending.error)
    if (failure.kind === 'idle-timeout') {
      const quiet = failure.timeoutMs === undefined ? 'too long' : `${failure.timeoutMs / 60_000} minutes`
      return { result: 'idle-timeout', why: `the agent went ${quiet} without output, so Sandcastle stopped it` }
    }
    const said = errorResult(transcript)
    if (!said) return { result: 'error', why: `the build script failed: ${failure.message}` }
    // Claude Code's own reason first, so cutting `why` to 300 characters keeps it
    const reason = `${said.text}; ${oneLine(failure.message).replace(/:$/, '')}`
    const lead = !said.usageLimit
      ? 'the build script failed'
      : `Claude Code hit a usage limit, so build again after it resets${said.resets ? ` ${said.resets}` : ''}`
    return { result: 'error', why: `${lead}: ${reason}` }
  }
  if (ending.commits === 0) return { result: 'no-commits', why: 'the agent made no commit' }
  if (ending.preservedWorktreePath) return { result: 'dirty', why: "the agent left changes it didn't commit" }
  return { result: 'built' }
}

/**
 * What the build job does with the ticket's branch once the agent step has ended, however it ended: `publish` bundles
 * it for `check` and `publish`, `keep` bundles it as the run's `ticket` artifact alone, for the owner.
 */
export type Handover = 'publish' | 'keep' | 'nothing'

/**
 * The handover for the `result` the step recorded and how many commits the branch gained. A step stopped by its timeout
 * after it recorded `built` is published as any other (#693). One stopped at `started` after Sandcastle merged the
 * agent's commits is kept, not published: nothing recorded whether the agent left changes uncommitted or ran out of budget.
 */
export function handover(result: string, commits: number): Handover {
  if (result === ('built' satisfies BuildResult)) return 'publish'
  if (result === ('started' satisfies BuildResult) && commits > 0) return 'keep'
  return 'nothing'
}

/**
 * What Claude Code's last result said, as one line with its API error, if it was an error. A resumed run writes a result
 * per run. Whether it was a usage limit (`You've hit your 5-hour limit · resets 5:30am (UTC)`), and when that resets
 * (`5:30am (UTC)`) if it says.
 */
function errorResult(transcript: readonly string[]): { text: string; usageLimit: boolean; resets?: string | undefined } | undefined {
  const result = results(transcript).at(-1)
  if (!result || (result.is_error !== true && !String(result.subtype).startsWith('error'))) return undefined
  const said = oneLine(typeof result.result === 'string' && result.result.trim() ? result.result : String(result.subtype))
  const apiError = typeof result.api_error === 'string' ? oneLine(result.api_error) : undefined
  const text = apiError ? `${said} (${apiError})` : said
  const usageLimit = /usage_limit/i.test(apiError ?? '') || /hit your .*limit/i.test(said)
  const resets = usageLimit ? /\bresets (.+?)\s*(?:·|\.\s|\.?$)/i.exec(said)?.[1] : undefined
  return { text, usageLimit, resets }
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

/** Why `--max-budget-usd` stopped the run, if one of Claude Code's results says it did: `error_max_budget_usd`. */
function budgetStop(transcript: readonly string[]): string | undefined {
  const result = results(transcript).find((event) => event.subtype === 'error_max_budget_usd')
  if (!result) return undefined
  return `the budget stopped the agent, after ${String(result.num_turns)} turns at $${String(result.total_cost_usd)}`
}

/** The `result` entries among Claude Code's stream-json lines. */
const results = (transcript: readonly string[]) => transcript.map(parse).filter((event): event is Record<string, unknown> => event?.type === 'result')

const parse = (line: string): Record<string, unknown> | undefined => {
  try {
    const value: unknown = JSON.parse(line)
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : undefined
  } catch {
    return undefined
  }
}

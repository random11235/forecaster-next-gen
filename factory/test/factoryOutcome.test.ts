import { describe, expect, test } from 'vitest'
import { buildOutcome, UnbuildableTree } from '../factoryOutcome.ts'

const result = (subtype: string) => JSON.stringify({ type: 'result', subtype, num_turns: 9, total_cost_usd: 25.4 })

describe("the factory build's outcome", () => {
  test('is built when the agent made commits and left nothing uncommitted', () => {
    expect(buildOutcome({ commits: 2 }, [result('success')])).toEqual({ result: 'built' })
  })

  test('is no-commits, or dirty, saying why', () => {
    expect(buildOutcome({ commits: 0 }, [])).toEqual({ result: 'no-commits', why: 'the agent made no commit' })
    expect(buildOutcome({ commits: 1, preservedWorktreePath: '/w/t' }, [])).toEqual({
      result: 'dirty',
      why: "the agent left changes it didn't commit",
    })
  })

  test("is budget when Claude Code's result says the budget stopped it, though it made commits or the run failed", () => {
    const budget = { result: 'budget', why: 'the budget stopped the agent, after 9 turns at $25.4' }

    expect(buildOutcome({ commits: 1 }, ['{"type":"system"}', result('error_max_budget_usd')])).toEqual(budget)
    expect(buildOutcome({ error: new Error('agent exited 1') }, [result('error_max_budget_usd'), 'not json'])).toEqual(budget)
  })

  test("is unbuildable when the branch it builds on holds what the factory won't build on, saying what", () => {
    expect(buildOutcome({ error: new UnbuildableTree('the branch holds node_modules') }, [])).toEqual({
      result: 'unbuildable',
      why: 'the branch holds node_modules',
    })
  })
})

describe("a failed build's why, when Claude Code's last result is an error", () => {
  const exited = { error: new Error('claude-code exited with code 1:') }
  const whyOf = (transcript: string[]) => {
    const outcome = buildOutcome(exited, transcript)
    return 'why' in outcome ? outcome.why : undefined
  }
  const errorResult = (text: string, extra: Record<string, unknown> = {}) =>
    JSON.stringify({ type: 'result', subtype: 'success', is_error: true, result: text, ...extra })

  test("quotes the result's text, with its API error", () => {
    expect(buildOutcome(exited, [errorResult('API Error: 500 overloaded', { api_error: 'overloaded_error' })])).toEqual({
      result: 'error',
      why: 'the build script failed: API Error: 500 overloaded (overloaded_error); claude-code exited with code 1',
    })
  })

  test('names a usage limit as one, with when it resets', () => {
    const limit = errorResult("You've hit your 5-hour limit · resets 5:30am (UTC)", { api_error: 'usage_limit_reached' })
    expect(buildOutcome(exited, [limit])).toEqual({
      result: 'error',
      why:
        "Claude Code hit a usage limit, so build again after it resets 5:30am (UTC): You've hit your 5-hour limit · " +
        'resets 5:30am (UTC) (usage_limit_reached); claude-code exited with code 1',
    })
  })

  test('reads the last result, as a resumed run writes one per run', () => {
    expect(whyOf([errorResult('first run failed'), result('success')])).toBe('the build script failed: claude-code exited with code 1:')
    expect(whyOf([result('success'), errorResult('second run failed')])).toBe('the build script failed: second run failed; claude-code exited with code 1')
  })

  test("says what it says today when there's no result, or it isn't an error", () => {
    const today = { result: 'error', why: 'the build script failed: claude-code exited with code 1:' }
    expect(buildOutcome(exited, [])).toEqual(today)
    expect(buildOutcome(exited, ['not json', result('success')])).toEqual(today)
  })

  test('names an error result with no text by its subtype, and a reset time not in brackets', () => {
    expect(whyOf([result('error_during_execution')])).toBe('the build script failed: error_during_execution; claude-code exited with code 1')
    expect(whyOf([errorResult('Usage limit reached · resets 9pm', { api_error: 'usage_limit_reached' })])).toMatch(
      /^Claude Code hit a usage limit, so build again after it resets 9pm: /,
    )
  })

  test('gives way to a budget stop', () => {
    expect(buildOutcome(exited, [errorResult('limit'), result('error_max_budget_usd')]).result).toBe('budget')
  })
})

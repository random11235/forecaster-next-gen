import { describe, expect, test } from 'vitest'
import { LEFT_FOR_SCHEDULE, shareFrom, shareOut, TESTED_ON_PULL_REQUESTS, type Plan } from '../../scripts/mutationParts.ts'

/** Stryker's plan for one mutant, as onMutationTestingPlanReady gives it: to run, unless it already has a status. */
function plan(id: number, { isStatic = false, status }: { isStatic?: boolean; status?: string } = {}): Plan {
  return status === undefined
    ? { plan: 'Run', mutant: { id: String(id), static: isStatic } }
    : { plan: 'EarlyResult', mutant: { id: String(id), static: isStatic, status, statusReason: 'Disabled by a comment' } }
}

/** The ids of the plans that still run, and the reason each of the others gives. */
function outcome(plans: Plan[]): { run: string[]; reasons: Record<string, string | undefined> } {
  return {
    run: plans.filter((p) => p.plan === 'Run').map((p) => p.mutant.id),
    reasons: Object.fromEntries(plans.filter((p) => p.plan === 'EarlyResult').map((p) => [p.mutant.id, p.mutant.statusReason])),
  }
}

describe('sharing a run of mutants out across parts', () => {
  test('on a pull request, each part runs every fourth of the non-static mutants and leaves the static ones', () => {
    const plans = [plan(0), plan(1), plan(2, { isStatic: true }), plan(3), plan(4), plan(5)]

    shareOut(plans, { part: 2, of: 4, mode: 'changes' })

    expect(outcome(plans).run).toEqual(['1', '5'])
    expect(outcome(plans).reasons).toMatchObject({ '0': 'Run on part 1 of 4', '2': LEFT_FOR_SCHEDULE, '3': 'Run on part 4 of 4' })
  })

  test('the parts between them run each non-static mutant once', () => {
    const runs = [1, 2, 3, 4].flatMap((part) => {
      const plans = Array.from({ length: 10 }, (_, id) => plan(id, { isStatic: id === 7 }))
      shareOut(plans, { part, of: 4, mode: 'changes' })
      return outcome(plans).run
    })

    expect(runs.sort()).toEqual(['0', '1', '2', '3', '4', '5', '6', '8', '9'])
  })

  test('the scheduled run shares out the static mutants alone, leaving the rest to pull requests', () => {
    const plans = [plan(0, { isStatic: true }), plan(1), plan(2, { isStatic: true }), plan(3, { isStatic: true })]

    shareOut(plans, { part: 1, of: 2, mode: 'static' })

    expect(outcome(plans).run).toEqual(['0', '2'])
    expect(outcome(plans).reasons).toMatchObject({ '1': TESTED_ON_PULL_REQUESTS, '3': 'Run on part 2 of 2' })
  })

  test('a mutant with a status already, as one a comment disables, keeps it', () => {
    const plans = [plan(0, { status: 'Ignored' })]

    shareOut(plans, { part: 2, of: 4, mode: 'changes' })

    expect(plans[0]!.mutant).toMatchObject({ status: 'Ignored', statusReason: 'Disabled by a comment' })
  })
})

describe('a pull request whose tests name source to mutate, static mutants too', () => {
  /** Stryker's plan for a static mutant of a file of the run's folder, on a line counted from 0 as Stryker counts. */
  const staticAt = (id: number, path: string, line: number): Plan => ({
    plan: 'Run',
    mutant: { id: String(id), static: true, fileName: `/home/runner/work/app/${path}`, location: { start: { line } } },
  })

  test("the static mutants of a file named so are shared out like the rest; other files' are still left", () => {
    const plans = [staticAt(0, 'src/cost/setups.ts', 3), staticAt(1, 'src/cost/setups.ts', 8), staticAt(2, 'src/engine/pace.ts', 3), plan(3)]

    shareOut(plans, { part: 2, of: 2, mode: 'changes', staticToo: ['src/cost/setups.ts'] })

    expect(outcome(plans).run).toEqual(['1', '3'])
    expect(outcome(plans).reasons).toEqual({ '0': 'Run on part 1 of 2', '2': LEFT_FOR_SCHEDULE })
  })

  test('named on some lines, only the static mutants that start on them run', () => {
    const plans = [
      staticAt(0, 'src/cost/setups.ts', 8),
      staticAt(2, 'src/cost/setups.ts', 9),
      staticAt(4, 'src/cost/setups.ts', 11),
      staticAt(6, 'src/cost/setups.ts', 12),
    ]

    shareOut(plans, { part: 1, of: 2, mode: 'changes', staticToo: ['src/cost/setups.ts:10-12'] })

    expect(outcome(plans).run).toEqual(['2', '4'])
    expect(outcome(plans).reasons).toEqual({ '0': LEFT_FOR_SCHEDULE, '6': LEFT_FOR_SCHEDULE })
  })

  test('a file whose path only ends like a named one is not it', () => {
    const plans = [staticAt(0, 'src/app/cost/setups.ts', 3), staticAt(2, 'src/cost/setups.tsx', 3)]

    shareOut(plans, { part: 1, of: 2, mode: 'changes', staticToo: ['cost/setups.ts', 'src/cost/setups.ts'] })

    expect(outcome(plans).run).toEqual([])
  })

  test('the part reads the named files from MUTATION_STATIC_TOO, which scripts/mutateDiff.ts sets', () => {
    expect(shareFrom({ MUTATION_PART: '2/4', MUTATION_STATIC_TOO: 'src/cost/setups.ts,src/engine/pace.ts:3-9' })).toEqual({
      part: 2,
      of: 4,
      mode: 'changes',
      staticToo: ['src/cost/setups.ts', 'src/engine/pace.ts:3-9'],
    })
    expect(shareFrom({ MUTATION_PART: '2/4' })).toEqual({ part: 2, of: 4, mode: 'changes', staticToo: [] })
  })
})

describe("sharing out a run that carries results from an earlier one (Stryker's incremental file)", () => {
  /** A plan whose result Stryker took from the part's incremental file: an early result with the status it had. */
  const carried = (id: number, status: string, isStatic = true): Plan => ({ plan: 'EarlyResult', mutant: { id: String(id), static: isStatic, status } })

  test('a carried result of a mutant this part runs stays, and the part does not run it again', () => {
    const plans = [carried(0, 'Killed'), plan(2, { isStatic: true }), carried(4, 'Survived')]

    shareOut(plans, { part: 1, of: 2, mode: 'static' })

    expect(plans.map((p) => [p.plan, p.mutant.status])).toEqual([
      ['EarlyResult', 'Killed'],
      ['Run', undefined],
      ['EarlyResult', 'Survived'],
    ])
  })

  test("a carried result of a mutant that is now another part's, its id moved by a change, is left to that part", () => {
    const plans = [carried(1, 'Killed'), carried(3, 'Survived')]

    shareOut(plans, { part: 1, of: 2, mode: 'static' })

    expect(outcome(plans).reasons).toEqual({ '1': 'Run on part 2 of 2', '3': 'Run on part 2 of 2' })
    expect(plans.map((p) => p.mutant.status)).toEqual(['Ignored', 'Ignored'])
  })

  test('a carried result of a mutant that is no longer static is left to pull requests', () => {
    const plans = [carried(0, 'Killed', false)]

    shareOut(plans, { part: 1, of: 2, mode: 'static' })

    expect(plans[0]!.mutant).toMatchObject({ status: 'Ignored', statusReason: TESTED_ON_PULL_REQUESTS })
  })
})

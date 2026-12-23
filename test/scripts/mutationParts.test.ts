import { describe, expect, test } from 'vitest'
import { LEFT_FOR_SCHEDULE, shareOut, TESTED_ON_PULL_REQUESTS, type Plan } from '../../scripts/mutationParts.ts'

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

// Shares a mutation run out across the machines CI runs it on, its parts (#625), as a Stryker reporter that
// stryker.config.mjs names. Every part instruments the same mutants and runs the same dry run, so each numbers them
// alike and knows which are static. Once Stryker has planned the run, this plugin turns the mutants other parts run
// into results that need no test: Ignored, with a reason naming the part that runs them. scripts/mergeMutationReports.ts
// then makes the parts' reports one.
//
// A static mutant changes code that runs as a module loads, so Stryker runs every test on it, and a few hundred of them
// take about a third of a large pull request's time. A pull request leaves them all for the scheduled run
// (.github/workflows/mutation-static.yml), which runs them alone: all but those of the source a changed test names
// with `// Mutation targets, static too:` (scripts/mutationTargets.ts), which the pull request runs, as the test was
// written to catch them.
//
// Set by CI only: MUTATION_PART (`2/4`, part 2 of 4) and MUTATION_MODE (`static` for the scheduled run; otherwise the
// run is a pull request's). With no MUTATION_PART, as in `npm run test:mutation` on a laptop, one run tests every mutant.
// scripts/mutateDiff.ts sets MUTATION_STATIC_TOO, the `--mutate` patterns named static too, with commas between.
//
// It changes the plans Stryker hands its reporters in place, which Stryker's API types as read only: StrykerJS 10 runs
// the plans it handed out, so a plan made an early result here is reported, not run. A Stryker upgrade could end that;
// mergeMutationReports.ts then finds mutants run on more than one part, and fails.

import { declareFactoryPlugin, PluginKind } from '@stryker-mutator/api/plugin'
import type { MutationTestingPlanReadyEvent } from '@stryker-mutator/api/report'

export const LEFT_FOR_SCHEDULE = 'Static: left for the scheduled run on main'
export const TESTED_ON_PULL_REQUESTS = 'Not static: pull requests test it'
const ON_PART = /^Run on part \d+ of \d+$/

/** A mutant's plan, in the fields of Stryker's MutantTestPlan this reads and writes. */
export type Plan = {
  plan: 'Run' | 'EarlyResult'
  mutant: {
    id: string
    static?: boolean | undefined
    status?: string
    statusReason?: string | undefined
    /** the file's path, absolute or from the run's folder, and where the mutant starts: lines count from 0 */
    fileName?: string
    location?: { start: { line: number } }
  }
}

/**
 * Which of the parts this is, and which mutants the run tests: a pull request's, or the scheduled run's static ones.
 * `staticToo` is the `--mutate` patterns whose static mutants a pull request runs as well.
 */
export type Share = { part: number; of: number; mode: 'changes' | 'static'; staticToo?: string[] }

/** Whether a mutant is of a file, or on the lines of one, that `patterns` (`path` or `path:start-end`) name. */
function named({ fileName, location }: Plan['mutant'], patterns: string[]): boolean {
  if (fileName === undefined) return false
  return patterns.some((pattern) => {
    const [, path = pattern, start, end] = /^(.+):(\d+)-(\d+)$/.exec(pattern) ?? []
    if (fileName !== path && !(path.startsWith('src/') && fileName.endsWith(`/${path}`))) return false
    const line = (location?.start.line ?? -1) + 1
    return start === undefined || (line >= Number(start) && line <= Number(end))
  })
}

/**
 * Leaves to run only the plans this part runs. The mutants the run tests are dealt out by id, in turn, so neighbours,
 * which often run the same tests, go to different parts and each gets about the same work. Dealing by id alone, not
 * by time, keeps every part's choice the same whatever its machine measured, and whatever results it carried over.
 */
export function shareOut(plans: Plan[], { part, of, mode, staticToo = [] }: Share): void {
  for (const plan of plans) {
    // A result Stryker carried from the part's last run (its incremental file, #688) is dealt out like a mutant to
    // run. A change to src/ renumbers the mutants after it, so a carried result can be of a mutant that is now another
    // part's: that part tests it, and keeping it here too would give the merge the mutant twice.
    const carried = plan.plan === 'EarlyResult' && plan.mutant.status !== 'Ignored'
    if (plan.plan !== 'Run' && !carried) continue
    const tested = mode === 'static' ? plan.mutant.static === true : plan.mutant.static !== true || named(plan.mutant, staticToo)
    const runsOn = (Number(plan.mutant.id) % of) + 1
    if (tested && runsOn === part) continue
    const reason = !tested ? (mode === 'static' ? TESTED_ON_PULL_REQUESTS : LEFT_FOR_SCHEDULE) : `Run on part ${runsOn} of ${of}`
    Object.assign(plan, { plan: 'EarlyResult' })
    Object.assign(plan.mutant, { status: 'Ignored', statusReason: reason })
  }
}

/** Whether a mutant's reason says another part runs it. */
export function onAnotherPart(statusReason: string | undefined): boolean {
  return statusReason !== undefined && ON_PART.test(statusReason)
}

/** Whether a mutant's reason says another part, or the other kind of run, tests it: it isn't this report's to give. */
export function testedElsewhere(statusReason: string | undefined): boolean {
  return onAnotherPart(statusReason) || statusReason === TESTED_ON_PULL_REQUESTS
}

/** The share MUTATION_PART and MUTATION_MODE ask for, or undefined when there's one run, not parts. */
export function shareFrom(env: NodeJS.ProcessEnv): Share | undefined {
  const part = /^(\d+)\/(\d+)$/.exec(env.MUTATION_PART ?? '')
  if (!part) return undefined
  const staticToo = (env.MUTATION_STATIC_TOO ?? '').split(',').filter(Boolean)
  return { part: Number(part[1]), of: Number(part[2]), mode: env.MUTATION_MODE === 'static' ? 'static' : 'changes', staticToo }
}

export const strykerPlugins = [
  declareFactoryPlugin(PluginKind.Reporter, 'parts', () => ({
    onMutationTestingPlanReady({ mutantPlans }: MutationTestingPlanReadyEvent) {
      const share = shareFrom(process.env)
      // Stryker's MutantTestPlan, whose fields Plan names, is typed read only: see this file's header
      if (share) shareOut(mutantPlans as unknown as Plan[], share)
    },
  })),
]

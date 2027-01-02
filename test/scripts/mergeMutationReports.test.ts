import { describe, expect, test } from 'vitest'
import { mergeParts, type PartRun } from '../../scripts/mergeMutationReports.ts'
import { LEFT_FOR_SCHEDULE, TESTED_ON_PULL_REQUESTS } from '../../scripts/mutationParts.ts'
import type { MutationReport } from '../../scripts/mutationSummary.ts'

type Mutant = MutationReport['files'][string]['mutants'][number]

/** A mutant of src/engine/pace.ts as a part's Stryker report gives it: one it ran, or one it left, with the reason. */
function mutant(id: number, status: string, statusReason?: string): Mutant {
  const location = { start: { line: 10 + id, column: 5 }, end: { line: 10 + id, column: 9 } }
  return {
    id: String(id),
    mutatorName: 'ConditionalExpression',
    replacement: 'true',
    status,
    location,
    ...(statusReason === undefined ? {} : { statusReason }),
  }
}

/** A part that finished, in `seconds`, with a report of these mutants of one 50-line file. */
function completed(mutants: Mutant[], seconds = 600): PartRun {
  const report = { files: { 'src/engine/pace.ts': { source: 'x\n'.repeat(50), mutants } } }
  return { outcome: 'completed', seconds, minutes: 45, log: 'INFO Done in 10 minutes.', report, targets: ['src/engine/pace.ts:10-19'] }
}

const elsewhere = (id: number, part: number): Mutant => mutant(id, 'Ignored', `Run on part ${part} of 2`)

describe("the one result of a run's parts", () => {
  test('takes each mutant from the part that ran it, giving one score and one list of survivors', () => {
    const { ok, report, summary } = mergeParts(
      [completed([mutant(0, 'Killed'), elsewhere(1, 2), mutant(2, 'Survived')]), completed([elsewhere(0, 1), mutant(1, 'Killed'), elsewhere(2, 1)])],
      'changes',
    )

    expect(ok).toBe(true)
    expect(report?.files['src/engine/pace.ts']?.mutants.map((m) => [m.id, m.status])).toEqual([
      ['0', 'Killed'],
      ['1', 'Killed'],
      ['2', 'Survived'],
    ])
    expect(summary).toContain('**Mutation score:** 66.67%')
    expect(summary).toContain('| `src/engine/pace.ts` | 12 | ConditionalExpression | Survived | `true` |')
  })

  test('lists each part with its time, and counts the static mutants left for the scheduled run once', () => {
    const left = mutant(3, 'Ignored', LEFT_FOR_SCHEDULE)

    const { summary } = mergeParts([completed([mutant(0, 'Killed'), left], 610), completed([elsewhere(0, 1), left], 75)], 'changes')

    expect(summary).toContain('| 1 of 2 | finished | 10:10 |')
    expect(summary).toContain('| 2 of 2 | finished | 1:15 |')
    expect(summary).toContain('**Left for the scheduled run:** 1 static mutant')
  })

  test('fails with no score when a part ran out of time, naming it and its last progress', () => {
    const timedOut: PartRun = {
      outcome: 'timed-out',
      seconds: 2700,
      minutes: 45,
      log: 'Mutation testing 40% 10/25 tested\nMutation testing 52% 13/25 tested\n',
    }

    const { ok, report, summary } = mergeParts([completed([mutant(0, 'Killed'), elsewhere(1, 2)]), timedOut], 'changes')

    expect(ok).toBe(false)
    expect(report).toBeUndefined()
    expect(summary).toContain('Part 2 of 2 ran out of time (45 minutes) before its report. Its last progress: `Mutation testing 52% 13/25 tested`')
    expect(summary).not.toContain('Mutation score')
  })

  test('says a part that ran out of time kept what it tested, when its log says Stryker saved its incremental file', () => {
    const log =
      'Mutation testing 52% 13/25 tested\nINFO MutationTestReportHelper Saved a partial incremental report to "reports/stryker-incremental.json" after an unexpected interrupt.\n'
    const timedOut: PartRun = { outcome: 'timed-out', seconds: 2700, minutes: 45, log }

    const { ok, summary } = mergeParts([completed([mutant(0, 'Killed'), elsewhere(1, 2)]), timedOut], 'static')

    expect(ok).toBe(false)
    expect(summary).toContain('Its last progress: `Mutation testing 52% 13/25 tested` It kept what it tested: its next run carries on from there.')
    expect(summary).not.toContain('Mutation score')
  })

  test('fails with no score when a part is missing, as when its machine stopped before uploading its report', () => {
    const { ok, summary } = mergeParts([completed([mutant(0, 'Killed'), elsewhere(1, 2)]), undefined], 'changes')

    expect(ok).toBe(false)
    expect(summary).toContain('Part 2 of 2 is missing: its job stopped before it uploaded its report.')
  })

  test('fails when a part stopped before its report', () => {
    const failed: PartRun = { outcome: 'failed', seconds: 90, minutes: 45, log: 'ERROR Something went wrong in the initial test run' }

    const { ok, summary } = mergeParts([completed([mutant(0, 'Killed')]), failed], 'changes')

    expect(ok).toBe(false)
    expect(summary).toContain('Part 2 of 2 stopped before its report.')
  })

  test('fails when the parts disagree on who runs a mutant, so one ran twice or not at all', () => {
    const { ok, summary } = mergeParts(
      [completed([mutant(0, 'Killed'), elsewhere(1, 2), mutant(2, 'Killed')]), completed([elsewhere(0, 1), elsewhere(1, 1), mutant(2, 'Survived')])],
      'changes',
    )

    expect(ok).toBe(false)
    expect(summary).toContain('1 mutant ran on no part, and 1 on more than one')
  })

  test('says there is nothing to mutate when the change has no source lines', () => {
    const nothing: PartRun = { outcome: 'completed', seconds: 3, minutes: 45, log: 'No source lines added or changed since origin/main: nothing to mutate.\n' }

    const { ok, summary } = mergeParts([nothing, nothing], 'changes')

    expect(ok).toBe(true)
    expect(summary).toBe('No source lines added or changed since origin/main: nothing to mutate.')
  })

  test('shows the source the changed tests name, from the part that recorded it', () => {
    const declarations = { declared: [{ target: 'src/engine/pace.ts', tests: ['test/engine/pace.test.ts'] }], refused: [] }

    const { summary } = mergeParts(
      [{ ...completed([mutant(0, 'Killed'), elsewhere(1, 2)]), declarations }, completed([elsewhere(0, 1), mutant(1, 'Survived')])],
      'changes',
    )

    expect(summary).toContain('| `src/engine/pace.ts` | `test/engine/pace.test.ts` | 1 | 0 | 1 | 0 | 0 |')
  })

  test('the scheduled run keeps only the static mutants, leaving out those pull requests test', () => {
    const { report, summary } = mergeParts(
      [
        completed([mutant(0, 'Survived'), mutant(1, 'Ignored', TESTED_ON_PULL_REQUESTS)]),
        completed([elsewhere(0, 1), mutant(1, 'Ignored', TESTED_ON_PULL_REQUESTS)]),
      ],
      'static',
    )

    expect(report?.files['src/engine/pace.ts']?.mutants.map((m) => m.id)).toEqual(['0'])
    expect(summary).toContain('**Mutation score:** 0.00% · **Mutants:** 1 · **Survivors:** 1')
    expect(summary).not.toContain('Lines mutated')
  })
})

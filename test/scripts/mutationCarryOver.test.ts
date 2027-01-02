import { describe, expect, test } from 'vitest'
import { carryOver } from '../../scripts/mutationCarryOver.ts'

/** A part's incremental file, as Stryker writes it: its report, of one file with a mutant of each of these statuses. */
function incremental(...statuses: string[]) {
  const mutants = statuses.map((status, id) => ({ id: String(id), status }))
  return { schemaVersion: '1.0', files: { 'src/engine/pace.ts': { source: 'x\n', mutants } }, testFiles: {} }
}

const statuses = (report: ReturnType<typeof incremental>): string[] => report.files['src/engine/pace.ts']!.mutants.map((m) => m.status)

describe("what a part carries over from its last run's incremental file", () => {
  test('everything, when the tests are the ones its results came from', () => {
    const before = incremental('Killed', 'Survived', 'NoCoverage', 'Timeout', 'Ignored')

    const { report, retested } = carryOver(before, { then: 'abc', now: 'abc' })

    expect(report).toEqual(before)
    expect(retested).toBe(0)
  })

  test('not the survivors, when a test changed: a new test may catch one, which Stryker cannot tell of a static mutant', () => {
    const { report, retested } = carryOver(incremental('Killed', 'Survived', 'NoCoverage', 'Timeout', 'Ignored'), { then: 'abc', now: 'abd' })

    expect(statuses(report)).toEqual(['Killed', 'Timeout', 'Ignored'])
    expect(retested).toBe(2)
    expect(report).toMatchObject({ schemaVersion: '1.0', testFiles: {} })
  })

  test('not the survivors, when the file does not say which tests its results came from', () => {
    const { report } = carryOver(incremental('Survived', 'Killed'), { then: undefined, now: 'abc' })

    expect(statuses(report)).toEqual(['Killed'])
  })
})

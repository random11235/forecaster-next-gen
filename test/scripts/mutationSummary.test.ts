import { describe, expect, test } from 'vitest'
import { LEFT_FOR_SCHEDULE } from '../../scripts/mutationParts.ts'
import { mutationSummary, type MutationReport } from '../../scripts/mutationSummary.ts'

type Mutant = MutationReport['files'][string]['mutants'][number]

/** A mutant as Stryker's JSON report gives it, on one line. */
function mutant(line: number, status: Mutant['status'], mutatorName = 'ConditionalExpression', replacement = 'true'): Mutant {
  return { id: String(line), mutatorName, replacement, status, location: { start: { line, column: 5 }, end: { line, column: 9 } } }
}

/** Stryker's JSON report of one file, with `lines` lines of source. */
function reportOf(files: Record<string, { lines: number; mutants: Mutant[] }>): MutationReport {
  return {
    files: Object.fromEntries(Object.entries(files).map(([path, { lines, mutants }]) => [path, { source: 'x\n'.repeat(lines), mutants }])),
  }
}

describe('the summary of a mutation run', () => {
  test('counts the lines mutated, the mutants by status and the survivors per line, and lists each survivor', () => {
    const report = reportOf({
      'src/engine/pace.ts': { lines: 50, mutants: [mutant(10, 'Killed'), mutant(11, 'Survived', 'EqualityOperator', 'a >= b')] },
    })

    const summary = mutationSummary(report, ['src/engine/pace.ts:10-12'])

    expect(summary).toContain('**Lines mutated:** 3 · **Mutants:** 2 · **Survivors:** 1, 0.33 per line mutated')
    expect(summary).toContain('| Killed | 1 |')
    expect(summary).toContain('| Survived | 1 |')
    expect(summary).toContain('| `src/engine/pace.ts` | 11 | EqualityOperator | Survived | `a >= b` |')
  })

  test('a new file, mutated throughout, counts each of its lines as mutated', () => {
    const report = reportOf({
      'src/engine/pace.ts': { lines: 50, mutants: [mutant(10, 'Survived')] },
      'src/engine/cadence.ts': { lines: 20, mutants: [mutant(4, 'Killed')] },
    })

    const summary = mutationSummary(report, ['src/engine/pace.ts:10-14', 'src/engine/cadence.ts'])

    expect(summary).toContain('**Lines mutated:** 25 ·')
  })

  test('a mutant no test ran is a survivor too, listed as having no coverage; one a test caught is not', () => {
    const report = reportOf({
      'src/engine/pace.ts': {
        lines: 50,
        mutants: [mutant(10, 'NoCoverage', 'BlockStatement', '{}'), mutant(11, 'Timeout'), mutant(12, 'Killed'), mutant(13, 'Ignored')],
      },
    })

    const summary = mutationSummary(report, ['src/engine/pace.ts:10-13'])

    expect(summary).toContain('**Survivors:** 1, 0.25 per line mutated')
    expect(summary).toContain('| `src/engine/pace.ts` | 10 | BlockStatement | NoCoverage | `{}` |')
    expect(summary).not.toContain('| `src/engine/pace.ts` | 11 |')
  })

  test('a run every mutant of which was caught says it has no survivors, with no table of them', () => {
    const report = reportOf({ 'src/engine/pace.ts': { lines: 50, mutants: [mutant(10, 'Killed')] } })

    const summary = mutationSummary(report, ['src/engine/pace.ts:10-10'])

    expect(summary).toContain('No survivors.')
    expect(summary).not.toContain('| File |')
  })

  test('a replacement over several lines, or with a | in it, stays on its row of the table', () => {
    const report = reportOf({
      'src/engine/pace.ts': { lines: 50, mutants: [mutant(10, 'Survived', 'LogicalOperator', 'a ||\n  b')] },
    })

    const summary = mutationSummary(report, ['src/engine/pace.ts:10-11'])

    expect(summary).toContain('| `src/engine/pace.ts` | 10 | LogicalOperator | Survived | `a \\|\\| b` |')
  })
})

describe("the summary's section on the source the changed tests name", () => {
  const report = reportOf({
    'src/cost/setups.ts': {
      lines: 50,
      mutants: [
        mutant(12, 'Survived', 'EqualityOperator', 'a >= b'),
        mutant(10, 'Killed'),
        mutant(11, 'Timeout'),
        mutant(13, 'NoCoverage'),
        { ...mutant(2, 'Ignored'), statusReason: LEFT_FOR_SCHEDULE },
      ],
    },
    'src/engine/pace.ts': { lines: 50, mutants: [mutant(20, 'Killed')] },
  })
  const declared = [{ target: 'src/cost/setups.ts', tests: ['test/cost/a.test.ts', 'test/cost/b.test.ts'] }]

  test("counts each named file's mutants by how they ended, with the tests that name it", () => {
    const summary = mutationSummary(report, ['src/cost/setups.ts', 'src/engine/pace.ts:20-20'], { declared, refused: [] })

    expect(summary).toContain('| `src/cost/setups.ts` | `test/cost/a.test.ts`, `test/cost/b.test.ts` | 1 | 1 | 1 | 1 | 1 |')
    expect(summary).not.toContain('| `src/engine/pace.ts` | `')
  })

  test('lists every mutant tested in a named file by line, caught or not, folded under its file', () => {
    const summary = mutationSummary(report, ['src/cost/setups.ts'], { declared, refused: [] })

    expect(summary).toContain('<details><summary><code>src/cost/setups.ts</code>: 2 caught, 2 not</summary>')
    expect(summary).toContain(
      [
        '| 10 | ConditionalExpression | `true` | Killed |',
        '| 11 | ConditionalExpression | `true` | Timeout |',
        '| 12 | EqualityOperator | `a >= b` | Survived |',
        '| 13 | ConditionalExpression | `true` | NoCoverage |',
      ].join('\n'),
    )
    expect(summary).not.toContain('| 2 | ConditionalExpression')
  })

  test("a file named on some lines shows them, as one row with the file's other named lines", () => {
    const lines = [
      { target: 'src/cost/setups.ts:10-11', tests: ['test/cost/a.test.ts'] },
      { target: 'src/cost/setups.ts:13-13', tests: ['test/cost/b.test.ts'] },
    ]

    const summary = mutationSummary(report, ['src/cost/setups.ts:10-11', 'src/cost/setups.ts:13-13'], { declared: lines, refused: [] })

    expect(summary).toContain('| `src/cost/setups.ts` lines 10-11, 13-13 | `test/cost/a.test.ts`, `test/cost/b.test.ts` | 1 |')
  })

  test('marks a file named with its static mutants, which the run tested rather than left', () => {
    const summary = mutationSummary(report, ['src/cost/setups.ts'], { declared: [{ ...declared[0]!, staticToo: true }], refused: [] })

    expect(summary).toContain('| `src/cost/setups.ts`, static too | `test/cost/a.test.ts`')
  })

  test('names each target it refused, with the test that named it', () => {
    const summary = mutationSummary(report, ['src/cost/setups.ts'], { declared, refused: [{ entry: 'src/cost/gone.ts', test: 'test/cost/a.test.ts' }] })

    expect(summary).toContain('**Not mutated:** `src/cost/gone.ts`, which `test/cost/a.test.ts` names')
  })

  test('a run whose changed tests name nothing has no such section', () => {
    expect(mutationSummary(report, ['src/engine/pace.ts:20-20'], { declared: [], refused: [] })).not.toContain('tests name')
    expect(mutationSummary(report, ['src/engine/pace.ts:20-20'])).not.toContain('tests name')
  })
})

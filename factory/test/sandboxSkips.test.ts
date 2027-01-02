import { describe, expect, test } from 'vitest'
import { sandboxSkips, type TestReport } from '../sandboxSkips.ts'

const ROOT = '/home/runner/work/repo/repo'

/** A report as Vitest's JSON reporter writes it, of one file's tests, each `[full name, status]`. */
const report = (tests: [string, string][], file = `${ROOT}/test/tmp.test.ts`): TestReport => ({
  testResults: [{ name: file, assertionResults: tests.map(([fullName, status]) => ({ fullName, status })) }],
})

describe('sandboxSkips(sandbox, runner, root)', () => {
  test('a test skipped in the sandbox that the runner ran fails, named by its file and full name', () => {
    const verdict = sandboxSkips(
      report([
        ['reads /tmp', 'skipped'],
        ['adds', 'passed'],
      ]),
      report([
        ['reads /tmp', 'passed'],
        ['adds', 'passed'],
      ]),
      ROOT,
    )

    expect(verdict.ok).toBe(false)
    expect(verdict.lines).toEqual(['::error::1 test ran on the runner but not in the sandbox:', '  test/tmp.test.ts > reads /tmp (skipped in the sandbox)'])
  })

  test('a test the runner ran that the sandbox never reported fails as missing', () => {
    const verdict = sandboxSkips(report([['adds', 'passed']]), report([['adds', 'passed'], ['only here', 'failed']]), ROOT) // prettier-ignore

    expect(verdict.ok).toBe(false)
    expect(verdict.lines[1]).toBe('  test/tmp.test.ts > only here (missing from the sandbox)')
  })

  test('tests skipped, pending or todo in both, or only on the runner, pass, with the counts', () => {
    const verdict = sandboxSkips(
      report([['a', 'passed'], ['b', 'skipped'], ['c', 'todo'], ['d', 'failed'], ['e', 'passed']]), // prettier-ignore
      report([['a', 'passed'], ['b', 'pending'], ['c', 'todo'], ['d', 'passed'], ['e', 'skipped']]), // prettier-ignore
      ROOT,
    )

    expect(verdict).toEqual({ ok: true, lines: ['The sandbox ran every test the runner ran: 3 ran in the sandbox and 2 on the runner.'] })
  })

  test('the same name in two files is two tests', () => {
    const sandbox = { testResults: [...report([['adds', 'passed']]).testResults, ...report([['adds', 'skipped']], `${ROOT}/test/b.test.ts`).testResults] }
    const runner = { testResults: [...report([['adds', 'passed']]).testResults, ...report([['adds', 'passed']], `${ROOT}/test/b.test.ts`).testResults] }

    expect(sandboxSkips(sandbox, runner, ROOT).lines).toEqual([
      '::error::1 test ran on the runner but not in the sandbox:',
      '  test/b.test.ts > adds (skipped in the sandbox)',
    ])
  })

  test.each([
    ['in the sandbox', report([]), report([['a', 'passed']])],
    ['on the runner', report([['a', 'passed']]), report([['a', 'skipped']])],
  ])('a report with no test run %s fails, as it compares nothing', (where, sandbox, runner) => {
    expect(sandboxSkips(sandbox, runner, ROOT)).toEqual({ ok: false, lines: [`::error::No test ran ${where}, so there is nothing to compare`] })
  })
})

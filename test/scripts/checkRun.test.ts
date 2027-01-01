import { describe, expect, test } from 'vitest'
import { runCheck, type StepRun } from '../../scripts/checkRun.ts'

// What `npm run check:static` and `npm test` print, taken from real runs: npm's header before each script, and
// Vitest's default reporter on a file that fails to load and two failed tests.
const STATIC_PASSED = `
> forecaster@6.8.0 check:static
> npm run typecheck && npm run lint:boundaries && npm run check:migrations && npm run check:changes -- \${CHECK_BASE:-origin/main}


> forecaster@6.8.0 typecheck
> tsc --noEmit


> forecaster@6.8.0 lint:boundaries
> node scripts/lintBoundaries.ts

lint:boundaries: no dependency violations found (744 modules cruised in src, test, scripts, factory).
`

const TYPE_ERROR = `
> forecaster@6.8.0 check:static
> npm run typecheck && npm run lint:boundaries && npm run check:migrations && npm run check:changes -- \${CHECK_BASE:-origin/main}


> forecaster@6.8.0 typecheck
> tsc --noEmit

src/forecast/pace.ts(3,7): error TS2322: Type 'string' is not assignable to type 'number'.
`

const TESTS_FAILED = ` RUN  v5.0.5 /repo

 ❯ test/forecast/load.test.ts (0 test)
 ❯ test/forecast/pace.test.ts (3 tests | 2 failed) 7ms
   ❯ outer (2)
     × fails here 5ms
   × top fail 0ms

⎯⎯⎯⎯⎯⎯ Failed Suites 1 ⎯⎯⎯⎯⎯⎯⎯

 \u001b[31mFAIL\u001b[39m  test/forecast/load.test.ts [ test/forecast/load.test.ts ]
Error: Cannot find module './nonexist.ts' imported from /repo/test/forecast/load.test.ts

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  test/forecast/pace.test.ts > outer > fails here
AssertionError: expected 1 to be 2 // Object.is equality

 FAIL  test/forecast/pace.test.ts > top fail
Error: x

 Test Files  2 failed (2)
      Tests  2 failed | 1 passed (3)
`

/** A step runner giving each step's canned outcome, in the order run, and recording the steps it was asked for. */
function canned(...outcomes: { code: number; output: string }[]): { run: StepRun; ran: string[][] } {
  const ran: string[][] = []
  const run: StepRun = async (args) => {
    ran.push(args)
    const outcome = outcomes[ran.length - 1]
    if (outcome === undefined) throw new Error(`no canned outcome for npm ${args.join(' ')}`)
    return outcome
  }
  return { run, ran }
}

const LOG = '/repo/check.log'

const lastLines = (ending: string, count: number): string => ending.trimEnd().split('\n').slice(-count).join('\n')

describe('npm run check, with what runs each step injected', () => {
  test('passing, runs the static checks and then the tests, exits 0 and names the log', async () => {
    const { run, ran } = canned({ code: 0, output: STATIC_PASSED }, { code: 0, output: ' Test Files  1 passed (1)\n' })

    const { code, ending } = await runCheck(run, LOG)

    expect(ran).toEqual([['run', 'check:static'], ['test']])
    expect(code).toBe(0)
    expect(ending).toBe('npm run check passed. Full log: /repo/check.log\n')
  })

  test('a failed static step ends naming that step and the log, and the tests don’t run', async () => {
    const { run, ran } = canned({ code: 2, output: TYPE_ERROR })

    const { code, ending } = await runCheck(run, LOG)

    expect(ran).toEqual([['run', 'check:static']])
    expect(code).toBe(2)
    expect(lastLines(ending, 2)).toBe('npm run check failed at the static step typecheck.\nFull log: /repo/check.log')
  })

  test('failed tests end naming each failed file or test, once, and the log', async () => {
    const { run } = canned({ code: 0, output: STATIC_PASSED }, { code: 1, output: TESTS_FAILED + TESTS_FAILED })

    const { code, ending } = await runCheck(run, LOG)

    expect(code).toBe(1)
    expect(ending).toBe(
      [
        'npm run check failed: 3 failed in npm test:',
        '  test/forecast/load.test.ts [ test/forecast/load.test.ts ]',
        '  test/forecast/pace.test.ts > outer > fails here',
        '  test/forecast/pace.test.ts > top fail',
        'Full log: /repo/check.log',
        '',
      ].join('\n'),
    )
  })

  test('failed tests with none named in the output end saying so and naming the log', async () => {
    const { run } = canned({ code: 0, output: STATIC_PASSED }, { code: 1, output: 'Error: Vitest exited early\n' })

    const { code, ending } = await runCheck(run, LOG)

    expect(code).toBe(1)
    expect(ending).toBe('npm run check failed in npm test, naming no failed test: read the log.\nFull log: /repo/check.log\n')
  })
})

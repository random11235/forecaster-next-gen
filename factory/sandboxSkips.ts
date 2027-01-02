// What the scheduled check of the default branch in the factory's sandbox (#670, .github/workflows/factory-smoke.yml's
// `check` job) makes of the tests' two runs, one in bwrap and one on the plain runner, each as Vitest's JSON reporter
// wrote it: a test the runner ran that the sandbox skipped, or never reported, is a test CI runs and a build's check
// doesn't, which is how #661's test parked #645 and #479. factory/sandboxSkipsRun.ts does the I/O.

/** The part of Vitest's JSON report this reads: each test file, by its absolute path, and its tests. */
export interface TestReport {
  testResults: { name: string; assertionResults: { fullName: string; status: string }[] }[]
}

/** Whether the sandbox ran every test the runner ran, and what to print: on a failure, each such test on its own line. */
export interface Verdict {
  ok: boolean
  lines: string[]
}

/** The statuses of a test that ran; every other (`skipped`, `pending`, `todo`) is one that didn't. */
const RAN = new Set(['passed', 'failed'])

/** Each test's status, keyed by its file, relative to `root`, and its full name. */
function statuses(report: TestReport, root: string): Map<string, string> {
  const prefix = root.endsWith('/') ? root : `${root}/`
  return new Map(
    report.testResults.flatMap(({ name, assertionResults }) => {
      const file = name.startsWith(prefix) ? name.slice(prefix.length) : name
      return assertionResults.map(({ fullName, status }) => [`${file} > ${fullName}`, status] as const)
    }),
  )
}

/**
 * Compares the tests' run in the sandbox with their run on the runner, both from the checkout at `root`: not ok if
 * the runner ran a test the sandbox skipped or left out, or if either ran none.
 */
export function sandboxSkips(sandbox: TestReport, runner: TestReport, root: string): Verdict {
  const inSandbox = statuses(sandbox, root)
  const onRunner = [...statuses(runner, root)].filter(([, status]) => RAN.has(status))
  const ranInSandbox = [...inSandbox.values()].filter((status) => RAN.has(status)).length
  const none = ranInSandbox === 0 ? 'in the sandbox' : onRunner.length === 0 ? 'on the runner' : undefined
  if (none) return { ok: false, lines: [`::error::No test ran ${none}, so there is nothing to compare`] }

  const lost = onRunner.flatMap(([test]) => {
    const status = inSandbox.get(test)
    if (status !== undefined && RAN.has(status)) return []
    return [`  ${test} (${status === undefined ? 'missing from' : `${status} in`} the sandbox)`]
  })
  if (lost.length === 0) {
    return { ok: true, lines: [`The sandbox ran every test the runner ran: ${ranInSandbox} ran in the sandbox and ${onRunner.length} on the runner.`] }
  }
  return { ok: false, lines: [`::error::${lost.length} ${lost.length === 1 ? 'test' : 'tests'} ran on the runner but not in the sandbox:`, ...lost.sort()] }
}

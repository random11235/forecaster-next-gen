// What `npm run check` runs, and the lines it ends on: `check:static`, then, if that passed, the tests, and then what
// failed, if anything did, and where the full log is, so the last few lines say what failed (#676). scripts/check.ts
// runs the steps and keeps the log; this holds the logic, tested with a step runner giving canned output.

/** Runs `npm <args>`, returning its exit code and everything it printed. */
export type StepRun = (args: string[]) => Promise<{ code: number; output: string }>

// the colours a terminal's output carries
export const ANSI = /\u001b\[[0-9;]*m/g

/** The script npm last started in `output`: npm prints `> <package>@<version> <script>` before each. */
function lastScript(output: string): string | undefined {
  const headers = [...output.replace(ANSI, '').matchAll(/^> \S+@\S+ (\S+)$/gm)]
  return headers.at(-1)?.[1]
}

/** Each failed test, or test file that failed to run, Vitest's default reporter names in `output`, once, in order. */
function failedTests(output: string): string[] {
  const failed = [...output.replace(ANSI, '').matchAll(/^ *FAIL +(.+?) *$/gm)].map(([, name = '']) => name)
  return [...new Set(failed)]
}

/**
 * Runs `check:static` and then, if it passed, the tests, each through `run`, returning the exit code `npm run check`
 * ends with and the lines it ends its output on: what failed, if anything, and that the full log is at `logPath`.
 */
export async function runCheck(run: StepRun, logPath: string): Promise<{ code: number; ending: string }> {
  const end = (code: number, verdict: string[]) => ({ code, ending: [...verdict, `Full log: ${logPath}`, ''].join('\n') })

  const statics = await run(['run', 'check:static'])
  if (statics.code !== 0) {
    const step = lastScript(statics.output) ?? 'check:static'
    return end(statics.code, [`npm run check failed at the static step ${step}.`])
  }

  const tests = await run(['test'])
  if (tests.code === 0) return { code: 0, ending: `npm run check passed. Full log: ${logPath}\n` }
  const failed = failedTests(tests.output)
  if (failed.length === 0) return end(tests.code, ['npm run check failed in npm test, naming no failed test: read the log.'])
  return end(tests.code, [`npm run check failed: ${failed.length} failed in npm test:`, ...failed.map((name) => `  ${name}`)])
}

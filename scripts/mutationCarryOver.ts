// What a part of the scheduled static-mutants run carries over from its last run (#688): Stryker's incremental file,
// which .github/actions/mutation-part restores from the cache before the run and saves after it, cut off or not.
// Stryker reuses a result from the file when the mutant's code is unchanged and, for a survivor, no test that covers it
// was added. It can't tell that of a static mutant, whose code runs as a module loads, under no one test: a test
// written to catch a survivor would leave it reported as surviving. So when any test changed since the file's results,
// this takes the survivors out of the file, and Stryker tests them again.
//
// `node scripts/mutationCarryOver.ts <incremental file> <tests file>`, before Stryker: the tests file, cached beside
// the incremental file, holds the fingerprint of the tests its results came from.

import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

/** The fields of Stryker's incremental file, a report in its JSON schema, this reads. */
type Incremental = { files: Record<string, { mutants: { status: string }[] }> }

/**
 * The incremental file's report as the next run should read it, and how many survivors it will test again: none when
 * the tests' fingerprint `now` is the one the results came from, `then`; otherwise every survivor (Survived, or
 * NoCoverage), as a file with no fingerprint has too.
 */
export function carryOver<R extends Incremental>(report: R, tests: { then: string | undefined; now: string }): { report: R; retested: number } {
  if (tests.then === tests.now) return { report, retested: 0 }
  let retested = 0
  const files = Object.entries(report.files).map(([path, file]) => {
    const mutants = file.mutants.filter((m) => m.status !== 'Survived' && m.status !== 'NoCoverage')
    retested += file.mutants.length - mutants.length
    return [path, { ...file, mutants }]
  })
  return { report: { ...report, files: Object.fromEntries(files) }, retested }
}

if (import.meta.main) {
  const [incrementalFile = 'reports/stryker-incremental.json', testsFile = 'reports/stryker-incremental.tests'] = process.argv.slice(2)
  // every tracked file the tests are made of, by git's hash of each: the tests, their helpers and fixtures, and Vitest's configs
  const listed = execFileSync('git', ['ls-files', '-s', '--', 'test', 'vitest.config.ts', 'vitest.stryker.config.ts'], { encoding: 'utf8' })
  const now = createHash('sha256').update(listed).digest('hex')
  if (existsSync(incrementalFile)) {
    const then = existsSync(testsFile) ? readFileSync(testsFile, 'utf8').trim() : undefined
    const { report, retested } = carryOver(JSON.parse(readFileSync(incrementalFile, 'utf8')) as Incremental, { then, now })
    if (then !== now) writeFileSync(incrementalFile, JSON.stringify(report))
    console.log(
      then === now
        ? 'The tests are unchanged since the carried results.'
        : `A test changed since the carried results: ${retested} survivor(s) will be tested again.`,
    )
  } else {
    console.log('No results carried over: every mutant will be tested.')
  }
  writeFileSync(testsFile, `${now}\n`)
}

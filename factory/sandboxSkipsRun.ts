// The last step of factory-smoke.yml's `check` job (#670): `node factory/sandboxSkipsRun.ts <sandbox.json>
// <runner.json>` reads the two reports Vitest's JSON reporter wrote, of the tests in bwrap and on the plain runner, and
// fails, naming each test, if the runner ran one the sandbox didn't (factory/sandboxSkips.ts). Run from the checkout.
import { readFileSync } from 'node:fs'
import { sandboxSkips, type TestReport } from './sandboxSkips.ts'

const [sandbox, runner] = process.argv.slice(2).map((path) => JSON.parse(readFileSync(path, 'utf8')) as TestReport)
if (!sandbox || !runner) throw new Error('usage: node factory/sandboxSkipsRun.ts <sandbox.json> <runner.json>')

const { ok, lines } = sandboxSkips(sandbox, runner, process.cwd())
console.log(lines.join('\n'))
process.exitCode = ok ? 0 : 1

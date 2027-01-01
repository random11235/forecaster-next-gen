// `npm run check`, which the pre-push hook runs: `check:static`, then the tests (scripts/checkRun.ts), their output
// shown as it comes and kept, without colours, in check.log at the repo's root (git-ignored), and ending on what failed
// and the log's path, so an agent that cut the output short reads the log rather than running the check again.
import { spawn } from 'node:child_process'
import { appendFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ANSI, runCheck, type StepRun } from './checkRun.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const logPath = join(root, 'check.log')
writeFileSync(logPath, '')
const log = (text: string): void => appendFileSync(logPath, text.replace(ANSI, ''))

// the steps' output goes through a pipe, so it keeps its colours only if asked to, where a terminal shows it
const env = process.stdout.isTTY && process.env.FORCE_COLOR === undefined ? { ...process.env, FORCE_COLOR: '1' } : process.env

const run: StepRun = (args) =>
  new Promise((resolve, reject) => {
    const step = spawn('npm', args, { cwd: root, env, stdio: ['inherit', 'pipe', 'pipe'] })
    let output = ''
    // decoded as a stream, so a character split between two chunks stays whole
    step.stdout.setEncoding('utf8')
    step.stderr.setEncoding('utf8')
    const tee = (to: NodeJS.WriteStream) => (text: string) => {
      to.write(text)
      log(text)
      output += text
    }
    step.stdout.on('data', tee(process.stdout))
    step.stderr.on('data', tee(process.stderr))
    step.on('error', reject)
    step.on('close', (code) => resolve({ code: code ?? 1, output }))
  })

const { code, ending } = await runCheck(run, logPath)
log(`\n${ending}`)
// on stdout, as the tests' summary is, so `npm run check | tail` ends on it
process.stdout.write(`\n${ending}`)
process.exitCode = code

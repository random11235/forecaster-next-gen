// Triage's agent (#365), run by .github/workflows/factory.yml's `triage` job once bwrap's probe has passed. It runs from
// the runner's checkout of the default branch, and triages in TREE, the workflow's clone of it, which
// factory/factoryTree.ts readies: it puts the batch file (factory/triageBatch.ts) in TREE, untracked, and runs Claude
// Code in Sandcastle's bwrap() sandbox on the list job's prompt. The sandbox holds no GitHub token, only the OAuth one.
// The agent writes the plan into its worktree, which Sandcastle keeps, as the untracked batch file leaves it changed;
// out here, beyond the agent's reach, the plan goes to OUT_DIR/plan.json as it is. This job doesn't check it: the
// apply job does, with the factory's own code (factory/triageCheck.ts), so no say-so from this job, where the agent
// ran, is what lets a write through. An agent that fails, or writes no plan file, fails the step.
//
// Inputs are environment variables: CLAUDE_CODE_OAUTH_TOKEN, TREE, BATCH_DIR (the list job's `batch.json` and
// `prompt.md`), OUT_DIR, and LOG_DIR, where the agent's stream-json (`transcript.jsonl`), Sandcastle's log and the
// plan go.

import { appendFileSync, copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { factoryConfig } from './factoryConfig.ts'
import { factoryAgent, runInSandbox } from './factorySandcastle.ts'
import { prepareTree } from './factoryTree.ts'
import { TRIAGE_FILES } from './triageBatch.ts'

const config = factoryConfig()

const env = (name: string): string => {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set`)
  return value
}

const tree = env('TREE')
const outDir = env('OUT_DIR')
const logDir = env('LOG_DIR')
mkdirSync(outDir, { recursive: true })
mkdirSync(logDir, { recursive: true })
const transcript = join(logDir, 'transcript.jsonl')
const sandcastleLog = join(logDir, 'sandcastle.log')

/** Hands on the plan the agent wrote, read only from a plain file, as a link could point the runner at its own files. */
function handOn(worktree: string): boolean {
  const path = join(worktree, TRIAGE_FILES.plan)
  if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) return false
  copyFileSync(path, join(outDir, 'plan.json'))
  copyFileSync(path, join(logDir, 'plan.json')) // so a refused plan can be read with the run's logs
  return true
}

const batchFile = join(env('BATCH_DIR'), 'batch.json')
mkdirSync(join(tree, dirname(TRIAGE_FILES.batch)), { recursive: true })
copyFileSync(batchFile, join(tree, TRIAGE_FILES.batch))
const setup = prepareTree(process.cwd(), tree, config.installCommand)

try {
  const ran = await runInSandbox({
    name: 'triage',
    cwd: tree,
    prompt: readFileSync(join(env('BATCH_DIR'), 'prompt.md'), 'utf8'),
    agent: factoryAgent(config.triageModel, { oauthToken: env('CLAUDE_CODE_OAUTH_TOKEN'), maxBudgetUsd: config.triageBudgetUsd }),
    ...setup,
    copyToWorktree: [...setup.copyToWorktree, dirname(TRIAGE_FILES.batch)],
    copyToWorktreeMs: 600_000,
    idleTimeoutSeconds: 900,
    logPath: sandcastleLog,
    onLine: (line) => appendFileSync(transcript, `${line}\n`),
  })
  if (!handOn(ran.preservedWorktreePath ?? tree)) {
    console.log(`::error::the agent wrote no plan to ${TRIAGE_FILES.plan}`)
    process.exitCode = 1
  }
} catch (error: unknown) {
  console.error(error)
  console.log('::error::the triage agent failed, so there is no plan')
  process.exitCode = 1
}

if (existsSync(sandcastleLog)) {
  console.log('::group::Sandcastle log')
  console.log(readFileSync(sandcastleLog, 'utf8'))
  console.log('::endgroup::')
}

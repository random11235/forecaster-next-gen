// Triage's agent (#365), run by .github/workflows/factory.yml's `triage` job once bwrap's probe has passed. It runs from
// the runner's checkout of the default branch, and triages in TREE, the workflow's clone of it, which
// factory/factoryTree.ts readies: it puts the batch file (factory/triageBatch.ts) in TREE, untracked, and runs Claude
// Code in Sandcastle's bwrap() sandbox on the list job's prompt. The sandbox holds no GitHub token, only the OAuth one.
// The agent writes the plan into its worktree, which Sandcastle keeps, as the untracked batch file leaves it changed;
// out here, beyond the agent's reach, the plan is checked (factory/triagePlan.ts) and, if accepted, its writes go to
// OUT_DIR/steps.json as the apply job's steps (factory/triageApply.ts). A refused plan writes no steps, names its
// reasons, and fails the step, so the apply job writes nothing.
//
// Inputs are environment variables: CLAUDE_CODE_OAUTH_TOKEN, TREE, BATCH_DIR (the list job's `batch.json` and
// `prompt.md`), OUT_DIR, and LOG_DIR, where the agent's stream-json (`transcript.jsonl`) and Sandcastle's log go.

import { appendFileSync, copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { factoryConfig } from './factoryConfig.ts'
import { factoryAgent, runInSandbox } from './factorySandcastle.ts'
import { prepareTree } from './factoryTree.ts'
import { applySteps } from './triageApply.ts'
import { TRIAGE_FILES, type TriageBatch } from './triageBatch.ts'
import { checkPlan } from './triagePlan.ts'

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

/** The plan the agent wrote, read only from a plain file: a link could point the runner at its own files. */
function planIn(worktree: string): unknown {
  const path = join(worktree, TRIAGE_FILES.plan)
  if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) return undefined
  copyFileSync(path, join(logDir, 'plan.json')) // so a refused plan can be read with the run's logs
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return undefined
  }
}

const batchFile = join(env('BATCH_DIR'), 'batch.json')
const batch = (JSON.parse(readFileSync(batchFile, 'utf8')) as TriageBatch).issues.map(({ number }) => number)
mkdirSync(join(tree, dirname(TRIAGE_FILES.batch)), { recursive: true })
copyFileSync(batchFile, join(tree, TRIAGE_FILES.batch))
const setup = prepareTree(process.cwd(), tree, config.installCommand)

let plan: unknown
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
  plan = planIn(ran.preservedWorktreePath ?? tree)
} catch (error: unknown) {
  console.error(error)
  console.log('::error::the triage agent failed, so there is no plan')
  process.exitCode = 1
}

if (process.exitCode !== 1) {
  const checked =
    plan === undefined ? { accepted: false as const, reasons: [`the agent wrote no JSON plan to ${TRIAGE_FILES.plan}`] } : checkPlan(batch, plan, config)
  if (checked.accepted) {
    writeFileSync(join(outDir, 'steps.json'), JSON.stringify(applySteps(checked.writes, config), null, 2))
    console.log(`The plan for #${batch.join(', #')} is accepted.`)
  } else {
    for (const reason of checked.reasons) console.log(`::error::the plan is refused: ${reason}`)
    process.exitCode = 1
  }
}
if (existsSync(sandcastleLog)) {
  console.log('::group::Sandcastle log')
  console.log(readFileSync(sandcastleLog, 'utf8'))
  console.log('::endgroup::')
}

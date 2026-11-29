// Triage's plan check, in the apply job (#363, #365; ADR 0006), which runs this from a sparse checkout of factory/ at
// the workflow's own commit, never from anything the agent's job made: so the check that stands between the agent's
// plan and any write is the factory's code, whatever the agent's job did. It installs nothing, as the modules it runs
// import only each other. PLAN is the plan the agent wrote, as the agent's job uploaded it, and ISSUES the batch, the
// list job's issue numbers, oldest first. An accepted plan's writes go to OUT_DIR/steps.json as the apply job's steps
// (factory/triageApply.ts); a refused plan, or none, writes no steps, names its reasons, writes `refused=true` to the
// step's outputs, so the park job can tell a refusal from a failure before the check, and fails, so nothing is
// written.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { factoryConfig } from './factoryConfig.ts'
import { applySteps } from './triageApply.ts'
import { checkPlan, type Checked } from './triagePlan.ts'

const env = (name: string): string => {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set`)
  return value
}

const config = factoryConfig()
const batch = env('ISSUES').split(/\s+/).filter(Boolean).map(Number)
const planFile = env('PLAN')

const read = (): unknown => {
  try {
    return JSON.parse(readFileSync(planFile, 'utf8'))
  } catch {
    return undefined
  }
}
const plan = existsSync(planFile) ? read() : undefined
const checked: Checked = plan === undefined ? { accepted: false, reasons: ['the agent wrote no JSON plan'] } : checkPlan(batch, plan, config)

if (checked.accepted) {
  const outDir = env('OUT_DIR')
  mkdirSync(outDir, { recursive: true })
  writeFileSync(join(outDir, 'steps.json'), JSON.stringify(applySteps(checked.writes, config), null, 2))
  console.log(`The plan for #${batch.join(', #')} is accepted.`)
} else {
  for (const reason of checked.reasons) console.log(`::error::the plan is refused: ${reason}`)
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'refused=true\n')
  process.exitCode = 1
}

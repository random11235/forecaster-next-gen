// What the gate makes of the issue a run names (factory/factoryGate.ts), run by .github/workflows/factory.yml's gate.
// ISSUE_JSON is what `gh api graphql` gave for the issue, PULLS_JSON what `gh pr list --json number,headRefName` gave
// for the repo's open PRs, EVENT the run's event, and HOP how many runs chained before this one (0, or unset, for a
// label's); it logs a skipped issue's notice and writes `kind` or `say` to the step's outputs.

import { appendFileSync, readFileSync } from 'node:fs'
import { factoryConfig } from './factoryConfig.ts'
import { admissionOutputs, admit, type IssueResponse, type OpenPull, type Trigger } from './factoryGate.ts'

const read = (name: string): unknown => {
  const path = process.env[name]
  if (!path) throw new Error(`${name} is not set`)
  return JSON.parse(readFileSync(path, 'utf8'))
}
const hop = Number(process.env.HOP || 0)
if (!Number.isInteger(hop) || hop < 0) throw new Error('HOP is not a count of runs')
const trigger: Trigger = process.env.EVENT === 'workflow_dispatch' ? { event: 'workflow_dispatch', hop } : { event: 'labeled' }
const admission = admit(read('ISSUE_JSON') as IssueResponse, read('PULLS_JSON') as OpenPull[], trigger, factoryConfig())
if (admission.kind === 'skip') console.log(`::notice::${admission.notice}`)
const outputs = admissionOutputs(admission)
console.log(outputs)
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, outputs)

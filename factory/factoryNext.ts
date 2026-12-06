// The gate's outputs for the issue it admitted (factory/factoryFrontier.ts), run by .github/workflows/factory.yml's
// gate. KIND is what factory/factoryAdmit.ts made of the issue (spec or ticket), ISSUE its number and RUN_ID the run's,
// which names a ticket's branch. For a spec, SPEC_JSON is what `gh api graphql` gave for its sub-issues and HOP how
// many runs chained before this one (0, or unset, for a run its label started). It writes `go`, `ticket`, `branch`,
// `spec` and `tickets`, or `propose`, or `say`, to the step's outputs.

import { appendFileSync, readFileSync } from 'node:fs'
import { factoryConfig } from './factoryConfig.ts'
import { gateOutputs, nextStep, subIssuesOf, type GateChoice, type SubIssuesResponse } from './factoryFrontier.ts'

const issue = Number(process.env.ISSUE)
if (!Number.isInteger(issue) || issue <= 0) throw new Error('ISSUE is not an issue number')

const pickOf = (kind: string | undefined): GateChoice => {
  if (kind === 'ticket') {
    const runId = process.env.RUN_ID
    if (!runId || !/^\d+$/.test(runId)) throw new Error('RUN_ID is not a run id')
    return { kind: 'ticket', ticket: issue, runId }
  }
  if (kind !== 'spec') throw new Error(`KIND is ${kind ?? 'unset'}, not spec or ticket`)
  const path = process.env.SPEC_JSON
  if (!path) throw new Error('SPEC_JSON is not set')
  const hop = Number(process.env.HOP || 0)
  if (!Number.isInteger(hop) || hop < 0) throw new Error('HOP is not a count of runs')
  const subIssues = subIssuesOf(JSON.parse(readFileSync(path, 'utf8')) as SubIssuesResponse)
  return { kind: 'spec', spec: issue, next: nextStep(issue, subIssues, hop, factoryConfig()) }
}

const outputs = gateOutputs(pickOf(process.env.KIND))
console.log(outputs)
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, outputs)

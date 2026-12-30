// What the build job of .github/workflows/factory.yml hands on once the agent step has ended (#693), run after it
// however it ended: the step may fail, or be stopped by its timeout, after the agent's commits are in the branch.
// RESULT is the `result` factory/factoryBuild.ts recorded and AGENT the step's outcome; TREE is the workflow's clone,
// BRANCH the ticket's branch in it and BUILT_ON the commit it started from. It writes `to` (factory/factoryOutcome.ts's
// Handover) and `commits`, how many the branch gained, to the step's outputs. It only counts commits: it runs nothing
// from TREE.

import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { handover } from './factoryOutcome.ts'

const env = (name: string): string => {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set`)
  return value
}

const range = `${env('BUILT_ON')}..refs/heads/${env('BRANCH')}`
const commits = Number(execFileSync('git', ['-C', env('TREE'), 'rev-list', '--count', range], { encoding: 'utf8' }))
const to = handover(process.env.RESULT ?? '', commits)
if (to === 'publish' && process.env.AGENT === 'failure') {
  console.log(`::warning::The agent's step failed or timed out after the build had finished: its ${commits} commit(s) go on to be checked and published.`)
}
if (to === 'keep') {
  console.log(
    `::warning::The agent's step was stopped after ${commits} commit(s) were merged into ${env('BRANCH')} but before the build recorded its result: ` +
      "they are kept in the run's ticket artifact, neither checked nor published.",
  )
}
const outputs = `to=${to}\ncommits=${commits}\n`
console.log(outputs)
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, outputs)

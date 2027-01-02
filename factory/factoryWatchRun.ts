// What .github/workflows/factory-watch.yml's steps run (factory/factoryWatch.ts decides; this reads and writes files).
// DIR is the folder its steps hand each other files in: runs.json and issues.json are `gh api --paginate --slurp`'s
// pages of the repo's recent runs, and of the issues github-actions opened that changed since the sweep's start.
//
// `node factory/factoryWatchRun.ts ask` writes DIR/ask, a line for each thing the workflow then fetches into DIR:
// `alert <n>`, an alert whose comments go to comments-<n>.json (pages), and `run <id>`, a cancelled run whose jobs go
// to jobs-<id>.json (one page: its `total_count` is all that's read).
// `node factory/factoryWatchRun.ts plan` reads those, with MARK, OWNER and REPO_URL, and writes `kind` (none, open or
// comment), and `issue` or `title` with it, to the step's outputs, and the text to post to DIR/body.md.

import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Authored } from './factoryTrust.ts'
import { alertIssues, alertPlan, cancelledRuns, type AlertIssue, type Run } from './factoryWatch.ts'

const env = (name: string): string => {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set`)
  return value
}
const json = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T
const output = (line: string) => {
  console.log(line)
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${line}\n`)
}

const dir = env('DIR')
const runs = json<{ workflow_runs: Run[] }[]>(join(dir, 'runs.json')).flatMap((page) => page.workflow_runs)
const issues = alertIssues(json<AlertIssue[][]>(join(dir, 'issues.json')).flat())
const cancelled = cancelledRuns(runs)

if (process.argv[2] === 'ask') {
  const lines = [...issues.map(({ number }) => `alert ${number}`), ...cancelled.map((id) => `run ${id}`)]
  writeFileSync(join(dir, 'ask'), lines.map((line) => `${line}\n`).join(''))
  console.log(`${issues.length} alerts and ${cancelled.length} cancelled runs to read`)
} else if (process.argv[2] === 'plan') {
  const alerts = issues.map((issue) => ({ issue, comments: json<Authored[][]>(join(dir, `comments-${issue.number}.json`)).flat() }))
  const counted = cancelled.filter((id) => existsSync(join(dir, `jobs-${id}.json`)))
  const jobs = Object.fromEntries(counted.map((id) => [id, json<{ total_count: number }>(join(dir, `jobs-${id}.json`)).total_count]))
  const plan = alertPlan({ runs, jobs, alerts, mark: env('MARK'), owner: env('OWNER'), repoUrl: env('REPO_URL') })
  output(`kind=${plan.kind}`)
  if (plan.kind === 'open') output(`title=${plan.title}`)
  if (plan.kind === 'comment') output(`issue=${plan.issue}`)
  if (plan.kind !== 'none') {
    writeFileSync(join(dir, 'body.md'), plan.body)
    console.log(plan.body)
  }
} else {
  throw new Error('say `ask` or `plan`')
}

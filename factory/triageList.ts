// What triage's list job does (#365), run by .github/workflows/factory.yml with a read-only token. OPEN_JSON is the
// repo's open issues, and its PRs, as `gh api --paginate --slurp repos/<o>/<r>/issues` gives them.
// `node factory/triageList.ts batch` writes `issues`, the open issues carrying the triage label, oldest first and
// space-separated, to the step's outputs (factory/triageBatch.ts). `node factory/triageList.ts prompt` reads, besides,
// COMMENTS_DIR/<n>.json, each one's comments as `gh api --paginate --slurp` gives them, and writes to OUT_DIR the batch
// file, `batch.json`, and the agent's prompt, `prompt.md`, which names the files where factory/triageRun.ts puts them.

import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { factoryConfig } from './factoryConfig.ts'
import type { Authored } from './factoryTrust.ts'
import { batchNumbers, TRIAGE_FILES, triageBatch, type OpenIssue } from './triageBatch.ts'

const env = (name: string): string => {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set`)
  return value
}
const pages = <T>(path: string): T[] => (JSON.parse(readFileSync(path, 'utf8')) as T[][]).flat()

const config = factoryConfig()
const open = pages<OpenIssue>(env('OPEN_JSON'))
const numbers = batchNumbers(open, config)

if (process.argv[2] === 'batch') {
  const line = `issues=${numbers.join(' ')}`
  console.log(line)
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${line}\n`)
} else if (process.argv[2] === 'prompt') {
  const issues = open
    .filter((issue) => numbers.includes(issue.number))
    .map((issue) => ({ issue, comments: pages<Authored>(join(env('COMMENTS_DIR'), `${issue.number}.json`)) }))
  const { batch, prompt } = triageBatch(issues, config, TRIAGE_FILES, open)
  const outDir = env('OUT_DIR')
  mkdirSync(outDir, { recursive: true })
  writeFileSync(join(outDir, 'batch.json'), batch)
  writeFileSync(join(outDir, 'prompt.md'), prompt)
} else {
  throw new Error('say `batch` or `prompt`')
}

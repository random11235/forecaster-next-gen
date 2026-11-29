// What triage's list job does (#365), run by .github/workflows/factory.yml with a read-only token. OPEN_JSON is the
// repo's open issues, and its PRs, as `gh api --paginate --slurp repos/<o>/<r>/issues` gives them.
// `node factory/triageList.ts labelled` prints the open issues carrying the triage label, oldest first and
// space-separated. `node factory/triageList.ts labellers` reads, besides, EVENTS_DIR/<n>.json, each one's events as
// `gh api --paginate --slurp` gives them, and EDITS_DIR/<n>.json, its last body edit as `gh api graphql` gives it, and
// prints who last added the label to each and who edited it since, once each. `node factory/triageList.ts batch`
// reads, besides, ROLES_JSON, each of those logins' `role_name`, and writes `issues`, the labelled issues someone with
// the triage role or above vouched for and no one else edited since, to the step's outputs (factory/triageBatch.ts).
// `node factory/triageList.ts prompt` reads ISSUES, that batch, and COMMENTS_DIR/<n>.json, each one's comments as
// `gh api --paginate --slurp` gives them, and writes to OUT_DIR the batch file, `batch.json`, and the agent's prompt,
// `prompt.md`, which names the files where factory/triageRun.ts puts them.

import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { factoryConfig } from './factoryConfig.ts'
import type { Authored } from './factoryTrust.ts'
import {
  batchNumbers,
  editorsSince,
  labelledNumbers,
  labeller,
  TRIAGE_FILES,
  triageBatch,
  type BodyEdit,
  type IssueEvent,
  type OpenIssue,
} from './triageBatch.ts'

const env = (name: string): string => {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set`)
  return value
}
const pages = <T>(path: string): T[] => (JSON.parse(readFileSync(path, 'utf8')) as T[][]).flat()

const config = factoryConfig()
const open = pages<OpenIssue>(env('OPEN_JSON'))
const labelled = labelledNumbers(open, config)
const events = () => new Map(labelled.map((number) => [number, pages<IssueEvent>(join(env('EVENTS_DIR'), `${number}.json`))] as const))
const edits = () => new Map(labelled.map((number) => [number, JSON.parse(readFileSync(join(env('EDITS_DIR'), `${number}.json`), 'utf8')) as BodyEdit] as const))

const mode = process.argv[2]
if (mode === 'labelled') {
  console.log(labelled.join(' '))
} else if (mode === 'labellers') {
  const [allEvents, allEdits] = [events(), edits()]
  const logins = labelled.flatMap((number) => {
    const issueEvents = allEvents.get(number) ?? []
    const edit = allEdits.get(number) ?? { lastEditedAt: null, editor: null }
    return [labeller(issueEvents, config), ...editorsSince(issueEvents, edit, config)].filter((login) => typeof login === 'string')
  })
  console.log([...new Set(logins)].join(' '))
} else if (mode === 'batch') {
  const roles = new Map(Object.entries(JSON.parse(readFileSync(env('ROLES_JSON'), 'utf8')) as Record<string, string>))
  const numbers = batchNumbers(open, config, events(), edits(), roles)
  for (const number of labelled.filter((each) => !numbers.includes(each))) {
    console.log(
      `::notice::#${number} carries ${config.triageLabel}, but whoever added it last, or edited its title or body since, has no triage role or above, so it isn't triaged.`,
    )
  }
  const line = `issues=${numbers.join(' ')}`
  console.log(line)
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${line}\n`)
} else if (mode === 'prompt') {
  const numbers = env('ISSUES').split(/\s+/).filter(Boolean).map(Number)
  const issues = open
    .filter((issue) => numbers.includes(issue.number))
    .map((issue) => ({ issue, comments: pages<Authored>(join(env('COMMENTS_DIR'), `${issue.number}.json`)) }))
  const { batch, prompt } = triageBatch(issues, config, TRIAGE_FILES, open)
  const outDir = env('OUT_DIR')
  mkdirSync(outDir, { recursive: true })
  writeFileSync(join(outDir, 'batch.json'), batch)
  writeFileSync(join(outDir, 'prompt.md'), prompt)
} else {
  throw new Error('say `labelled`, `labellers`, `batch` or `prompt`')
}

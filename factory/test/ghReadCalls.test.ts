import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const workflow = readFileSync(new URL('../../.github/workflows/factory.yml', import.meta.url), 'utf8')

/** One call of `gh` in a step's script: its job, and its text, from `gh` or `"$GH_READ"` to the end of its command. */
interface Call {
  job: string
  wrapped: boolean
  text: string
}

/** Each job of the workflow, by name, as its lines. */
const jobs = (): [string, string[]][] => {
  const lines = workflow.split('\n')
  const starts = lines.flatMap((line, at) => (/^ {2}[a-z-]+:$/.test(line) && at > lines.indexOf('jobs:') ? [at] : []))
  return starts.map((start, i) => [lines[start]!.trim().slice(0, -1), lines.slice(start, starts[i + 1])])
}

/** The scripts of a job's `run:`s, a block's or one line's, without their comment lines. */
const scripts = (lines: string[]): string[] =>
  lines.flatMap((line, at) => {
    const run = /^( +)run: (.*)$/.exec(line)
    if (!run) return []
    if (run[2] !== '|') return [run[2]!]
    const indent = run[1]!.length
    const end = lines.findIndex((each, i) => i > at && each.trim() !== '' && each.search(/\S/) <= indent)
    const body = lines.slice(at + 1, end === -1 ? undefined : end).filter((each) => !each.trim().startsWith('#'))
    return [body.join('\n')]
  })

/**
 * Every call of gh in the workflow's scripts, each with the rest of its command: its line, the lines a trailing `\`
 * joins to it, and a GraphQL document quoted over lines.
 */
const calls = (): Call[] =>
  jobs().flatMap(([job, lines]) =>
    scripts(lines).flatMap((script) =>
      [...script.matchAll(/(?<=^|[\s(`|;&!])(gh|"\$GH_READ") /gm)].map((match) => {
        let rest = script.slice(match.index)
        const line = /^.*?(?:\\\n.*?)*(?<!\\)$/m.exec(rest)?.[0] ?? rest
        const query = /query='[^']*'/.exec(rest)
        rest = query && query.index < line.length ? rest.slice(0, query.index + query[0].length) : line
        return { job, wrapped: match[1] !== 'gh', text: rest.replace(/^\S+ /, '') }
      }),
    ),
  )

/**
 * Whether a call only reads: a `gh api` GET (no method but GET, no fields, no input), a GraphQL query (no mutation),
 * `gh pr view`, `gh pr list`, `gh issue view`, or `gh run download`, which writes only to the runner's disk.
 */
const reads = ({ text }: Call): boolean => {
  if (/^api graphql /.test(text)) return !/\bmutation\b/.test(text)
  if (/^api /.test(text)) return !/\s(-X|--method)\s+(?!GET\b)|\s--input\s|\s(-[fF]|--field|--raw-field)\s/.test(text)
  return /^(pr view|pr list|issue view|run download) /.test(text)
}

test('the scan finds the workflow’s calls of gh, reads and writes', () => {
  const all = calls()
  const has = (pattern: RegExp) => all.some(({ text }) => pattern.test(text))

  expect(has(/^api graphql .*query='\n/s)).toBe(true)
  expect(has(/^issue comment /)).toBe(true)
  expect(has(/^api -X DELETE /)).toBe(true)
  expect(all.filter(reads).length).toBeGreaterThan(30)
})

// One 502 on a read failed the ask job (#479): every read rides out a transient error through factory/ghRead.sh
test('every read of GitHub in the factory workflow goes through the retrying wrapper', () => {
  const bare = calls().filter((call) => !call.wrapped && reads(call))

  expect(bare.map(({ job, text }) => `${job}: gh ${text.split('\n')[0]}`)).toEqual([])
})

// Retrying a write could make it twice
test('no write goes through the retrying wrapper', () => {
  const writes = calls().filter((call) => call.wrapped && !reads(call))

  expect(writes.map(({ job, text }) => `${job}: ${text.split('\n')[0]}`)).toEqual([])
})

test('the wrapper is checked out, unconditionally, before any step of a job calls it', () => {
  expect(workflow).toMatch(/^ {2}GH_READ: \$\{\{ github\.workspace \}\}\/factory\/ghRead\.sh$/m)
  const callers = jobs().filter(([, lines]) => lines.some((line) => line.includes('"$GH_READ"')))
  expect(callers.length).toBeGreaterThan(10)
  for (const [job, lines] of callers) {
    const call = lines.findIndex((line) => line.includes('"$GH_READ"'))
    const checkout = lines.findIndex((line) => /^ {6}- uses: actions\/checkout@/.test(line))
    expect([job, checkout !== -1 && checkout < call]).toEqual([job, true])
  }
})

// A 404 is "not a collaborator", which the wrapper doesn't retry, and the check branches on the call's own status
test('the collaborator-permission checks read through the wrapper, and branch on its status', () => {
  const checks = calls().filter(({ text }) => text.includes('/collaborators/'))

  expect(checks.map(({ job }) => job)).toEqual(['gate', 'triage-list', 'triage-list'])
  for (const { wrapped } of checks) expect(wrapped).toBe(true)
  expect(workflow).toContain('if ! permission=$("$GH_READ" api "repos/$REPO/collaborators/$SENDER/permission" --jq .permission); then')
  expect(workflow).toContain('if ! role=$("$GH_READ" api "repos/$REPO/collaborators/$SENDER/permission" --jq .role_name); then')
  expect(workflow).toContain('if role=$("$GH_READ" api "repos/$REPO/collaborators/$login/permission" --jq .role_name); then')
})

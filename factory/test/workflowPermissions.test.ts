import { readdirSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const DIR = new URL('../../.github/workflows/', import.meta.url)
const WORKFLOWS = readdirSync(DIR).filter((name) => /\.ya?ml$/.test(name))

/**
 * One `permissions:` of a workflow: its indent (0 for the workflow's own) and its grants, `scope: access`, `read-all` or
 * `write-all`, or the raw text of one this test can't read.
 */
type Permissions = { indent: number; at: number; grants: string[] }

/**
 * Every `permissions:` in a workflow, read with its comments stripped, written as a block, a one-line flow map or one
 * word. Anything else (an anchor, an alias, a flow map over lines) comes back as a grant of its raw text.
 */
const permissionsIn = (name: string): Permissions[] => {
  const lines = readFileSync(new URL(name, DIR), 'utf8')
    .split('\n')
    .map((line) => line.replace(/(^|\s)#.*$/, '').trimEnd())
  const unquote = (text: string) => text.trim().replace(/^(['"])(.*)\1$/, '$2')
  const grant = (entry: string) => {
    const [scope, access, ...rest] = entry.split(':').map(unquote)
    return access === undefined || rest.length ? entry.trim() : `${scope}: ${access}`
  }
  return lines.flatMap((line, at) => {
    const key = /^( *)['"]?permissions['"]?\s*:\s*(.*)$/.exec(line)
    if (!key) return []
    const indent = key[1]!.length
    const inline = key[2]!.trim()
    if (inline) {
      const map = /^\{(.*)\}$/.exec(inline)
      const entries = map ? map[1]!.split(',').filter((entry) => entry.trim()) : [inline]
      return [{ indent, at, grants: entries.map(grant) }]
    }
    const end = lines.findIndex((each, i) => i > at && each.trim() !== '' && each.search(/\S/) <= indent)
    const block = lines.slice(at + 1, end === -1 ? undefined : end).filter((each) => each.trim())
    return [{ indent, at, grants: block.map(grant) }]
  })
}

/** A grant this test can read: anything else fails it, rather than passing unread. */
const readable = (grant: string) => /^(read-all|write-all|[a-z-]+: (read|write|none))$/.test(grant)

/** Whether a grant lets the token write to any scope. */
const writesAny = (grant: string) => grant === 'write-all' || grant.endsWith(': write')

/** Whether a grant lets the token write to issues. */
const writesIssues = (grant: string) => grant === 'write-all' || grant === 'issues: write'

// isActionsBot (factory/factoryTrust.ts) takes a github-actions comment as the factory's only while no other workflow's
// token may write to issues: but the factory's watch, which writes its own alert issue alone (factory/factoryWatch.ts)
test('every workflow caps its own token at read, and only the factory and its watch grant a job issues: write', () => {
  for (const name of WORKFLOWS) {
    const all = permissionsIn(name)
    expect([name, all.flatMap(({ grants }) => grants).filter((grant) => !readable(grant))]).toEqual([name, []])
    const own = all.filter(({ indent }) => indent === 0)
    expect([name, own.length]).toEqual([name, 1])
    expect([name, own[0]!.grants.filter(writesAny)]).toEqual([name, []])
  }
  const granting = WORKFLOWS.filter((name) => permissionsIn(name).some(({ grants }) => grants.some(writesIssues)))
  expect(granting).toEqual(['factory-watch.yml', 'factory.yml'])
  expect(permissionsIn('factory-watch.yml').map(({ grants }) => grants)).toEqual([['contents: read'], ['contents: read', 'actions: read', 'issues: write']])
})

/** The grants of a job's own `permissions:` in factory.yml, sorted, or undefined if it sets none. */
const factoryJob = (job: string): string[] | undefined => {
  const lines = readFileSync(new URL('factory.yml', DIR), 'utf8').split('\n')
  const start = lines.findIndex((line) => line.replace(/\s#.*$/, '') === `  ${job}:`)
  const next = lines.findIndex((line, at) => at > start && /^ {2}[a-z-]+:/.test(line))
  const end = next === -1 ? lines.length : next
  return permissionsIn('factory.yml')
    .find(({ indent, at }) => indent === 4 && at > start && at < end)
    ?.grants.slice()
    .sort()
}

// The jobs that run on a spec's PR, which a merged PR's event starts with write access, run only the default branch's
// code: their grants are pinned, so widening one is a change to review here
test("the jobs that open and close a spec's PR to the default branch hold only the grants they need", () => {
  expect(factoryJob('propose')).toEqual(['contents: read', 'issues: read', 'pull-requests: read'])
  expect(factoryJob('close')).toEqual(['actions: write', 'contents: write', 'issues: write'])
})

// The review of a whole spec runs agents on spec/<n>, which earlier agents wrote: its job may write nothing, the one
// secret it holds is the agents' token, in the one step that runs them, and nothing of spec/<n> runs outside the sandbox
test("the whole-spec review's job can write nothing, and holds no token but the agents', where they run", () => {
  expect(factoryJob('review')).toEqual(['contents: read', 'issues: read', 'pull-requests: read'])
  const review = factoryJobText('review')
  const steps = review.split(/\n {6}- /).slice(1)
  const withSecret = steps.filter((step) => step.includes('secrets.'))

  expect(review).not.toContain('secrets.FACTORY_TOKEN')
  expect(withSecret.map((step) => /^name: (.*)$/m.exec(step)?.[1])).toEqual([
    "Review the spec's branch in the sandbox",
    'Scrub the token from the logs and the section',
  ])
  expect(steps.find((step) => step.includes('factorySpecReviewRun.ts'))).toMatch(/\n {8}run: node factory\/factorySpecReviewRun\.ts$/m)
  expect(review).toContain('git clone --quiet --no-checkout -c core.hooksPath=/dev/null')
  expect(review).not.toMatch(/-C "\$tree" (?!rev-parse|rev-list|checkout|diff|log)/)
})

// A failed or skipped review never stops the spec's PR: propose runs whatever came of it, and takes the section only
// as the file the review job scrubbed, before the script that reads it
test("propose opens the spec's PR however the review ended, and reads only the section the review job scrubbed", () => {
  const propose = factoryJobText('propose')

  expect(propose).toContain("    needs: [gate, review]\n    if: always() && needs.gate.outputs.propose == 'true'\n")
  expect(propose).toMatch(/uses: actions\/download-artifact@\S+\n {8}if: needs\.review\.outputs\.section != ''\n {8}continue-on-error: true/)
  expect(propose).toContain('if [ -n "$DIGEST" ] && echo "$DIGEST  $section" | sha256sum -c --quiet; then export REVIEW_MD="$section"\n')
  expect(propose.indexOf('sha256sum -c')).toBeLessThan(propose.indexOf('node factory/factorySpecOpen.ts'))
})

// Triage (#365) reads every open issue the triage label names, so its agent's job may write nothing: the list job only
// reads, and the jobs that write to issues run no agent and nothing it wrote. Apply also starts each ready-for-agent
// issue's build (#366), with a dispatch, the one event its GITHUB_TOKEN may start a workflow with
test("triage's agent runs in a job that can write nothing, and the jobs around it write only to issues, and start builds", () => {
  expect(factoryJob('triage-list')).toEqual(['contents: read', 'issues: read'])
  expect(factoryJob('triage')).toEqual(['contents: read'])
  for (const job of ['triage-start', 'triage-park']) expect([job, factoryJob(job)]).toEqual([job, ['issues: write']])
  expect(factoryJob('triage-apply')).toEqual(['actions: write', 'contents: read', 'issues: write'])
})

// Recording a build's usage (#465) posts on the ticket, so it holds issues: write, which build's job, running the
// agent, never may; it reads the transcript only once it matches the digest build gave, as `check` ran the agent's code
test('the record job writes only to issues, and reads only the transcript build wrote', () => {
  expect(factoryJob('record')).toEqual(['contents: read', 'issues: write'])
  expect(factoryJob('build')).toBeUndefined()
  const record = factoryJobText('record')
  expect(record).toContain('needs.build.outputs.transcript')
  expect(record.indexOf('sha256sum -c')).toBeGreaterThan(-1)
  expect(record.indexOf('sha256sum -c')).toBeLessThan(record.indexOf('node factory/factoryRecord.ts'))
})

/** A job of factory.yml as text, from its key to the next job's. */
const factoryJobText = (job: string): string => {
  const lines = readFileSync(new URL('factory.yml', DIR), 'utf8').split('\n')
  const start = lines.indexOf(`  ${job}:`)
  const end = lines.findIndex((line, at) => at > start && /^ {2}[a-z-]+:/.test(line))
  return lines.slice(start, end === -1 ? undefined : end).join('\n')
}

// Apply checks the agent's plan itself, by the factory's own code at the workflow's commit, never the agent's job's
// say-so: its one checkout is factory/ alone, at github.sha, keeps no credentials, and installs nothing
test("triage's apply job checks the plan with the factory's code at the workflow's commit, and runs nothing else", () => {
  const apply = factoryJobText('triage-apply')
  const checkouts = [...apply.matchAll(/uses: actions\/checkout@\S+\n((?: {8}.*\n)*)/g)].map(([, block]) => block)

  expect(checkouts).toHaveLength(1)
  expect(checkouts[0]).toContain('ref: ${{ github.sha }}')
  expect(checkouts[0]).toMatch(/sparse-checkout: factory\n/)
  expect(checkouts[0]).toContain('persist-credentials: false')
  expect(apply).toContain('node factory/triageCheck.ts')
  expect(apply).not.toMatch(/INSTALL_COMMAND|npm |sha256sum/)
  expect(factoryJobText('triage')).not.toContain('digest')
})

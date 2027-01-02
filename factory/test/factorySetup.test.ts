import { readdirSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { applySteps } from '../triageApply.ts'
import { VOUCHING_ROLES } from '../triageBatch.ts'
import type { Write } from '../triagePlan.ts'
import { DEFAULTS, workflowEnv } from './workflowConfig.ts'

const DIR = new URL('../../.github/workflows/', import.meta.url)

/** One job of a workflow's text, from its key to the next job's. */
const job = (workflow: string, name: string): string => {
  const lines = workflow.split('\n')
  const start = lines.indexOf(`  ${name}:`)
  const end = lines.findIndex((line, at) => at > start && /^ {2}[a-z-]+:/.test(line))
  return lines.slice(start, end === -1 ? undefined : end).join('\n')
}

// The factory installs Node and runs npm ci itself, so a change to CI's shared setup can't change what the factory runs
test("no factory workflow uses CI's setup action", () => {
  const factory = readdirSync(DIR).filter((name) => name.startsWith('factory'))
  const using = factory.filter((name) => /uses:\s*\.\/\.github\/actions\/setup\b/.test(readFileSync(new URL(name, DIR), 'utf8')))

  expect(factory).toContain('factory.yml')
  expect(using).toEqual([])
})

// A job's `if` and `timeout-minutes`, and the concurrency group, can't read the workflow's env, so they repeat its value
test('the values a job sets where it cannot read the config are the config’s', () => {
  const env = workflowEnv()
  const read = (name: string) => readFileSync(new URL(name, DIR), 'utf8')
  const all = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((match) => match.slice(1))
  const factory = read('factory.yml')

  const timeouts = all(factory, /^ {4}timeout-minutes: (\d+) # ([A-Z_]+)$/gm)
  expect(timeouts.map(([, name]) => name)).toEqual(['REVIEW_MINUTES', 'JOB_MINUTES', 'CHECK_MINUTES', 'ASK_MINUTES', 'TRIAGE_MINUTES'])
  for (const [minutes, name] of timeouts) expect(minutes).toBe(env[name ?? ''])
  const labels = all(factory, /github\.event\.label\.name == '([^']*)'/g).flat()
  expect(labels.filter((label) => label !== env.TRIAGE_LABEL)).toEqual(Array(3).fill(env.TRIGGER_LABEL))
  expect(labels.filter((label) => label === env.TRIAGE_LABEL)).toHaveLength(2) // triage-list's `if`, and the concurrency group
  const mentions = [factory, read('factory-relay.yml')].flatMap((text) => all(text, /contains\(github\.event\.comment\.body, '([^']*)'\)/g).flat())
  expect(mentions).toEqual(Array(2).fill(env.MENTION))
})

// A step's timeout-minutes can read env, but a job's can't, and GitHub's expressions do no arithmetic: so each step
// that runs an agent reads its own config value, which leaves the job time to upload the logs once the agent stops
// On spec #489 a build passed the factory's check and then failed CI's, which also measures coverage.
test("the check the factory runs on a build's commits covers what CI's check job fails a PR on", () => {
  const ci = readFileSync(new URL('ci.yml', DIR), 'utf8')
  const check = workflowEnv().CHECK_COMMAND ?? ''

  expect(check.split(' && ')).toEqual(['npm run check:ci', 'npm run coverage:folders'])
  for (const script of ['check:ci', 'coverage:folders']) expect(ci).toMatch(new RegExp(`npm run (--silent )?${script}\\b`))
})

test("triage's agent step reads its timeout from the config, leaving the job 15 minutes", () => {
  const env = workflowEnv()
  const factory = readFileSync(new URL('factory.yml', DIR), 'utf8')

  expect(factory).toContain('        timeout-minutes: ${{ fromJSON(env.TRIAGE_AGENT_MINUTES) }}')
  expect(Number(env.TRIAGE_AGENT_MINUTES)).toBeGreaterThan(0)
  expect(Number(env.TRIAGE_AGENT_MINUTES)).toBeLessThanOrEqual(Number(env.TRIAGE_MINUTES) - 15)
})

test("the whole-spec review's agent step reads its timeout from the config, leaving the job 15 minutes", () => {
  const env = workflowEnv()
  const factory = readFileSync(new URL('factory.yml', DIR), 'utf8')

  expect(job(factory, 'review')).toContain('        timeout-minutes: ${{ fromJSON(env.REVIEW_AGENT_MINUTES) }}')
  expect(Number(env.REVIEW_AGENT_MINUTES)).toBeGreaterThan(0)
  expect(Number(env.REVIEW_AGENT_MINUTES)).toBeLessThanOrEqual(Number(env.REVIEW_MINUTES) - 15)
})

// Every comment triage makes opens with /triage's AI disclaimer, the config's, after the factory's hidden mark: the plan
// check's (factory/triagePlan.ts) and the run link's and the park's, which the jobs write themselves
test("triage's own comments open with the factory's mark and /triage's AI disclaimer, the config's", () => {
  const env = workflowEnv()
  const factory = readFileSync(new URL('factory.yml', DIR), 'utf8')
  const skill = readFileSync(new URL('../../.claude/skills/triage/SKILL.md', import.meta.url), 'utf8')

  expect(skill).toContain(`\n${env.TRIAGE_DISCLAIMER}\n`)
  for (const name of ['triage-start', 'triage-park']) {
    const text = job(factory, name)
    const bodies = text.match(/--body /g) ?? []
    const disclaimed = text.match(/--body "\$MARK\n[ \t]*\n[ \t]*\$TRIAGE_DISCLAIMER\n[ \t]*\n/g) ?? []
    expect([name, bodies.length]).toEqual([name, 1])
    expect([name, disclaimed.length]).toEqual([name, bodies.length])
  }
})

// triage-list's first step checks, before any checkout, whoever added the label, in the shell; the batch checks whoever
// last added it to each issue (factory/triageBatch.ts): one set of roles for both
test("triage's check of whoever added the label takes the roles the batch's vouching takes", () => {
  const list = job(readFileSync(new URL('factory.yml', DIR), 'utf8'), 'triage-list')
  const cases = [...list.matchAll(/^ {12}([a-z |]+)\) /gm)].map(([, roles]) =>
    (roles ?? '')
      .split('|')
      .map((role) => role.trim())
      .sort(),
  )

  expect(cases).toEqual([[...VOUCHING_ROLES].sort()])
})

// Apply can fail before its check runs (its checkout, Node or the plan's download), so park says a plan was refused only
// when the check itself said so: factory/triageCheck.ts writes `refused=true` to its step's outputs
test("triage's park says the plan was refused only when apply's check step said so", () => {
  const factory = readFileSync(new URL('factory.yml', DIR), 'utf8')
  const check = readFileSync(new URL('../triageCheck.ts', import.meta.url), 'utf8')
  const park = job(factory, 'triage-park')

  expect(check).toContain("appendFileSync(process.env.GITHUB_OUTPUT, 'refused=true\\n')")
  expect(job(factory, 'triage-apply')).toContain('      refused: ${{ steps.check.outputs.refused }}')
  expect(park).toContain('REFUSED: ${{ needs.triage-apply.outputs.refused }}')
  const refusedReasons = park.split('\n').filter((line) => line.includes('was refused'))
  expect(refusedReasons).toHaveLength(1)
  expect(refusedReasons[0]).toContain('[ "$REFUSED" = true ]')
})

// GitHub shares no env between workflows, so the smoke test repeats the factory's Node, install and check, which it
// sets up as the build does
test('the smoke test installs the Node and runs the install and check commands the config sets', () => {
  const env = workflowEnv()
  const smoke = readFileSync(new URL('factory-smoke.yml', DIR), 'utf8')

  expect(workflowEnv('factory-smoke.yml')).toMatchObject({ NODE_MAJOR: env.NODE_MAJOR, INSTALL_COMMAND: env.INSTALL_COMMAND, CHECK_COMMAND: env.CHECK_COMMAND })
  expect(smoke).toContain('node-version: ${{ env.NODE_MAJOR }}')
  expect(smoke).toContain('run: $INSTALL_COMMAND')
})

// The comments, park reasons and step names name a label through its config: only a job's `if` and the concurrency
// group, which can't read env, repeat one, as the test above pins
test('factory.yml names a label outside its config only where it cannot read the config', () => {
  const env = workflowEnv()
  const code = readFileSync(new URL('factory.yml', DIR), 'utf8')
    .split('\n')
    .filter((line) => !/^\s*#/.test(line) && !/^ {2}[A-Z_]+_LABEL: /.test(line))
    .map((line) =>
      line
        .replace(/ # [^$`'"]*$/, '')
        .replace(/github\.event\.label\.name == '[^']*'/g, '')
        .replace(/cancel-in-progress/g, ''),
    )
  const named = [env.TRIGGER_LABEL, env.IN_PROGRESS_LABEL, env.TRIAGE_LABEL, `\`${env.PARKED_LABEL}\``, `'${env.PARKED_LABEL}'`, `"${env.PARKED_LABEL}"`]

  expect(code.filter((line) => named.some((label) => line.includes(label ?? '')))).toEqual([])
})

// triage-apply runs factory/triageApply.ts's steps as data, one shell case for each kind: a kind it lacks would fail
// the job, and parking would follow, at the first such step of a real run
test("triage's apply job makes each kind of step triage writes, and the park job tells a build that didn't start", () => {
  const writes: Write[] = [
    { kind: 'comment', issue: 1, body: 'a' },
    { kind: 'labels', issue: 1, category: 'bug', state: 'ready-for-agent' },
    { kind: 'dispatch', issue: 1 },
    { kind: 'comment', issue: 2, body: 'b' },
    { kind: 'labels', issue: 2, category: 'bug', state: 'wontfix' },
    { kind: 'close-as-duplicate', issue: 2, of: 1 },
  ]
  const kinds = [...new Set(applySteps(writes, DEFAULTS).map(({ kind }) => kind))].sort()
  const factory = readFileSync(new URL('factory.yml', DIR), 'utf8')
  const cases = [...job(factory, 'triage-apply').matchAll(/^ {14}([a-z]+)\)/gm)].map(([, kind]) => kind).sort()

  expect(cases).toEqual(kinds)
  expect(job(factory, 'triage-apply')).toContain('undispatched: ${{ steps.done.outputs.undispatched }}')
  expect(job(factory, 'triage-park')).toContain('UNDISPATCHED: ${{ needs.triage-apply.outputs.undispatched }}')
})

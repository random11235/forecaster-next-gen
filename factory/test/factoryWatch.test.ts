import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import type { Authored } from '../factoryTrust.ts'
import { ALERT_MARK, alertIssues, alertPlan, cancelledRuns, MAX_LISTED, WATCHED, type Alert, type AlertIssue, type Run } from '../factoryWatch.ts'
import { workflowEnv } from './workflowConfig.ts'

const MARK = '<!-- forecaster-factory -->'
const REPO_URL = 'https://github.com/acme/forecaster'
const BOT = { login: 'github-actions[bot]', type: 'Bot' } as const
const STRANGER = { login: 'mallory', type: 'User' } as const

const run = (id: number, conclusion: string | null, over: Partial<Run> = {}): Run => ({
  id,
  run_attempt: 1,
  path: '.github/workflows/factory.yml',
  event: 'pull_request_target',
  status: conclusion === null ? 'in_progress' : 'completed',
  conclusion,
  created_at: `2026-12-21T04:${String(id).padStart(2, '0')}:21Z`,
  ...over,
})
const issue = (number: number, over: Partial<AlertIssue> = {}): AlertIssue => ({
  number,
  state: 'open',
  body: `${MARK}\n${ALERT_MARK}\nearlier runs`,
  user: BOT,
  author_association: 'NONE',
  ...over,
})
const comment = (body: string, user: Authored['user'] = BOT): Authored => ({ body, user, author_association: 'NONE' })
const link = (id: number, attempt = 1) => `${REPO_URL}/actions/runs/${id}/attempts/${attempt}`
const plan = (runs: Run[], alerts: Alert[] = [], jobs: Record<number, number> = {}) =>
  alertPlan({ runs, jobs, alerts, mark: MARK, owner: 'acme', repoUrl: REPO_URL })

describe('what the watch tells the owner of the factory’s runs', () => {
  test('a run that failed, timed out, never started or was cancelled mid-job opens one alert naming each', () => {
    const runs = [
      run(4, 'cancelled', { event: 'issues' }),
      run(3, 'timed_out', { path: '.github/workflows/factory-smoke.yml', event: 'workflow_dispatch' }),
      run(2, 'failure', { path: '.github/workflows/factory-relay.yml', event: 'pull_request_review_comment', run_attempt: 2 }),
      run(1, 'startup_failure'),
    ]

    const made = plan(runs, [], { 4: 3 })

    expect(made).toMatchObject({ kind: 'open', title: 'Factory runs that ended as neither success nor skipped' })
    expect(made.kind === 'open' && made.body.split('\n').filter((line) => line.startsWith('- '))).toEqual([
      `- Factory, \`pull_request_target\`, \`startup_failure\`: ${link(1)} (2026-12-21 04:01 UTC)`,
      `- Factory relay, \`pull_request_review_comment\`, \`failure\`: ${link(2, 2)} (2026-12-21 04:02 UTC)`,
      `- Factory smoke test, \`workflow_dispatch\`, \`timed_out\`: ${link(3)} (2026-12-21 04:03 UTC)`,
      `- Factory, \`issues\`, \`cancelled\`: ${link(4)} (2026-12-21 04:04 UTC)`,
    ])
    expect(made.kind === 'open' && made.body.startsWith(`${MARK}\n${ALERT_MARK}\n@acme: 4 factory runs ended`)).toBe(true)
  })

  test('a success, a skip, a run still going, another workflow’s failure and a run cancelled before any job say nothing', () => {
    const runs = [run(1, 'success'), run(2, 'skipped'), run(3, null), run(4, 'failure', { path: '.github/workflows/ci.yml' }), run(5, 'cancelled')]

    expect(plan(runs, [], { 5: 0 })).toEqual({ kind: 'none' })
    expect(cancelledRuns(runs)).toEqual([5])
  })

  test('a cancelled run whose jobs could not be counted is told, rather than taken as one that only waited', () => {
    expect(plan([run(1, 'cancelled')])).toMatchObject({ kind: 'open' })
  })

  test('later failures join the open alert as one comment, leaving out each run it already names', () => {
    const open = { issue: issue(7, { body: `${MARK}\n${ALERT_MARK}\n- ${link(1)} (then)` }), comments: [comment(`${MARK}\n- ${link(2)}`)] }

    const made = plan([run(4, 'failure'), run(3, 'startup_failure'), run(2, 'failure'), run(1, 'failure')], [open])

    expect(made).toMatchObject({ kind: 'comment', issue: 7 })
    expect(made.kind === 'comment' && made.body.startsWith(`${MARK}\n2 more factory runs ended`)).toBe(true)
    expect(made.kind === 'comment' && made.body.match(/runs\/\d+/g)).toEqual(['runs/3', 'runs/4'])
    expect(plan([run(2, 'failure'), run(1, 'failure')], [open])).toEqual({ kind: 'none' })
  })

  test('a run’s second attempt that fails is told though its first was', () => {
    const open = { issue: issue(7, { body: `${ALERT_MARK}\n- ${link(1)}` }), comments: [] }

    expect(plan([run(1, 'failure', { run_attempt: 2 })], [open])).toMatchObject({ kind: 'comment', issue: 7 })
  })

  test('a closed alert keeps its runs told, and a run after it opens a new alert', () => {
    const closed = { issue: issue(7, { state: 'closed', body: `${ALERT_MARK}\n- ${link(1)}` }), comments: [] }

    expect(plan([run(1, 'failure')], [closed])).toEqual({ kind: 'none' })
    expect(plan([run(2, 'failure'), run(1, 'failure')], [closed])).toMatchObject({ kind: 'open' })
  })

  test('only github-actions’ issue carrying the alert mark is an alert, and only its comments name runs told', () => {
    const issues = [issue(1), issue(2, { user: STRANGER }), issue(3, { body: 'no mark' }), issue(4, { pull_request: {} }), issue(5, { body: null })]
    const open = { issue: issue(1), comments: [comment(`- ${link(1)}`, STRANGER)] }

    expect(alertIssues(issues).map(({ number }) => number)).toEqual([1])
    expect(plan([run(1, 'failure')], [open])).toMatchObject({ kind: 'comment', issue: 1 })
  })

  test('one alert lists the oldest runs up to its cap and says how many wait for the next', () => {
    const runs = Array.from({ length: MAX_LISTED + 3 }, (_, at) =>
      run(at + 1, 'failure', { created_at: `2026-12-21T04:00:${String(at % 60).padStart(2, '0')}Z` }),
    )

    const made = plan(runs)

    expect(made.kind === 'open' && made.body.split('\n').filter((line) => line.startsWith('- '))).toHaveLength(MAX_LISTED)
    expect(made.kind === 'open' && made.body).toContain('3 more follow in the next comment')
  })

  test('an event or conclusion GitHub never gives is shown without what could be markup', () => {
    const made = plan([run(1, 'fail`ure\n@all', { event: 'is sues' })])

    expect(made.kind === 'open' && made.body).toContain('- Factory, `issues`, `failureall`: ')
  })
})

describe('.github/workflows/factory-watch.yml', () => {
  const read = (name: string) => readFileSync(new URL(`../../.github/workflows/${name}`, import.meta.url), 'utf8')
  const watch = read('factory-watch.yml')

  test('it starts on each watched workflow’s completed run, by the name that workflow’s file gives', () => {
    const names = /^ {2}workflow_run:\n {4}workflows: \[(.*)\]\n {4}types: \[completed\]$/m.exec(watch)?.[1]?.split(', ')
    const ownNames = Object.keys(WATCHED).map((path) => /^name: (.*)$/m.exec(read(path.replace('.github/workflows/', '')))?.[1])

    expect(names).toEqual(Object.values(WATCHED))
    expect(ownNames).toEqual(Object.values(WATCHED))
  })

  test('its comments carry the factory’s mark and it installs the factory’s Node, the config’s', () => {
    const { MARK: mark, NODE_MAJOR: node } = workflowEnv()

    expect(workflowEnv('factory-watch.yml')).toMatchObject({ MARK: mark, NODE_MAJOR: node })
    expect(watch).toContain('node-version: ${{ env.NODE_MAJOR }}')
  })

  test('its one job runs on a schedule or by hand, and on a completed run only when that run ended badly', () => {
    expect(watch).toMatch(/^ {2}schedule:\n {4}- cron: '\d+ \* \* \* \*'/m)
    expect(watch).toContain(
      '    if: github.event_name != \'workflow_run\' || !contains(fromJSON(\'["success", "skipped"]\'), github.event.workflow_run.conclusion)\n',
    )
  })
})

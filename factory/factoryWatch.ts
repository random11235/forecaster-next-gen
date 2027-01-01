// What .github/workflows/factory-watch.yml tells the owner (#671): a run of a factory workflow that ended as neither
// success nor skipped, one that never started (`startup_failure`) among them. 74 such runs of factory.yml's
// `pull_request_target` went unseen for 19 days, as the factory's own jobs can report only from inside a run that
// started. The watch reads the repo's recent runs and its own alerts from GitHub's REST API
// (factory/factoryWatchRun.ts hands them over), and this decides what to write: nothing, a new alert issue, or one
// comment on the open alert, listing every run no alert names yet. So repeat failures make one issue, and a sweep that
// runs twice tells a run once.
//
// A run cancelled before any of its jobs started only waited in its concurrency group until a later run took its place,
// as factory.yml's groups mean it to: it is left out. Everything written is fixed text around what GitHub sets itself
// (a run's id, attempt, event, conclusion and time), never a title or a branch name, which a stranger's PR can set.

import { byActionsBot, type Authored } from './factoryTrust.ts'

/** The factory's workflows the watch reports on, each file's path and the name its `name:` gives. */
export const WATCHED: Readonly<Record<string, string>> = {
  '.github/workflows/factory.yml': 'Factory',
  '.github/workflows/factory-relay.yml': 'Factory relay',
  '.github/workflows/factory-smoke.yml': 'Factory smoke test',
}

/** The hidden mark an alert issue's body carries, after the factory's own. */
export const ALERT_MARK = '<!-- forecaster-factory-alert -->'

/** How many runs one issue or comment lists: the rest follow in the next sweep's comment, as no alert names them yet. */
export const MAX_LISTED = 50

const TITLE = 'Factory runs that ended as neither success nor skipped'

/** A workflow run, as GitHub's REST API lists it: its conclusion is null until it completes. */
export type Run = { id: number; run_attempt: number; path: string; event: string; status: string; conclusion: string | null; created_at: string }

/** An issue as GitHub's REST API lists it, where a PR is an issue with `pull_request` set. */
export type AlertIssue = Authored & { number: number; state: 'open' | 'closed'; pull_request?: unknown }

/** An alert and its comments, oldest first. */
export type Alert = { issue: AlertIssue; comments: readonly Authored[] }

export type AlertPlan = { kind: 'none' } | { kind: 'open'; title: string; body: string } | { kind: 'comment'; issue: number; body: string }

/** The watch's alerts among the issues listed: github-actions wrote each, and its body carries ALERT_MARK. */
export const alertIssues = (issues: readonly AlertIssue[]): AlertIssue[] =>
  issues.filter((issue) => byActionsBot(issue) && issue.pull_request === undefined && (issue.body ?? '').includes(ALERT_MARK))

const watched = (runs: readonly Run[]): Run[] => runs.filter(({ path, status }) => path in WATCHED && status === 'completed')

/** The watched runs that ended cancelled, by id: how many jobs each started says whether it only waited. */
export const cancelledRuns = (runs: readonly Run[]): number[] =>
  watched(runs)
    .filter(({ conclusion }) => conclusion === 'cancelled')
    .map(({ id }) => id)

/** A run's attempt as an alert names it, and as it is read back: the path of its page. */
const named = ({ id, run_attempt }: Pick<Run, 'id' | 'run_attempt'>): string => `actions/runs/${id}/attempts/${run_attempt}`

/** A value GitHub sets from a fixed list, with anything outside such a list's letters dropped. */
const word = (text: string | null): string => (text ?? '').replace(/[^a-z_]/g, '')

/**
 * What to write for the runs listed: `jobs` gives how many jobs each cancelled run started, and a run missing from it
 * is told. `alerts` are every alert that could name one of these runs, open or closed.
 */
export function alertPlan(input: {
  runs: readonly Run[]
  jobs: Readonly<Record<number, number>>
  alerts: readonly Alert[]
  mark: string
  owner: string
  repoUrl: string
}): AlertPlan {
  const { runs, jobs, alerts, mark, owner, repoUrl } = input
  const told = new Set(
    alerts
      .flatMap(({ issue, comments }) => [issue.body, ...comments.filter(byActionsBot).map(({ body }) => body)])
      .flatMap((body) => (body ?? '').match(/actions\/runs\/\d+\/attempts\/\d+/g) ?? []),
  )
  const untold = watched(runs)
    .filter(({ conclusion }) => conclusion !== 'success' && conclusion !== 'skipped')
    .filter((run) => !(run.conclusion === 'cancelled' && jobs[run.id] === 0))
    .filter((run) => !told.has(named(run)))
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id)
  if (untold.length === 0) return { kind: 'none' }

  const lines = untold
    .slice(0, MAX_LISTED)
    .map(
      (run) =>
        `- ${WATCHED[run.path]}, \`${word(run.event)}\`, \`${word(run.conclusion)}\`: ${repoUrl}/${named(run)} (${run.created_at.slice(0, 16).replace('T', ' ')} UTC)`,
    )
  const waiting = untold.length - lines.length
  const list = [...lines, ...(waiting > 0 ? ['', `${waiting} more follow in the next comment.`] : [])].join('\n')
  const count = (more: string) => `${untold.length}${more} factory ${untold.length === 1 ? 'run' : 'runs'} ended as neither success nor skipped`

  const open = alerts.find(({ issue }) => issue.state === 'open')
  if (open) return { kind: 'comment', issue: open.issue.number, body: `${mark}\n${count(' more')}:\n\n${list}\n` }
  const footer =
    'Each run above links its own page, which says why. While this issue is open, later runs are added to it as comments; once it is closed, the next one opens a new issue. From `.github/workflows/factory-watch.yml`: see `docs/agents/factory-watch.md`.'
  return { kind: 'open', title: TITLE, body: `${mark}\n${ALERT_MARK}\n@${owner}: ${count('')}:\n\n${list}\n\n${footer}\n` }
}

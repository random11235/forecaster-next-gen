import type { Connection } from '../../model/connection.js'
import type { Connector, Failure, MarkedTicket } from '../connector.js'
import { cannedConnector, type CannedFixture } from './cannedConnector.js'
import fixture from './demoFixture.json' with { type: 'json' }

/** The token demo mode refuses, as a tracker refuses an expired or wrong one. */
const DEMO_REFUSED_TOKEN = 'refused'

/** The repo or Jira project name demo mode can't find, as a tracker can't find a misspelt one. */
const DEMO_UNKNOWN_NAME = 'unknown'

/**
 * The reads demo mode fails, as a tracker fails them, to show the Milestone step's flags: a query the tracker rejects,
 * with its message, and one reaching outside the connection. Kept here, not in the fixture, which JSON can't type.
 */
const DEMO_FAILED_READS: CannedFixture['reads'] = {
  'closed:>2026-13-45': {
    failure: 'invalidQuery',
    message: '"2026-13-45" is not a recognized date/time format. Please provide an ISO 8601 date/time value, such as YYYY-MM-DD.',
  },
  'repo:someone/else': { failure: 'outOfScope' },
}

/** The tokens of a usual run. */
const DEMO_TOKENS = { input: 42000, output: 18000, cacheWrite: 96000, cacheRead: 1100000 }

/**
 * A usage record's comment, as the recorder posts it, of a run `runId` of Claude Code at `effort` on `model`: a usual
 * run's tokens, or `percent` of them, at `timestamp`.
 */
function demoRecord(runId: string, model: string, effort: string, { timestamp = '2026-11-05T10:00:00Z', percent = 100 } = {}): string {
  const tokens = Object.fromEntries(Object.entries(DEMO_TOKENS).map(([kind, count]) => [kind, (count * percent) / 100]))
  const fields = {
    version: 1,
    runId,
    timestamp,
    harness: 'claudeCode',
    harnessVersion: '2.1.0',
    effort,
    models: [{ provider: 'anthropic', id: model, tokens }],
  }
  return `Forecaster usage record v1\n\n\`\`\`json\n${JSON.stringify(fields, null, 2)}\n\`\`\`\n`
}

/** A usage comment the CI step posts (#609), version 2 and stamped `ci`, of one job's session on `shop-team/shop#<ref>`. */
function demoCiRecord(ref: string): string {
  const fields = {
    version: 2,
    runId: `${'c1'.repeat(32)}/7a3e9d2c-4b1f-4e6a-8c5d-2f9b0a1e3d47`,
    ticket: { tracker: 'github', project: 'shop-team/shop', ref },
    timestamp: '2026-12-15T09:30:00Z',
    harness: 'claudeCode',
    harnessVersion: '2.1.331',
    effort: 'high',
    recorder: 'ci',
    models: [{ provider: 'anthropic', id: 'claude-sonnet-5-5', tokens: { input: 21000, output: 9000, cacheWrite: 48000, cacheRead: 2400000 } }],
  }
  return `Forecaster usage record v2\n\n\`\`\`json\n${JSON.stringify(fields, null, 2)}\n\`\`\`\n`
}

const OPUS = ['claude-opus-5-5', 'medium'] as const
const SONNET = ['claude-sonnet-5-5', 'high'] as const

/**
 * The runs on "Synthetic launch"'s finished tickets, by ticket: the issue it is shown as, and each run's model, effort
 * and size, as a percent of a usual run's tokens. Six at Opus 5.5 medium, enough to offer that setup's measured usage;
 * one at Sonnet 5.5 high; one worked with mixed setups; and its first ticket has none, so spent so far estimates it.
 */
const DEMO_LAUNCH_RUNS: Record<string, { issue: number; runs: (readonly [model: string, effort: string, percent: number])[] }> = {
  'synthetic-launch-02': { issue: 322, runs: [[...SONNET, 70]] },
  'synthetic-launch-03': { issue: 323, runs: [[...OPUS, 60]] },
  'synthetic-launch-04': { issue: 324, runs: [[...OPUS, 140]] },
  'synthetic-launch-05': { issue: 325, runs: [[...OPUS, 90]] },
  'synthetic-launch-06': { issue: 326, runs: [[...OPUS, 210]] },
  'synthetic-launch-07': { issue: 327, runs: [[...OPUS, 120]] },
  'synthetic-launch-08': { issue: 328, runs: [[...OPUS, 80]] },
  'synthetic-launch-09': {
    issue: 329,
    runs: [
      [...OPUS, 110],
      [...SONNET, 50],
    ],
  },
}

/**
 * "Synthetic launch"'s finished tickets with their usage comments, each the ticket its milestone's read gives, finished
 * when that says, its runs recorded that morning: so the Milestone forecast states spent so far from measured tickets,
 * and the export gives each one's usage (spec #627).
 */
function demoLaunchCommented(): MarkedTicket[] {
  const read = (fixture as CannedFixture).reads['milestone:"Synthetic launch"']
  const tickets = read && 'tickets' in read ? read.tickets : []
  return tickets.flatMap(({ id, finishedAt }): MarkedTicket[] => {
    const launch = DEMO_LAUNCH_RUNS[id]
    if (!launch || finishedAt === undefined) return []
    const timestamp = `${finishedAt.slice(0, 10)}T08:00:00Z`
    const comments = launch.runs.map(([model, effort, percent], run) =>
      demoRecord(`demo-launch-${launch.issue}-${run + 1}`, model, effort, { timestamp, percent }),
    )
    return [{ id, url: `https://github.com/shop-team/shop/issues/${launch.issue}`, finishedAt, comments }]
  })
}

/**
 * The finished issues demo mode's tracker holds comments on, for Agent setups' records: usage records of three runs,
 * one at Opus 5.5 medium beside one at Sonnet 5.5 high, so #310 was worked with mixed setups, and one comment opening
 * with the marker that holds no record; an open spec's shared usage; one whose usage the CI step posted, so the
 * Recording usage page says when CI last recorded once records are read (#609); one with no comments, whose usage
 * is only in a ledger, read by ref (#604); and "Synthetic launch"'s finished tickets (`demoLaunchCommented`).
 */
const DEMO_COMMENTED: MarkedTicket[] = [
  ...demoLaunchCommented(),
  {
    id: 'I_demo_310',
    url: 'https://github.com/shop-team/shop/issues/310',
    finishedAt: '2026-11-06T15:00:00Z',
    comments: [demoRecord('demo-run-1', 'claude-opus-5-5', 'medium'), demoRecord('demo-run-2', 'claude-sonnet-5-5', 'high')],
  },
  {
    id: 'I_demo_311',
    url: 'https://github.com/shop-team/shop/issues/311',
    finishedAt: '2026-11-09T11:00:00Z',
    comments: [demoRecord('demo-run-3', 'claude-sonnet-5-5', 'high')],
  },
  {
    id: 'I_demo_312',
    url: 'https://github.com/shop-team/shop/issues/312',
    finishedAt: '2026-11-10T16:00:00Z',
    comments: ['Forecaster usage record v1\n\nThe run crashed before it recorded.'],
  },
  // a spec, open, whose orchestrator's run is shared usage not yet spread: its leaves are "Synthetic launch"'s open
  // tickets and one of another milestone's, none finished
  {
    id: 'I_demo_320',
    url: 'https://github.com/shop-team/shop/issues/320',
    comments: [demoRecord('demo-run-4', 'claude-opus-5-5', 'medium')],
    leaves: ['synthetic-launch-10', 'synthetic-launch-11', 'synthetic-launch-12', 'synthetic-launch-13', 'synthetic-beta-10'].map((id) => ({ id })),
  },
  { id: 'I_demo_313', url: 'https://github.com/shop-team/shop/issues/313', finishedAt: '2026-12-15T10:00:00Z', comments: [demoCiRecord('313')] },
  { id: 'I_demo_314', url: 'https://github.com/shop-team/shop/issues/314', finishedAt: '2026-12-17T10:00:00Z', comments: [] },
]

/** The fixture. JSON types each choice's kind as any string, so `test/connectors/cannedConnector.test.ts` checks each is a kind. */
const DEMO_FIXTURE = fixture as CannedFixture

/**
 * Demo mode's connector: canned, from a committed synthetic fixture (made up for demos, holding no real team's data),
 * so demo screenshots and the launch smoke test need no tracker or token. Any connection and token connect, but for
 * two cues that show the Connect step's refusals: the token `refused` is refused (`unauthorised`), and a repo or Jira
 * project named `unknown` (in any case) isn't found (`notFound`). Reads of `DEMO_FAILED_READS`' queries fail. Its
 * finished issues hold `DEMO_COMMENTED`'s comments, usage records among them.
 */
export function demoConnector(connection: Connection, token: string): Connector {
  const failure = cuedFailure(connection, token)
  if (!failure) return cannedConnector({ ...DEMO_FIXTURE, reads: { ...DEMO_FIXTURE.reads, ...DEMO_FAILED_READS }, commented: DEMO_COMMENTED })
  // a refused token or an unknown repo fails every call, as it would on the tracker
  return {
    milestoneChoices: async () => ({ ok: false, ...failure }),
    searchChoices: async () => ({ ok: false, ...failure }),
    read: async () => ({ ok: false, ...failure }),
    markedTickets: async () => ({ ok: false, ...failure }),
    ticketsByRef: async () => ({ ok: false, ...failure }),
  }
}

function cuedFailure(connection: Connection, token: string): Failure | undefined {
  if (token.trim() === DEMO_REFUSED_TOKEN) return { failure: 'unauthorised' }
  const name = connection.tracker === 'github' ? connection.repo : connection.projectKey
  if (name.toLowerCase() === DEMO_UNKNOWN_NAME) return { failure: 'notFound' }
  return undefined
}

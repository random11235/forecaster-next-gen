// The recorder (spec #451): reads a headless Claude Code run's `result` event on stdin and posts its usage record as a
// comment on the run's ticket, on GitHub through `gh issue comment`, or on Jira through its REST API. `npm run build`
// bundles it into the built app, as dist/recordUsage.js, which runs with Node alone:
//
//   claude -p "…" --output-format json | node dist/recordUsage.js --ticket 123 --harness claudeCode \
//     --harness-version 2.1.331 --effort high
//
// The event is JSON (`--output-format json`), or `stream-json`, whose last `result` line it reads. The event records
// neither the effort nor the harness's version, so they are given. `--print` prints the comment without posting it.
// The record's format is cost/'s (src/cost/usageRecord.ts); the Recording usage page in the app says how to run it.
import { spawn } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { usageCommentOfResult, writeUsageComment } from '../src/cost/usageRecord.ts'

/** Runs `command` with `args`, `input` on its stdin; its exit status and what it said on stderr. */
export type CommandRunner = (command: string, args: readonly string[], input: string) => Promise<{ status: number; stderr: string }>

/** What the recorder reads and posts through: `gh` is run by `run`, and Jira's REST API reached through `transport`. */
export interface RecorderIo {
  stdin: string
  env: Readonly<Record<string, string | undefined>>
  run: CommandRunner
  transport: (url: string, init: RequestInit) => Promise<Response>
  /** The UTC instant now, the record's timestamp unless `--timestamp` gives one. */
  now: () => string
}

/** What a run of the recorder came to: its exit code, and what it says on stdout and stderr. */
export interface Recorded {
  code: number
  stdout: string
  stderr: string
}

/** The Jira site, and the account and API token the comment is posted as, read from the environment. */
export const JIRA_ENV = { site: 'FORECASTER_JIRA_SITE', email: 'FORECASTER_JIRA_EMAIL', token: 'FORECASTER_JIRA_TOKEN' } as const

const USAGE = `Usage: <a Claude Code run's result event> | node dist/recordUsage.js --ticket <ticket> --harness claudeCode --harness-version <version> --effort <effort> [--timestamp <UTC instant>] [--print]`

/** Records the usage of the run whose `result` event is `io.stdin`, as `argv` asks: posted on its ticket, or printed. */
export async function recordUsage(argv: readonly string[], io: RecorderIo): Promise<Recorded> {
  const args = argsOf(argv)
  if (typeof args === 'string') return refused(`${args}\n${USAGE}`)
  const event = resultEventOf(io.stdin)
  if (typeof event === 'string') return refused(event)
  const labels = { harness: args.harness, harnessVersion: args['harness-version'], effort: args.effort, timestamp: args.timestamp ?? io.now() }
  const built = usageCommentOfResult(event, labels)
  if (!built.ok) return refused(`Not recorded: ${built.reason}.`)
  const comment = writeUsageComment(built.record)
  if (args.print) return { code: 0, stdout: comment, stderr: '' }
  if (args.ticket === undefined) return refused(`Give the ticket to post on, with --ticket, or --print to print the record.\n${USAGE}`)
  const ticket = ticketOf(args.ticket)
  if (!ticket) return refused(`--ticket ${args.ticket} isn’t a GitHub issue (123, owner/repo#123 or its URL) or a Jira key (ABC-123).`)
  const posted = ticket.tracker === 'github' ? await postOnGithub(ticket.args, comment, io) : await postOnJira(ticket.key, comment, io)
  return posted ?? { code: 0, stdout: `Recorded run ${built.record.runId} on ${args.ticket}.\n`, stderr: '' }
}

type Args = { ticket?: string; harness: string; 'harness-version': string; effort: string; timestamp?: string; print: boolean }

/** The arguments, each required one given; or what's wrong with them. */
function argsOf(argv: readonly string[]): Args | string {
  let values
  try {
    ;({ values } = parseArgs({
      args: [...argv],
      options: {
        ticket: { type: 'string' },
        harness: { type: 'string' },
        'harness-version': { type: 'string' },
        effort: { type: 'string' },
        timestamp: { type: 'string' },
        print: { type: 'boolean', default: false },
      },
    }))
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
  const { ticket, harness, 'harness-version': harnessVersion, effort, timestamp, print } = values
  const missing = (['harness', 'harness-version', 'effort'] as const).filter((name) => values[name] === undefined)
  if (harness === undefined || harnessVersion === undefined || effort === undefined) return `Give ${missing.map((name) => `--${name}`).join(', ')}.`
  return { ...(ticket !== undefined && { ticket }), harness, 'harness-version': harnessVersion, effort, ...(timestamp !== undefined && { timestamp }), print }
}

/**
 * The `result` event `stdin` holds: the one JSON value, `--output-format json`'s (or the last `result` in an array of
 * events); or the last `result` line of `stream-json`. Its own checks are the record's.
 */
function resultEventOf(stdin: string): unknown {
  const text = stdin.trim()
  if (text === '') return 'Not recorded: nothing came on stdin. Pipe the run’s result event to it.'
  const whole = parsed(text)
  if (whole.ok) return Array.isArray(whole.value) ? lastResult(whole.value) : whole.value
  const lines = text.split('\n').flatMap((line) => {
    const one = parsed(line)
    return one.ok ? [one.value] : []
  })
  if (lines.length === 0) return 'Not recorded: stdin holds no JSON: give it the run’s output as json or stream-json.'
  return lastResult(lines)
}

/** The last `result` among `events`, or else the last event, which the record refuses as no result. */
const lastResult = (events: readonly unknown[]): unknown => [...events].reverse().find(isResult) ?? events.at(-1)

const parsed = (text: string): { ok: true; value: unknown } | { ok: false } => {
  try {
    return { ok: true, value: JSON.parse(text) }
  } catch {
    return { ok: false }
  }
}

const isResult = (event: unknown): boolean => typeof event === 'object' && event !== null && (event as { type?: unknown }).type === 'result'

type Ticket = { tracker: 'github'; args: string[] } | { tracker: 'jira'; key: string }

/** Which tracker `ticket` is on: a Jira key (ABC-123); or a GitHub issue, by number, `owner/repo#123` or its URL. */
function ticketOf(ticket: string): Ticket | undefined {
  if (/^[A-Z][A-Z0-9_]*-\d+$/.test(ticket)) return { tracker: 'jira', key: ticket }
  const number = /^#?(\d+)$/.exec(ticket)
  if (number?.[1]) return { tracker: 'github', args: [number[1]] }
  const inRepo = /^([\w.-]+\/[\w.-]+)#(\d+)$/.exec(ticket)
  if (inRepo?.[1] && inRepo[2]) return { tracker: 'github', args: [inRepo[2], '--repo', inRepo[1]] }
  if (/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+$/.test(ticket)) return { tracker: 'github', args: [ticket] }
  return undefined
}

/** The comment posted with `gh issue comment`, its body on stdin; or why it wasn't. */
async function postOnGithub(issue: readonly string[], comment: string, io: RecorderIo): Promise<Recorded | undefined> {
  const { status, stderr } = await io.run('gh', ['issue', 'comment', ...issue, '--body-file', '-'], comment)
  return status === 0 ? undefined : refused(`Not posted: gh issue comment failed (exit ${status}).\n${stderr}`)
}

/**
 * The comment posted on the Jira issue `key` with its REST API, as the account and API token the environment gives,
 * its text as written; or why it wasn't.
 */
async function postOnJira(key: string, comment: string, io: RecorderIo): Promise<Recorded | undefined> {
  const [site, email, token] = [io.env[JIRA_ENV.site], io.env[JIRA_ENV.email], io.env[JIRA_ENV.token]]
  if (!site || !email || !token) return refused(`Not posted: set ${Object.values(JIRA_ENV).join(', ')} to post on Jira.`)
  const base = (/^https?:\/\//.test(site) ? site : `https://${site}`).replace(/\/+$/, '')
  const url = `${base}/rest/api/2/issue/${encodeURIComponent(key)}/comment`
  const headers = { authorization: `Basic ${btoa(`${email}:${token}`)}`, accept: 'application/json', 'content-type': 'application/json' }
  let response: Response
  try {
    response = await io.transport(url, { method: 'POST', headers, body: JSON.stringify({ body: comment }) })
  } catch (error) {
    return refused(`Not posted: Jira couldn’t be reached: ${String(error)}`)
  }
  return response.ok ? undefined : refused(`Not posted: Jira answered ${response.status} for ${key}.`)
}

const refused = (message: string): Recorded => ({ code: 1, stdout: '', stderr: message.endsWith('\n') ? message : `${message}\n` })

/** Runs `command`, writing `input` to its stdin, with its stdout and stderr passed through as they come. */
const runCommand: CommandRunner = (command, args, input) =>
  new Promise((resolve) => {
    const child = spawn(command, args, { stdio: ['pipe', 'inherit', 'pipe'] })
    let stderr = ''
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()))
    child.on('error', (error) => resolve({ status: 127, stderr: String(error) }))
    child.on('close', (status) => resolve({ status: status ?? 1, stderr }))
    child.stdin.end(input)
  })

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = []
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks).toString('utf8')
}

// Run as a script, not imported by a test: read stdin and record.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const io: RecorderIo = {
    stdin: await readStdin(),
    env: process.env,
    run: runCommand,
    transport: fetch,
    now: () => new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
  }
  const { code, stdout, stderr } = await recordUsage(process.argv.slice(2), io)
  process.stdout.write(stdout)
  process.stderr.write(stderr)
  process.exitCode = code
}

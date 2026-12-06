// Recording a build's usage (#465, spec #451's user story 103): after the build's Claude Code run, the factory pipes
// the run's `result` event to the app's recorder (scripts/recordUsage.ts), with the ticket, the harness, Claude Code's
// version and the effort, so the recorder posts a usage record on the ticket and this repo's own tickets build up
// measured usage. The factory imports nothing from the app: the recorder is a command, the config's RECORD_USAGE,
// run through the shell with the arguments after it.
//
// A recording is a record, not a gate: whatever goes wrong, recordRun() doesn't throw, and gives a `::warning::` line
// for the run's log saying why; the build's result is its own.

import { spawn } from 'node:child_process'
import { shellWord } from './factoryShell.ts'

/** The harness the factory runs, as the record names it. */
const HARNESS = 'claudeCode'

/** How long the recorder may take before it's stopped, so a hung post can't hold the build's job. */
const RECORDER_MS = 120_000

/** Runs the shell `command`, `input` on its stdin, with `env`: its exit status (null if killed) and what it said on stderr. */
export type ShellRunner = (command: string, input: string, env: NodeJS.ProcessEnv) => Promise<{ status: number | null; stderr: string }>

export type RunToRecord = {
  /** The recorder command, RECORD_USAGE; unset, nothing is recorded. */
  recorder: string | undefined
  /** The effort the build's agent ran at, EFFORT; unset, nothing is recorded, as the record needs it. */
  effort: string | undefined
  /** The ticket the run was on, as the recorder takes it: `owner/repo#n`. */
  ticket: string
  /** The run's stream-json, a line each. */
  lines: readonly string[]
  /** The recorder's environment: the step's, for `gh`'s token, if it has one. */
  env?: NodeJS.ProcessEnv
  run?: ShellRunner
}

/** Records the run's usage on its ticket through the recorder: the line the run's log gets, saying how it went. */
export async function recordRun({ recorder, effort, ticket, lines, env = process.env, run = runShell }: RunToRecord): Promise<string> {
  const notRecorded = (why: string) => `::warning::The run's usage wasn't recorded on ${ticket}: ${why}`
  if (!recorder || !effort) return notRecorded('RECORD_USAGE and EFFORT must both be set to record it.')
  const events = lines.flatMap((line) => {
    const event = parsed(line)
    return event === undefined ? [] : [{ line, event }]
  })
  const result = events.filter(({ event }) => event.type === 'result').at(-1)
  if (!result) return notRecorded('the run ended without a result event.')
  const version = events.find(({ event }) => event.type === 'system' && event.subtype === 'init')?.event.claude_code_version
  if (typeof version !== 'string' || version === '') return notRecorded("the run's init event gives no Claude Code version.")
  const args = ['--ticket', ticket, '--harness', HARNESS, '--harness-version', version, '--effort', effort]
  let ran
  try {
    ran = await run(`${recorder} ${args.map(shellWord).join(' ')}`, `${result.line}\n`, env)
  } catch (error) {
    return notRecorded(`the recorder didn't start: ${error instanceof Error ? error.message : String(error)}`)
  }
  if (ran.status === 0) return `::notice::The run's usage was recorded on ${ticket}.`
  const said = ran.stderr.trim().split('\n').join(' ').slice(0, 500)
  const ended = ran.status === null ? `was stopped after ${RECORDER_MS / 1000} seconds` : `exited ${ran.status}`
  return notRecorded(`the recorder ${ended}${said ? `: ${said}` : '.'}`)
}

type Event = { type?: unknown; subtype?: unknown; claude_code_version?: unknown }

const parsed = (line: string): Event | undefined => {
  try {
    const value: unknown = JSON.parse(line)
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Event) : undefined
  } catch {
    return undefined
  }
}

/** Runs `command` with `sh -c`, its stdout passed through to the log, stopped after RECORDER_MS. */
const runShell: ShellRunner = (command, input, env) =>
  new Promise((resolve, reject) => {
    const child = spawn('sh', ['-c', command], { env, stdio: ['pipe', 'inherit', 'pipe'], timeout: RECORDER_MS })
    let stderr = ''
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()))
    child.on('error', reject)
    child.on('close', (status) => resolve({ status, stderr }))
    child.stdin.on('error', () => {}) // a recorder that exits without reading its stdin
    child.stdin.end(input)
  })

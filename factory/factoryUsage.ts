// Recording a build's usage (#465, spec #451's user story 103): the factory pipes the build's Claude Code run's
// `result` event to the app's recorder (scripts/recordUsage.ts), with the ticket, the harness, Claude Code's version and
// the effort, so the recorder posts a usage record on the ticket and this repo's own tickets build up measured usage.
// The factory imports nothing from the app: the recorder is a command, the config's RECORD_USAGE, run through the shell
// with the arguments after it. factory/factoryRecord.ts runs it on the build's transcript.
//
// A recording is a record, not a gate: whatever goes wrong, recordRun() doesn't throw, and gives a `::warning::` line
// for the run's log saying why.

import { spawn } from 'node:child_process'
import { constants } from 'node:os'
import type { ClaudeCodeEffort } from './factoryConfig.ts'
import { shellWord } from './factoryShell.ts'

/** The harness the factory runs, as the record names it. */
const HARNESS = 'claudeCode'

/** How long the recorder may take before it's stopped, so a hung post can't hold the job. */
const RECORDER_MS = 120_000

/** How the recorder ended: its exit status, or stopped once it took too long; and what it said on stderr. */
export type ShellRan = { status: number | 'timeout'; stderr: string }

/** Runs the shell `command`, `input` on its stdin, with `env`, stopping it and all it started after `timeoutMs`. */
export type ShellRunner = (command: string, input: string, env: NodeJS.ProcessEnv, timeoutMs: number) => Promise<ShellRan>

export type RunToRecord = {
  /** The recorder command, RECORD_USAGE; unset, nothing is recorded. */
  recorder: string | undefined
  /** The effort the build's agent ran at, EFFORT; unset, nothing is recorded, as the record needs it. */
  effort: ClaudeCodeEffort | undefined
  /** The ticket the run was on, as the recorder takes it: `owner/repo#n`. */
  ticket: string
  /** The run's stream-json, a line each. */
  lines: readonly string[]
  /** The recorder's environment, for `gh`'s token, less CLAUDE_CODE_OAUTH_TOKEN, which it never gets. */
  env?: NodeJS.ProcessEnv
  timeoutMs?: number
  run?: ShellRunner
}

/** Records the run's usage on its ticket through the recorder: the line the run's log gets, saying how it went. */
export async function recordRun(recording: RunToRecord): Promise<string> {
  const { recorder, effort, ticket, lines, env = process.env, timeoutMs = RECORDER_MS, run = runShell } = recording
  if (!recorder || !effort) return `::notice::Recording usage is off: RECORD_USAGE and EFFORT must both be set to record the run on ${ticket}.`
  const notRecorded = (why: string) => `::warning::The run's usage wasn't recorded on ${ticket}: ${why}`
  const events = lines.flatMap((line) => {
    const event = parsed(line)
    return event === undefined ? [] : [{ line, event }]
  })
  const result = events.filter(({ event }) => event.type === 'result').at(-1)
  if (!result) return notRecorded('the run ended without a result event.')
  const version = events.find(({ event }) => event.type === 'system' && event.subtype === 'init')?.event.claude_code_version
  if (typeof version !== 'string' || version === '') return notRecorded("the run's init event gives no Claude Code version.")
  const args = ['--ticket', ticket, '--harness', HARNESS, '--harness-version', version, '--effort', effort]
  const { CLAUDE_CODE_OAUTH_TOKEN: _, ...recorderEnv } = env
  let ran
  try {
    ran = await run(`${recorder} ${args.map(shellWord).join(' ')}`, `${result.line}\n`, recorderEnv, timeoutMs)
  } catch (error) {
    return notRecorded(`the recorder didn't start: ${error instanceof Error ? error.message : String(error)}`)
  }
  if (ran.status === 0) return `::notice::The run's usage was recorded on ${ticket}.`
  const said = ran.stderr.trim().split('\n').join(' ').slice(0, 500)
  const ended = ran.status === 'timeout' ? `was stopped after ${timeoutMs / 1000} seconds` : `exited ${ran.status}`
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

/**
 * Runs `command` with `sh -c` in a process group of its own, its stdout passed through to the log. Once `timeoutMs`
 * passes, the whole group is killed, as a child of `sh` (`npx`, `node`) would outlive `sh` alone and hold its stderr.
 */
const runShell: ShellRunner = (command, input, env, timeoutMs) =>
  new Promise((resolve, reject) => {
    const child = spawn('sh', ['-c', command], { env, stdio: ['pipe', 'inherit', 'pipe'], detached: true })
    let stderr = ''
    const timer = setTimeout(() => {
      try {
        if (child.pid !== undefined) process.kill(-child.pid, 'SIGKILL')
      } catch {
        // the group is already gone
      }
      resolve({ status: 'timeout', stderr })
    }, timeoutMs)
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()))
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (code, signal) => {
      clearTimeout(timer)
      resolve({ status: code ?? 128 + (signal ? constants.signals[signal] : 0), stderr })
    })
    child.stdin.on('error', () => {}) // a recorder that exits without reading its stdin
    child.stdin.end(input)
  })

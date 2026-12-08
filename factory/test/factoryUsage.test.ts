import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { recordRun } from '../factoryUsage.ts'
import { workflowEnv } from './workflowConfig.ts'

const INIT = JSON.stringify({ type: 'system', subtype: 'init', session_id: 's1', model: 'claude-opus-5-5', claude_code_version: '2.1.331' })
const TURN = JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'Reading the ticket.' }] }, session_id: 's1' })
const RESULT = JSON.stringify({ type: 'result', subtype: 'success', session_id: 's1', modelUsage: { 'claude-opus-5-5': { inputTokens: 3 } } })

/** A stand-in recorder: a script that writes the arguments it got and its stdin beside itself, then exits `status`. */
function standIn(status = 0, said = ''): { command: string; argv: () => string[]; stdin: () => string } {
  const dir = mkdtempSync(join(tmpdir(), 'factory-recorder-'))
  const script = join(dir, 'recorder')
  writeFileSync(script, `#!/bin/sh\nprintf '%s\\n' "$@" > '${dir}/argv'\ncat > '${dir}/stdin'\n${said ? `echo '${said}' >&2\n` : ''}exit ${status}\n`)
  chmodSync(script, 0o755)
  return {
    command: `'${script}'`,
    argv: () => readFileSync(join(dir, 'argv'), 'utf8').split('\n').slice(0, -1),
    stdin: () => readFileSync(join(dir, 'stdin'), 'utf8'),
  }
}

describe("recording a build's usage", () => {
  test("pipes the run's result event to the recorder, with its ticket, the harness, Claude Code's version and the effort", async () => {
    const recorder = standIn()

    const said = await recordRun({ recorder: recorder.command, effort: 'high', ticket: 'o/r#465', lines: [INIT, TURN, RESULT, ''] })

    expect(recorder.stdin()).toBe(`${RESULT}\n`)
    expect(recorder.argv()).toEqual(['--ticket', 'o/r#465', '--harness', 'claudeCode', '--harness-version', '2.1.331', '--effort', 'high'])
    expect(said).toBe("::notice::The run's usage was recorded on o/r#465.")
  })

  test('a recorder that fails fails nothing: the log gets a warning saying why, with what it said', async () => {
    const recorder = standIn(1, 'Not posted: gh issue comment failed (exit 4).')

    const said = await recordRun({ recorder: recorder.command, effort: 'high', ticket: 'o/r#465', lines: [INIT, RESULT] })

    expect(said).toBe("::warning::The run's usage wasn't recorded on o/r#465: the recorder exited 1: Not posted: gh issue comment failed (exit 4).")
  })

  test("a recorder that can't be found, or doesn't start, is warned of too", async () => {
    const missing = await recordRun({ recorder: '/nowhere/recorder', effort: 'high', ticket: 'o/r#465', lines: [INIT, RESULT] })
    const unstarted = await recordRun({
      recorder: 'node rec.js',
      effort: 'high',
      ticket: 'o/r#465',
      lines: [INIT, RESULT],
      run: () => Promise.reject(new Error('spawn sh ENOENT')),
    })

    expect(missing).toMatch(/^::warning::The run's usage wasn't recorded on o\/r#465: the recorder exited 127: .*\/nowhere\/recorder/)
    expect(unstarted).toBe("::warning::The run's usage wasn't recorded on o/r#465: the recorder didn't start: spawn sh ENOENT")
  })

  test('a recorder that hangs is stopped, with all it started, and warned of', async () => {
    const started = Date.now()

    const said = await recordRun({
      recorder: `sh -c 'sleep 30' #`, // a child of sh, holding its stderr, as npx's and node's would
      effort: 'high',
      ticket: 'o/r#465',
      lines: [INIT, RESULT],
      timeoutMs: 300,
    })

    expect(said).toBe("::warning::The run's usage wasn't recorded on o/r#465: the recorder was stopped after 0.3 seconds.")
    expect(Date.now() - started).toBeLessThan(5_000)
  })

  test("never hands the recorder Claude Code's OAuth token, and hands it the rest of the env, gh's token among them", async () => {
    const dir = mkdtempSync(join(tmpdir(), 'factory-recorder-'))

    await recordRun({
      recorder: `env > '${dir}/env' #`,
      effort: 'high',
      ticket: 'o/r#465',
      lines: [INIT, RESULT],
      env: { PATH: process.env.PATH, GH_TOKEN: 'gh-token', CLAUDE_CODE_OAUTH_TOKEN: 'oauth' },
    })

    const env = readFileSync(join(dir, 'env'), 'utf8')
    expect(env).toContain('GH_TOKEN=gh-token')
    expect(env).not.toContain('oauth')
  })

  test('a run stopped before its result event, or with no Claude Code version, runs no recorder and says why', async () => {
    const recorder = standIn()

    const stopped = await recordRun({ recorder: recorder.command, effort: 'high', ticket: 'o/r#465', lines: [INIT, TURN, '{"type":"res'] })
    const unversioned = await recordRun({ recorder: recorder.command, effort: 'high', ticket: 'o/r#465', lines: [TURN, RESULT] })

    expect(stopped).toBe("::warning::The run's usage wasn't recorded on o/r#465: the run ended without a result event.")
    expect(unversioned).toBe("::warning::The run's usage wasn't recorded on o/r#465: the run's init event gives no Claude Code version.")
    expect(() => recorder.argv()).toThrow()
  })

  test('records nothing until the config gives both the recorder and the effort, and says it is off', async () => {
    const recorder = standIn()

    for (const [command, effort] of [
      [undefined, 'high'],
      [recorder.command, undefined],
    ] as const) {
      expect(await recordRun({ recorder: command, effort, ticket: 'o/r#465', lines: [INIT, RESULT] })).toBe(
        '::notice::Recording usage is off: RECORD_USAGE and EFFORT must both be set to record the run on o/r#465.',
      )
    }
    expect(() => recorder.argv()).toThrow()
  })
})

/** factory/factoryRecord.ts, run as its step runs it, with the workflow's config and `env`: its exit code and its log. */
function recordStep(env: Record<string, string>): { status: number | null; stdout: string } {
  const ran = spawnSync(process.execPath, [fileURLToPath(new URL('../factoryRecord.ts', import.meta.url))], {
    env: { PATH: process.env.PATH, ...workflowEnv(), REPO: 'o/r', TICKET: '465', ...env },
    encoding: 'utf8',
  })
  return { status: ran.status, stdout: ran.stdout }
}

describe("the step that records the build's usage", () => {
  test("pipes the transcript's result event to the recorder, and passes when the recording fails, saying so", () => {
    const logs = mkdtempSync(join(tmpdir(), 'factory-logs-'))
    writeFileSync(join(logs, 'transcript.jsonl'), `${INIT}\n${TURN}\n${RESULT}\n`)
    const recorded = standIn()
    const failing = standIn(1, 'Not posted: gh issue comment failed (exit 4).')

    const ok = recordStep({ LOG_DIR: logs, EFFORT: 'high', RECORD_USAGE: recorded.command })
    const failed = recordStep({ LOG_DIR: logs, EFFORT: 'high', RECORD_USAGE: failing.command })

    expect(ok).toEqual({ status: 0, stdout: "::notice::The run's usage was recorded on o/r#465.\n" })
    expect(recorded.argv()).toEqual(['--ticket', 'o/r#465', '--harness', 'claudeCode', '--harness-version', '2.1.331', '--effort', 'high'])
    expect(recorded.stdin()).toBe(`${RESULT}\n`)
    expect(failed).toEqual({
      status: 0,
      stdout: "::warning::The run's usage wasn't recorded on o/r#465: the recorder exited 1: Not posted: gh issue comment failed (exit 4).\n",
    })
  })

  test("passes, saying so, with no transcript, recording off, or a config it can't read", () => {
    const logs = mkdtempSync(join(tmpdir(), 'factory-logs-'))

    expect(recordStep({ LOG_DIR: logs, EFFORT: 'high', RECORD_USAGE: 'true' })).toEqual({
      status: 0,
      stdout: "::notice::No usage to record on o/r#465: the build's agent left no transcript.\n",
    })
    writeFileSync(join(logs, 'transcript.jsonl'), `${INIT}\n${RESULT}\n`)
    expect(recordStep({ LOG_DIR: logs, EFFORT: '', RECORD_USAGE: '' })).toEqual({
      status: 0,
      stdout: '::notice::Recording usage is off: RECORD_USAGE and EFFORT must both be set to record the run on o/r#465.\n',
    })
    expect(recordStep({ LOG_DIR: logs, EFFORT: 'huge', RECORD_USAGE: 'true' })).toEqual({
      status: 0,
      stdout: "::warning::The run's usage wasn't recorded on o/r#465: EFFORT is not one of low, medium, high, xhigh, max: huge\n",
    })
  })
})

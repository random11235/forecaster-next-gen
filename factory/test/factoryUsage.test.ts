import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { recordRun } from '../factoryUsage.ts'

const INIT = JSON.stringify({ type: 'system', subtype: 'init', session_id: 's1', model: 'claude-opus-5-5', claude_code_version: '2.1.331' })
const TURN = JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'Reading the ticket.' }] }, session_id: 's1' })
const RESULT = JSON.stringify({ type: 'result', subtype: 'success', session_id: 's1', modelUsage: { 'claude-opus-5-5': { inputTokens: 3 } } })

/** A stand-in recorder: a script that writes the arguments it got and its stdin beside itself, then exits `status`. */
function standIn(status = 0, said = ''): { command: string; argv: () => string[]; stdin: () => string } {
  const dir = mkdtempSync(join(tmpdir(), 'factory-recorder-'))
  const script = join(dir, 'recorder')
  writeFileSync(
    script,
    `#!/bin/sh\nprintf '%s\\n' "$@" > '${dir}/argv'\ncat > '${dir}/stdin'\n${said ? `echo '${said}' >&2\n` : ''}exit ${status}\n`,
  )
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

  test("a recorder that can't be found, or is stopped for taking too long, is warned of too", async () => {
    const missing = await recordRun({ recorder: '/nowhere/recorder', effort: 'high', ticket: 'o/r#465', lines: [INIT, RESULT] })
    const stopped = await recordRun({
      recorder: 'node rec.js',
      effort: 'high',
      ticket: 'o/r#465',
      lines: [INIT, RESULT],
      run: () => Promise.resolve({ status: null, stderr: '' }),
    })
    const unstarted = await recordRun({
      recorder: 'node rec.js',
      effort: 'high',
      ticket: 'o/r#465',
      lines: [INIT, RESULT],
      run: () => Promise.reject(new Error('spawn sh ENOENT')),
    })

    expect(missing).toMatch(/^::warning::The run's usage wasn't recorded on o\/r#465: the recorder exited 127: .*\/nowhere\/recorder/)
    expect(stopped).toBe("::warning::The run's usage wasn't recorded on o/r#465: the recorder was stopped after 120 seconds.")
    expect(unstarted).toBe("::warning::The run's usage wasn't recorded on o/r#465: the recorder didn't start: spawn sh ENOENT")
  })

  test('a run stopped before its result event, or with no Claude Code version, runs no recorder and says why', async () => {
    const recorder = standIn()

    const stopped = await recordRun({ recorder: recorder.command, effort: 'high', ticket: 'o/r#465', lines: [INIT, TURN, '{"type":"res'] })
    const unversioned = await recordRun({ recorder: recorder.command, effort: 'high', ticket: 'o/r#465', lines: [TURN, RESULT] })

    expect(stopped).toBe("::warning::The run's usage wasn't recorded on o/r#465: the run ended without a result event.")
    expect(unversioned).toBe("::warning::The run's usage wasn't recorded on o/r#465: the run's init event gives no Claude Code version.")
    expect(() => recorder.argv()).toThrow()
  })

  test('records nothing until the config gives both the recorder and the effort', async () => {
    const recorder = standIn()

    for (const [command, effort] of [[undefined, 'high'], [recorder.command, undefined]] as const) {
      expect(await recordRun({ recorder: command, effort, ticket: 'o/r#465', lines: [INIT, RESULT] })).toBe(
        "::warning::The run's usage wasn't recorded on o/r#465: RECORD_USAGE and EFFORT must both be set to record it.",
      )
    }
    expect(() => recorder.argv()).toThrow()
  })
})

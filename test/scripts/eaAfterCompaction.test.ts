import { afterEach, beforeEach, expect, test } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Runs scripts/eaAfterCompaction.sh, Claude Code's SessionStart hook for a compaction, in a stand-in project folder
// holding an EA wiki, given a transcript the test writes in the lines Claude Code logs.
const script = fileURLToPath(new URL('../../scripts/eaAfterCompaction.sh', import.meta.url))

const EA = JSON.stringify({ type: 'user', message: { content: '<command-name>/ea</command-name>' } })
const WORK = JSON.stringify({ type: 'user', message: { content: 'Fix the date on the forecast page' } })
const COMPACTION = JSON.stringify({ type: 'system', subtype: 'compact_boundary', content: 'Conversation compacted' })

/** This test's project folder, and the transcript beside it. */
let project: string
let transcript: string

/** What the hook hands the session after a compaction of a transcript with these lines. */
function afterCompaction(lines: string[] | undefined, env: NodeJS.ProcessEnv = { CLAUDE_PROJECT_DIR: project }): string {
  if (lines !== undefined) writeFileSync(transcript, lines.join('\n') + '\n')
  const input = JSON.stringify({ hook_event_name: 'SessionStart', source: 'compact', transcript_path: transcript })
  return execFileSync(script, { cwd: project, env: { ...process.env, ...env }, input, encoding: 'utf8' })
}

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), 'forecaster-ea-'))
  transcript = join(project, 'session.jsonl')
  mkdirSync(join(project, '.claude/ea-wiki'), { recursive: true })
  writeFileSync(join(project, '.claude/ea-wiki/index.md'), '# EA wiki\n\n- [owed](owed.md): what is owed.\n')
  writeFileSync(join(project, '.claude/ea-wiki/owed.md'), '# Owed\n\n- 2026-12-23: the ADR wording, owed to Ralph.\n')
})

afterEach(() => {
  rmSync(project, { recursive: true, force: true })
})

test('hands an EA session its owed page and wiki index, which the summary may have dropped', () => {
  const out = afterCompaction([EA, WORK, COMPACTION])
  expect(out).toMatch(/the ADR wording, owed to Ralph/)
  expect(out).toMatch(/\[owed\]\(owed\.md\): what is owed/)
  expect(out).toMatch(/compacted 1 time\b/)
  expect(out).not.toMatch(/new session/)
})

test('from the second compaction, tells the EA to offer the user a new session', () => {
  const out = afterCompaction([EA, COMPACTION, WORK, COMPACTION])
  expect(out).toMatch(/compacted 2 times/)
  expect(out).toMatch(/offer .*new session/s)
})

test('stays quiet in a session that is not the EA', () => {
  expect(afterCompaction([WORK, COMPACTION])).toBe('')
})

test('stays quiet when the transcript is missing', () => {
  expect(afterCompaction(undefined)).toBe('')
})

test('hands over what the wiki holds when it has no owed page yet', () => {
  rmSync(join(project, '.claude/ea-wiki/owed.md'))
  const out = afterCompaction([EA, COMPACTION])
  expect(out).toMatch(/\[owed\]\(owed\.md\): what is owed/)
  expect(out).toMatch(/no owed\.md/)
})

test('keeps within the 10,000 characters Claude Code takes from a hook, cutting the index before the owed page', () => {
  writeFileSync(join(project, '.claude/ea-wiki/index.md'), '# EA wiki\n' + '- a page\n'.repeat(3000))
  const out = afterCompaction([EA, COMPACTION])
  expect(out.length).toBeLessThanOrEqual(10000)
  expect(out).toMatch(/the ADR wording, owed to Ralph/)
  expect(out).toMatch(/index\.md is cut here/)
})

test('reads the wiki from the folder it runs in when Claude Code names no project folder', () => {
  expect(afterCompaction([EA, COMPACTION], { CLAUDE_PROJECT_DIR: '' })).toMatch(/the ADR wording/)
})

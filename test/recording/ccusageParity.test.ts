import { createHash } from 'node:crypto'
import { cpSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { recordingForTest } from './recordingForTest.ts'

// Parity with ccusage (#611): recording/'s reader, sweeping Claude Code's `projects/` folder, gives the same responses
// and per-session totals as ccusage on the same transcripts, without depending on ccusage. Each case is one or more
// project folders from test/recording/fixtures/ (#596's `transcripts/`, and `ccusage/`, written for #611), and what
// ccusage 20.1.4 gave on them, run by hand as `ccusage claude session --json --offline` with `CLAUDE_CONFIG_DIR` naming
// a folder whose `projects/` holds them (test/recording/fixtures/ccusage/README.md). Every response is recorded,
// with a ticket or none (these sessions are on `main`, or in no connected repo), so a session's total takes them all.
// The ledger's input includes both cache kinds and ccusage's doesn't, so totals compare uncached input.
// ccusage lists no response ids: the responses it counts are those whose tokens make up its totals, read by hand.
const at = recordingForTest()

const FIXTURES = new URL('fixtures/', import.meta.url)

/** A session's tokens as ccusage totals them: input uncached. */
interface Totals {
  input: number
  cacheWrite: number
  cacheRead: number
  output: number
}

/** What a tool counted on a case: the responses, by `message.id`, and each session's totals. */
interface Counted {
  responses: readonly string[]
  sessions: Record<string, Totals>
}

const S1 = '00000000-0000-4000-8000-000000000001'
const S2 = '00000000-0000-4000-8000-000000000002'
const S4 = '00000000-0000-4000-8000-000000000004'
const ccusageSession = (n: number) => `00000000-0000-4000-8000-000000000${n}`

/** #596's source session, `fork-session/…0001`: 3 responses, as both tools count them. */
const SOURCE: Counted = {
  responses: ['msg_fixture01', 'msg_fixture02', 'msg_fixture03'],
  sessions: { [S1]: { input: 6, cacheWrite: 62132, cacheRead: 134522, output: 1317 } },
}

/** One response of a constructed case, as test/recording/fixtures/ccusage/'s lines count it, `out` its output. */
const one = (out = 50): Totals => ({ input: 3, cacheWrite: 2000, cacheRead: 10000, output: out })
const sum = (...totals: Totals[]): Totals =>
  totals.reduce((a, b) => ({
    input: a.input + b.input,
    cacheWrite: a.cacheWrite + b.cacheWrite,
    cacheRead: a.cacheRead + b.cacheRead,
    output: a.output + b.output,
  }))

/** Lays `folders` (paths under test/recording/fixtures/) out as project folders of one `projects/`, sweeps it, and reads what the ledger counted. */
async function forecaster(...folders: string[]): Promise<Counted> {
  const projects = join(at.folder, '..', 'claude', 'projects')
  mkdirSync(projects, { recursive: true })
  folders.forEach((folder, i) => cpSync(new URL(`${folder}/`, FIXTURES), join(projects, `p${i}`), { recursive: true }))
  const recording = at.open()
  expect(await recording.sweep({ projects })).toMatchObject({ status: 'swept' })
  const lines = await recording.lines()
  const sessions: Record<string, Totals> = {}
  for (const line of lines) {
    const cacheRead = line['gen_ai.usage.cache_read.input_tokens']
    const cacheWrite = line['gen_ai.usage.cache_write.input_tokens']
    const tokens = { input: line['gen_ai.usage.input_tokens'] - cacheRead - cacheWrite, cacheWrite, cacheRead, output: line['gen_ai.usage.output_tokens'] }
    const session = line['gen_ai.conversation.id']
    sessions[session] = sessions[session] ? sum(sessions[session], tokens) : tokens
  }
  return { responses: lines.map((line) => line['forecaster.record.id']), sessions }
}

/** What the ledger holds for responses `ids`: each one's `forecaster.record.id`. */
const ids = (counted: Counted): Counted => ({
  ...counted,
  responses: counted.responses.map((id) => `claudeCode:${createHash('sha256').update(id).digest('hex')}`),
})

describe('the same responses and session totals as ccusage', () => {
  test.each<{ edge: string; source: string; folders: string[]; ccusage: Counted }>([
    {
      edge: 'a fork’s copies, beside its source',
      source: '`--fork-session`; docs/research/claude-code-recording-hook.md, “Forks mark copied entries”',
      folders: ['transcripts/fork-session'],
      ccusage: SOURCE,
    },
    {
      edge: 'a `/branch` copy marked `forkedFrom`, beside its source',
      source: 'ccusage’s Claude adapter, as the research note reports it: “Forks mark copied entries”',
      folders: ['transcripts/branch-fork', 'transcripts/fork-session'],
      ccusage: SOURCE,
    },
    {
      edge: 'a compaction’s copies with their counts zeroed',
      source: 'ccusage’s Claude adapter, as the research note reports it: “Auto-compact copies a response”',
      folders: ['transcripts/auto-compact'],
      ccusage: SOURCE,
    },
    {
      edge: 'a `/btw` replay of a response under a new `requestId`',
      source: 'ccusage #913, as the research note reports it: “`/btw` side questions, and the response key”',
      folders: ['transcripts/btw'],
      ccusage: SOURCE,
    },
    {
      edge: 'a session’s subagents’ files',
      source: 'ccusage 20.1.4 reads `<session>/subagents/agent-*.jsonl`, run by hand',
      folders: ['transcripts/worktree-subagent'],
      ccusage: {
        responses: ['msg_fixture21', 'msg_fixture22', 'msg_fixture23'],
        sessions: { [S4]: { input: 6, cacheWrite: 51500, cacheRead: 32000, output: 920 } },
      },
    },
    {
      edge: 'a response streamed over lines, its last holding the most',
      source: 'ccusage’s dedupe by `message.id` and `requestId`, run by hand',
      folders: ['ccusage/streamed-last-most'],
      ccusage: { responses: ['msg_a', 'msg_b'], sessions: { [ccusageSession(601)]: sum(one(50), one(70)) } },
    },
    {
      edge: 'one session’s transcript under two project folders',
      source: 'ccusage’s dedupe across files, run by hand',
      folders: ['ccusage/two-project-folders/a', 'ccusage/two-project-folders/b'],
      ccusage: { responses: ['msg_a', 'msg_b'], sessions: { [ccusageSession(612)]: sum(one(50), one(70)) } },
    },
    {
      edge: 'a line that isn’t JSON, before the last',
      source: 'ccusage skips a line it can’t parse, run by hand',
      folders: ['ccusage/non-json-line'],
      ccusage: { responses: ['msg_a', 'msg_b'], sessions: { [ccusageSession(608)]: sum(one(), one()) } },
    },
    {
      edge: 'an API error, `<synthetic>` with its counts 0',
      source: 'ccusage counts `isApiErrorMessage` lines’ tokens, run by hand',
      folders: ['ccusage/api-error'],
      ccusage: { responses: ['msg_a'], sessions: { [ccusageSession(611)]: one() } },
    },
  ])('$edge ($source)', async ({ folders, ccusage }) => {
    expect(await forecaster(...folders)).toEqual(ids(ccusage))
  })
})

// Where Forecaster deliberately differs, a test names the ADR it follows, gives what ccusage counted, and checks
// that Forecaster's count differs from it only as the ADR says.
describe('where Forecaster deliberately differs from ccusage', () => {
  /** Sweeps `folders`, checks Forecaster counted `ours` and not ccusage's `theirs`. */
  async function differs(folders: string[], ours: Counted, theirs: Counted) {
    const counted = await forecaster(...folders)
    expect(counted).toEqual(ids(ours))
    expect(counted).not.toEqual(ids(theirs))
  }

  /** The turns held past every session's cursor, by the Claude Code version that wrote them. */
  const held = async () => {
    const counts = await at.open().counts()
    return counts.status === 'counted' ? counts.held : counts
  }

  test('ADR 0011: a response’s tokens are its last line’s, where ccusage keeps the line with the most', async () => {
    // one response to both; its output is its last line's 10, not its first line's 50
    const session = ccusageSession(602)
    await differs(
      ['ccusage/streamed-last-fewer'],
      { responses: ['msg_a'], sessions: { [session]: one(10) } },
      { responses: ['msg_a'], sessions: { [session]: one(50) } },
    )
  })

  test('ADR 0011: one `message.id` under two `requestId`s is one response, where ccusage counts each pair', async () => {
    const session = ccusageSession(607)
    await differs(
      ['ccusage/one-message-two-requests'],
      { responses: ['msg_a'], sessions: { [session]: one() } },
      { responses: ['msg_a', 'msg_a'], sessions: { [session]: sum(one(), one()) } },
    )
  })

  test('ADR 0011: a fork’s copy read alone names the session that made each request, where ccusage names the copy’s', async () => {
    // the same responses and tokens, under the source's id, so they are the same lines whichever file is read first
    await differs(['ccusage/fork-copy'], SOURCE, { ...SOURCE, sessions: { [S2]: SOURCE.sessions[S1]! } })
  })

  test('ADR 0011: a `/branch` copy read without its source is recorded, where ccusage skips every `forkedFrom` line', async () => {
    await differs(['transcripts/branch-fork'], SOURCE, { responses: [], sessions: {} })
  })

  test('ADR 0009: an advisor’s iteration holds its turn, where ccusage counts it under the advisor’s model', async () => {
    // the advisor's tokens count once a release reads its iteration; until then its whole response waits
    const ours: Counted = { responses: SOURCE.responses.slice(0, 2), sessions: { [S1]: { input: 4, cacheWrite: 52156, cacheRead: 70640, output: 656 } } }
    await differs(['transcripts/advisor'], ours, { ...SOURCE, sessions: { [S1]: { input: 9, cacheWrite: 103337, cacheRead: 134522, output: 2129 } } })
    expect(await held()).toEqual([{ version: '2.1.331', turns: 1 }])
  })

  test('ADR 0009: a line with no `requestId` is held, where ccusage counts it', async () => {
    const session = ccusageSession(603)
    await differs(
      ['ccusage/no-request-id'],
      { responses: ['msg_a'], sessions: { [session]: one() } },
      { responses: ['msg_a', 'msg_b'], sessions: { [session]: sum(one(), one()) } },
    )
    expect(await held()).toEqual([{ version: '2.1.331', turns: 1 }])
  })

  test('ADR 0009: a line with no `message.id` is held, where ccusage counts each such line, having no key to dedupe them by', async () => {
    const session = ccusageSession(604)
    await differs(
      ['ccusage/no-message-id'],
      { responses: ['msg_a'], sessions: { [session]: one() } },
      { responses: ['msg_a'], sessions: { [session]: sum(one(), one(), one()) } },
    )
    // with no key to tell them one response, each of its two lines is a held turn of its own
    expect(await held()).toEqual([{ version: '2.1.331', turns: 2 }])
  })

  test.each([
    { field: '`timestamp`', folder: 'ccusage/no-timestamp', session: ccusageSession(605) },
    { field: 'usage', folder: 'ccusage/no-usage', session: ccusageSession(606) },
  ])('ADR 0009: a line with no $field is held, where ccusage skips it for good', async ({ folder, session }) => {
    // the same count today, but Forecaster's response waits to be read by a release that can
    expect(await forecaster(folder)).toEqual(ids({ responses: ['msg_a'], sessions: { [session]: one() } }))
    expect(await held()).toEqual([{ version: '2.1.331', turns: 1 }])
  })

  test('ADR 0009: a cut-off last line waits with the response before it, where ccusage counts that response', async () => {
    // a write in progress: msg_a is recorded whole once the last line is, as the next read finds it
    const session = ccusageSession(609)
    await differs(['ccusage/cut-off-last-line'], { responses: [], sessions: {} }, { responses: ['msg_a'], sessions: { [session]: one() } })
  })

  test('ADR 0009: a `<synthetic>` line is dropped even with tokens, where ccusage counts them', async () => {
    // Claude Code writes `<synthetic>` lines with every count 0 (the API error case above), so on real transcripts the two agree
    const session = ccusageSession(610)
    await differs(
      ['ccusage/synthetic-with-tokens'],
      { responses: ['msg_a'], sessions: { [session]: one() } },
      { responses: ['msg_a', 'msg_b'], sessions: { [session]: sum(one(), one()) } },
    )
  })
})

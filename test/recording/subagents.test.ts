import { describe, expect, test } from 'vitest'
import { assistantLine, GITHUB_TEAM, recordingForTest, SESSION } from './recordingForTest.ts'

// A subagent's turns (spec #489, ADR 0010 as #596 proposes to amend it): read with the session that ran it, from
// `<session>/subagents/agent-<id>.jsonl` beside its transcript, under the session's id; on the ticket its meta file's
// `worktreeBranch` names, else its own `gitBranch`'s; held, all of them, where the meta file can't tell its worktree.
const at = recordingForTest()

const WORKTREE_SESSION = '00000000-0000-4000-8000-000000000004'
const ticket = (ref: string) => ({ tracker: 'github', project: 'acme/shop', ref })

/** The ledger's lines: each one's session and ticket ref, or null where it names none. */
async function ledger() {
  return (await at.open().lines()).map((line) => [line['gen_ai.conversation.id'], line['forecaster.ticket']?.ref ?? null])
}

/** A session on `branch` with one response of its own, and its transcript's path. */
function sessionOn(branch: string): string {
  return at.transcript(SESSION, [assistantLine({ gitBranch: branch })])
}

/** A subagent's response `id`, on `branch`, as its transcript records it: under the session's id, a sidechain. */
const subagentLine = (id: string, branch: string) =>
  assistantLine({ gitBranch: branch, isSidechain: true, agentId: 'a1', message: { ...messageOf(assistantLine()), id } })

describe('a subagent’s ticket', () => {
  test('a worktree subagent on agent/486-… records on 486 while its session runs on spec/228, under the session’s id', async () => {
    at.remote('https://github.com/acme/shop.git')
    await at.open().setTeams([GITHUB_TEAM])

    const recorded = await at.open().record(at.session(at.fixtureFolder('worktree-subagent', WORKTREE_SESSION), WORKTREE_SESSION))

    expect(recorded).toEqual({ status: 'recorded', written: 3, held: 0, lost: 0 })
    expect((await at.open().lines()).map((line) => [line['gen_ai.conversation.id'], line['forecaster.ticket']])).toEqual([
      [WORKTREE_SESSION, ticket('228')],
      [WORKTREE_SESSION, ticket('486')],
      [WORKTREE_SESSION, ticket('486')],
    ])
  })

  test('a subagent naming no worktree goes by its gitBranch', async () => {
    at.remote('https://github.com/acme/shop.git')
    await at.open().setTeams([GITHUB_TEAM])
    const session = sessionOn('spec/228')
    at.subagent(session, 'a1', [subagentLine('msg_2', '301-search')], { agentType: 'Explore' })

    await at.open().record(at.session(session))

    expect(await ledger()).toEqual([
      [SESSION, '228'],
      [SESSION, '301'],
    ])
  })

  test.each([
    ['lands on the session’s ticket', 'spec/228', '228'],
    ['is recorded with no ticket when the session’s branch names none either', 'main', null],
  ])('a worktree subagent whose branch names no ticket %s', async (_, branch, ref) => {
    at.remote('https://github.com/acme/shop.git')
    await at.open().setTeams([GITHUB_TEAM])
    const session = sessionOn(branch)
    at.subagent(session, 'a1', [subagentLine('msg_2', branch)], { worktreePath: '/w/agent-a1', worktreeBranch: 'worktree-agent-a1', spawnedWithWorktree: true })

    await at.open().record(at.session(session))

    expect(await ledger()).toEqual([
      [SESSION, ref],
      [SESSION, ref],
    ])
  })
})

describe('a subagent held, not guessed', () => {
  test.each([
    ['missing', undefined],
    ['not JSON', '{"worktreeBra'],
    ['not a JSON object', '["agent/486-cost"]'],
    ['naming a worktree path but no worktreeBranch', { worktreePath: '/w/agent-a1' }],
    ['spawned with a worktree but no worktreeBranch', { spawnedWithWorktree: true }],
    ['naming a blank worktreeBranch', { worktreeBranch: '' }],
    ['naming a worktree whose worktreeBranch isn’t text', { worktreePath: '/w/agent-a1', worktreeBranch: 486 }],
  ])('a meta file %s holds the subagent’s turns, the session’s own written; each later read retries them', async (_, meta) => {
    at.remote('https://github.com/acme/shop.git')
    await at.open().setTeams([GITHUB_TEAM])
    const session = sessionOn('spec/228')
    const subagent = at.subagent(session, 'a1', [subagentLine('msg_2', 'spec/228'), subagentLine('msg_3', 'spec/228')], meta)

    const first = await at.open().record(at.session(session))
    const again = await at.open().record(at.session(session))
    at.meta(subagent, { worktreePath: '/w/agent-a1', worktreeBranch: 'agent/486-cost', spawnedWithWorktree: true })
    const told = await at.open().record(at.session(session))

    expect([first, again, told]).toEqual([
      { status: 'recorded', written: 1, held: 2, lost: 0 },
      { status: 'recorded', written: 0, held: 2, lost: 0 },
      { status: 'recorded', written: 2, held: 0, lost: 0 },
    ])
    expect(await ledger()).toEqual([
      [SESSION, '228'],
      [SESSION, '486'],
      [SESSION, '486'],
    ])
  })

  test('a subagent’s turns past its own cursor are read once its file grows, as a session’s are', async () => {
    const session = sessionOn('main')
    const subagent = at.subagent(session, 'a1', [subagentLine('msg_2', 'main')], { agentType: 'Explore' })
    await at.open().record(at.session(session))
    at.append(subagent, [subagentLine('msg_3', 'main')])

    expect(await at.open().record(at.session(session))).toMatchObject({ written: 1 })
    expect(await at.open().lines()).toHaveLength(3)
  })
})

/** The `message` of an assistant line, to lay fields over. */
function messageOf(line: string): Record<string, unknown> {
  return (JSON.parse(line) as { message: Record<string, unknown> }).message
}

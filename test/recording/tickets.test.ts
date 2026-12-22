import { chmodSync, existsSync, writeFileSync } from 'node:fs'
import { hostname, userInfo } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { assistantLine, GITHUB_TEAM, JIRA_TEAM, recordingForTest } from './recordingForTest.ts'

// Which ticket a line names (spec #489, ADR 0010 as #596 proposes to amend it): the ticket its turn's branch names, by
// the branch rule, on GitHub only within the connected repo, on Jira whatever the repo; else none. And what a line
// never carries: the branch is read, never kept.
const at = recordingForTest()

/** A transcript of one response per branch, each its own message; its path. */
function onBranches(branches: readonly string[]): string {
  return at.transcript(
    'branches',
    branches.map((gitBranch, i) => {
      const message = (JSON.parse(assistantLine()) as { message: Record<string, unknown> }).message
      return assistantLine({ gitBranch, message: { ...message, id: `msg_${i}` } })
    }),
  )
}

/** The ticket each line of the ledger names, in the order written; none where it names none. */
async function ticketsOf(branches: readonly string[]) {
  await at.open().record(at.session(onBranches(branches)))
  return (await at.open().lines()).map((line) => line['forecaster.ticket'] ?? null)
}

describe('on GitHub, in the connected repo', () => {
  test('a session switching branches labels each line with its branch’s ticket; main and a detached HEAD name none', async () => {
    at.remote('https://github.com/acme/shop.git')
    await at.open().setTeams([GITHUB_TEAM])

    const tickets = await ticketsOf(['214-checkout', 'main', 'feature/215-cart', 'HEAD'])

    expect(tickets).toEqual([{ tracker: 'github', project: 'acme/shop', ref: '214' }, null, { tracker: 'github', project: 'acme/shop', ref: '215' }, null])
  })

  test.each([
    ['release/2026-12/214', '2026'],
    ['v2/214', '214'],
    ['fix-214', null],
    ['0-zero', null],
  ])('the branch %s names the first number at its start or after a /: %s', async (branch, ref) => {
    at.remote('git@github.com:Acme/Shop.git')
    await at.open().setTeams([GITHUB_TEAM])

    const [ticket] = await ticketsOf([branch])

    expect(ticket).toEqual(ref === null ? null : { tracker: 'github', project: 'acme/shop', ref })
  })

  test.each([
    ['a repo no team connects', 'https://github.com/someone/else.git'],
    ['a remote on another host', 'https://gitlab.com/acme/shop.git'],
    ['no remote', undefined],
  ])('a session in %s is recorded with no ticket and no project', async (_, remote) => {
    if (remote) at.remote(remote)
    await at.open().setTeams([GITHUB_TEAM])

    expect(await ticketsOf(['214-checkout'])).toEqual([null])
  })

  test.each(['https://dev@github.com/acme/shop.git', 'https://dev:secret@github.com/acme/shop.git'])(
    'a remote naming who signs in is the connected repo: %s',
    async (remote) => {
      at.remote(remote)
      await at.open().setTeams([GITHUB_TEAM])

      expect(await ticketsOf(['214-checkout'])).toMatchObject([{ ref: '214' }])
    },
  )

  test('before the app writes any teams, every line names no ticket', async () => {
    at.remote('https://github.com/acme/shop')

    expect(await ticketsOf(['214-checkout'])).toEqual([null])
  })
})

describe('a session whose checkout is gone, or hostile', () => {
  afterEach(() => vi.unstubAllEnvs())

  /** The ticket of a session on 214-checkout that ran in `cwd`. */
  async function ticketIn(cwd: string) {
    at.remote('https://github.com/acme/shop.git')
    await at.open().setTeams([GITHUB_TEAM])
    await at.open().record({ transcript: { ...at.session(onBranches(['214-checkout'])).transcript, cwd } })
    return (await at.open().lines())[0]?.['forecaster.ticket']?.ref
  }

  test('a removed worktree of Claude Code’s own is read as the repo it was in', async () => {
    expect(await ticketIn(join(at.repo, '.claude/worktrees/214-checkout'))).toBe('214')
  })

  test.each(['vendor/clone', '.claude/worktrees/a/vendor/clone'])('a removed folder that may have been another repo names none: %s', async (gone) => {
    expect(await ticketIn(join(at.repo, gone))).toBeUndefined()
  })

  test('a removed worktree whose repo is gone too names no ticket, not a repo further out’s', async () => {
    expect(await ticketIn(join(at.repo, 'gone/.claude/worktrees/214-checkout'))).toBeUndefined()
  })

  test('neither a git in the session’s folder nor its repo’s config is run', async () => {
    const ran = join(at.repo, 'ran')
    writeFileSync(join(at.repo, 'git'), `#!/bin/sh\ntouch '${ran}'\n`)
    chmodSync(join(at.repo, 'git'), 0o755)
    writeFileSync(join(at.repo, '.git/config'), `[core]\n\tfsmonitor = touch '${ran}'\n\tpager = touch '${ran}'\n[alias]\n\tconfig = !touch '${ran}'\n`)
    vi.stubEnv('PATH', `.:${process.env.PATH}`)

    await at.open().setTeams([GITHUB_TEAM])
    await at.open().record(at.session(onBranches(['214-checkout'])))

    expect(existsSync(ran)).toBe(false)
  })
})

describe('on Jira', () => {
  test('a branch naming a connected project’s key is on that issue, whatever the repo; another project’s key names none', async () => {
    at.remote('https://github.com/someone/else.git')
    await at.open().setTeams([JIRA_TEAM])

    const tickets = await ticketsOf(['feature/OPS-9-then-SHOP-123-pay', 'OTHER-5', 'shop-7'])

    expect(tickets).toEqual([{ tracker: 'jira', site: 'acme.atlassian.net', project: 'SHOP', ref: 'SHOP-123' }, null, null])
  })
})

test('with a Jira team listed before a GitHub team, each branch names its own tracker’s ticket', async () => {
  at.remote('https://github.com/acme/shop.git')
  await at.open().setTeams([JIRA_TEAM, GITHUB_TEAM])

  expect(await ticketsOf(['214-checkout', 'SHOP-3-pay'])).toMatchObject([
    { tracker: 'github', ref: '214' },
    { tracker: 'jira', ref: 'SHOP-3' },
  ])
})

describe('never on a line', () => {
  test('every key of every line is a ledger key, and no value holds the branch, a path, the remote, content or who ran it', async () => {
    const remote = 'https://github.com/acme/shop.git'
    at.remote(remote)
    await at.open().setTeams([GITHUB_TEAM, JIRA_TEAM])
    const branches = ['214-customer-acme-incident', 'customer-globex-outage', 'main', 'HEAD', 'SHOP-3-private-name']
    const path = onBranches(branches)

    await at.open().record(at.session(path))

    const lines = at
      .read('usage/2026-12.jsonl')
      .trimEnd()
      .split('\n')
      .map((line) => JSON.parse(line) as Record<string, unknown>)
    expect(lines).toHaveLength(5)
    const never = [
      ...branches.filter((branch) => branch.length > 5),
      remote,
      'acme/shop.git',
      at.repo,
      path,
      'secret-project',
      'secret answer',
      'secret prompt',
    ]
    for (const line of lines) {
      expect(Object.keys(line).every((key) => LEDGER_KEYS.includes(key))).toBe(true)
      const values = valuesOf(line)
      expect(values.filter((value) => never.some((text) => value.includes(text)))).toEqual([])
      expect(values.filter((value) => value === hostname() || value === userInfo().username)).toEqual([])
    }
  })
})

/** The keys a ledger line may have, version 1 (docs/design/usage-record.schema.json). */
const LEDGER_KEYS = [
  'forecaster.record.version',
  'forecaster.record.id',
  'forecaster.record.kind',
  'forecaster.recorder',
  'time',
  'forecaster.recorded_at',
  'forecaster.harness.name',
  'forecaster.harness.version',
  'gen_ai.provider.name',
  'gen_ai.response.model',
  'gen_ai.request.reasoning.level',
  'gen_ai.conversation.id',
  'gen_ai.usage.input_tokens',
  'gen_ai.usage.cache_read.input_tokens',
  'gen_ai.usage.cache_write.input_tokens',
  'gen_ai.usage.output_tokens',
  'gen_ai.usage.reasoning.output_tokens',
  'forecaster.usage.cache_write_1h.input_tokens',
  'forecaster.speed',
  'forecaster.ticket',
]

/** Every value in `fields`, nested ones too, as text. */
function valuesOf(fields: unknown): string[] {
  if (typeof fields !== 'object' || fields === null) return [String(fields)]
  return Object.values(fields).flatMap(valuesOf)
}

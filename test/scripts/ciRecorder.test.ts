import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'

// The CI recorder as built (dist/ciRecorder.js, built by the global setup), run with Node as the pasted GitHub Actions
// step runs it, over a runner's Claude Code folder: a session on a detached HEAD. Which ticket a turn is on, and what
// posts, is recording/'s, tested at test/recording/; here, that the built copy records, says what it left unposted, and
// exits 0 with a warning whatever goes wrong. No post reaches GitHub: each goes through a proxy that isn't there.

const built = new URL('../../dist/ciRecorder.js', import.meta.url).pathname
const SESSION = '00000000-0000-4000-8000-000000000031'

let dir = ''
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'forecaster-ci-'))
  mkdirSync(join(dir, 'runner-temp'))
  // the runner's checkout, of the job's repo
  mkdirSync(join(dir, 'checkout'))
  execFileSync('git', ['init', '-q'], { cwd: join(dir, 'checkout') })
  execFileSync('git', ['config', 'remote.origin.url', 'https://github.com/acme/shop'], { cwd: join(dir, 'checkout') })
  // a headless run's session, as Claude Code writes it on a runner: its checkout's HEAD detached
  const project = join(dir, 'home', '.claude', 'projects', '-home-runner-work-shop-shop')
  mkdirSync(project, { recursive: true })
  const line = (msg: string, at: string) =>
    JSON.stringify({
      type: 'assistant',
      sessionId: SESSION,
      timestamp: at,
      version: '2.1.331',
      gitBranch: 'HEAD',
      cwd: join(dir, 'checkout'),
      entrypoint: 'sdk-cli',
      effort: 'high',
      requestId: `req_${msg}`,
      message: {
        id: msg,
        role: 'assistant',
        model: 'claude-opus-5-5',
        content: [{ type: 'text', text: 'the secret answer' }],
        usage: { input_tokens: 2, cache_creation_input_tokens: 100, cache_read_input_tokens: 1000, output_tokens: 50 },
      },
    })
  writeFileSync(join(project, `${SESSION}.jsonl`), `${line('msg_a', '2026-12-20T05:00:00.000Z')}\n${line('msg_b', '2026-12-20T05:00:01.000Z')}\n`)
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

/** Runs the built recorder with the runner's environment and `env` over it: its exit status and all it printed. */
function recorder(env: Record<string, string | undefined> = {}) {
  const run = spawnSync(process.execPath, [built], {
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH,
      HOME: join(dir, 'home'),
      RUNNER_TEMP: join(dir, 'runner-temp'),
      GITHUB_REPOSITORY: 'acme/shop',
      GITHUB_TOKEN: 'ghs_job-token',
      // every post goes through a proxy nothing listens on, so none leaves this computer
      NODE_USE_ENV_PROXY: '1',
      HTTPS_PROXY: 'http://127.0.0.1:9',
      ...env,
    },
  })
  return { status: run.status, printed: run.stdout + run.stderr }
}

test('with neither an issue input nor a pull request’s branch, it records the job’s 2 lines, posts none and says so', () => {
  const run = recorder()

  expect(run).toEqual({
    status: 0,
    printed:
      'Forecaster recorded 2 lines from this job’s Claude Code sessions, and posted 0 usage comments to their tickets.\n' +
      '2 lines named no ticket, and were left unposted.\n',
  })
  // the job's ledger goes with it
  expect(readdirSync(join(dir, 'runner-temp'))).toEqual([])
})

test('a ticket’s comment that can’t post is a warning, and it exits 0', () => {
  const run = recorder({ FORECASTER_ISSUE: '214' })

  expect(run.status).toBe(0)
  expect(run.printed).toContain('Forecaster recorded 2 lines from this job’s Claude Code sessions, and posted 0 usage comments')
  expect(run.printed).toContain('::warning title=Forecaster CI recorder::1 usage comment didn’t post.')
  expect(run.printed).not.toContain('named no ticket')
})

test.each([
  ['no repo', { GITHUB_REPOSITORY: undefined }, 'GITHUB_REPOSITORY doesn’t name a repo'],
  ['no token', { GITHUB_TOKEN: undefined }, 'No GITHUB_TOKEN was given'],
  ['a temporary folder it can’t make', { RUNNER_TEMP: '/dev/null/nowhere' }, 'Nothing more was recorded'],
])('with %s it warns, and exits 0', (_, env, said) => {
  const run = recorder(env)

  expect(run.status).toBe(0)
  expect(run.printed).toContain(`::warning title=Forecaster CI recorder::${said}`)
})

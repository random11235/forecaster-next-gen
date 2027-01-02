import { spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { workflowEnv } from './workflowConfig.ts'

const SCRIPT = fileURLToPath(new URL('../checkSandbox.sh', import.meta.url))
const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8')

/** One job of a workflow's text, from its key to the next job's. */
const job = (workflow: string, name: string): string => {
  const lines = workflow.split('\n')
  const start = lines.indexOf(`  ${name}:`)
  const end = lines.findIndex((line, at) => at > start && /^ {2}[a-z-]+:/.test(line))
  return lines.slice(start, end === -1 ? undefined : end).join('\n')
}

/**
 * Runs the script with `args` and a stand-in `bwrap`, first on PATH, that records its arguments, one to a line, and
 * with a stand-in /proc in which this process, the script's parent, is a shell whose parent is `worker`, a program at
 * that path under the runner's directory.
 */
function run(args: string[], worker: string | null = 'runner/bin/Runner.Worker', env: Record<string, string> = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'check-sandbox-')))
  const program = (path: string) => {
    mkdirSync(join(dir, path, '..'), { recursive: true })
    writeFileSync(join(dir, path), '')
    return join(dir, path)
  }
  const process_ = (pid: number, exe: string, parent: number) => {
    mkdirSync(join(dir, 'proc', String(pid)), { recursive: true })
    symlinkSync(program(exe), join(dir, 'proc', String(pid), 'exe'))
    writeFileSync(join(dir, 'proc', String(pid), 'status'), `Name:\tx\nPid:\t${pid}\nPPid:\t${parent}\n`)
  }
  process_(process.pid, 'usr/bin/bash', 7)
  if (worker) process_(7, worker, 1)
  else process_(7, 'usr/bin/sshd', 1)
  mkdirSync(join(dir, 'bin'))
  writeFileSync(join(dir, 'bin/bwrap'), `#!/usr/bin/env bash\nprintf '%s\\n' "$@" > "${dir}/args"\n`)
  chmodSync(join(dir, 'bin/bwrap'), 0o755)
  const result = spawnSync('bash', [SCRIPT, ...args], {
    encoding: 'utf8',
    env: {
      PATH: `${dir}/bin:${process.env.PATH ?? ''}`,
      SANDBOX_PROC: join(dir, 'proc'),
      GITHUB_WORKSPACE: '/work/repo',
      CHECK_BASE: 'origin/main',
      INSTALL_COMMAND: 'npm ci',
      CHECK_COMMAND: 'npm run a && npm run b',
      ...env,
    },
  })
  let bwrap: string[] = []
  try {
    bwrap = readFileSync(join(dir, 'args'), 'utf8').trimEnd().split('\n')
  } catch {
    // bwrap never ran
  }
  return { status: result.status, stderr: result.stderr, bwrap, dir }
}

describe('factory/checkSandbox.sh', () => {
  test('`check` installs, then runs the check, and runs it a second time if it fails, saying so', () => {
    const { status, bwrap } = run(['check'])

    expect(status).toBe(0)
    expect(bwrap.slice(-3)).toEqual([
      'sh',
      '-c',
      "npm ci && { { npm run a && npm run b; } || { echo '::warning::The check failed once, so it runs a second time before the job fails'; npm run a && npm run b; }; }",
    ])
  })

  test('`run <command>` runs that command in the same sandbox', () => {
    const check = run(['check'])
    const other = run(['run', 'npm test'])

    expect(other.bwrap.slice(-3)).toEqual(['sh', '-c', 'npm test'])
    expect(other.bwrap.slice(0, -1).map((arg) => arg.replace(other.dir, ''))).toEqual(check.bwrap.slice(0, -1).map((arg) => arg.replace(check.dir, '')))
  })

  // the wall factory.yml's header describes: a change here is a change to what an agent's code can reach
  test('the sandbox clears the environment, hides the runner, its home and /run, and leaves only the checkout writable', () => {
    const { bwrap, dir } = run(['check'])

    expect(bwrap.slice(0, -3).join(' ')).toBe(
      '--die-with-parent --unshare-all --share-net --clearenv --ro-bind / / --dev /dev --proc /proc --tmpfs /tmp --dir /tmp/home ' +
        '--tmpfs /home --tmpfs /run --ro-bind-try /run/systemd/resolve /run/systemd/resolve ' +
        `--tmpfs ${dir}/runner ` +
        '--bind /work/repo /work/repo --chdir /work/repo ' +
        '--setenv HOME /tmp/home --setenv PATH /opt/node/bin:/usr/bin:/bin --setenv CI true --setenv CHECK_BASE origin/main',
    )
  })

  test('with no Runner.Worker among its ancestors it fails, and starts no sandbox', () => {
    const { status, stderr, bwrap } = run(['check'], null)

    expect(status).toBe(1)
    expect(stderr).toContain("::error::No Runner.Worker among this step's ancestors")
    expect(bwrap).toEqual([])
  })

  test.each([
    ['no mode', [], {}],
    ['`run` with no command', ['run'], {}],
    ['`check` with no CHECK_COMMAND', ['check'], { CHECK_COMMAND: '' }],
    ['no CHECK_BASE', ['check'], { CHECK_BASE: '' }],
  ])('%s fails, and starts no sandbox', (_, args, env) => {
    const { status, bwrap } = run(args, 'runner/bin/Runner.Worker', env)

    expect(status).not.toBe(0)
    expect(bwrap).toEqual([])
  })
})

describe('the workflows that run it', () => {
  const factory = read('../../.github/workflows/factory.yml')
  const smoke = read('../../.github/workflows/factory-smoke.yml')

  // The ticket's commits could change the checkout's copy, so factory.yml's check keeps the default branch's, where
  // bwrap's tmpfs on /home hides it from the code it runs
  test("factory.yml's check runs the default branch's copy, kept before the ticket's commits are checked out", () => {
    const check = job(factory, 'check')
    const kept = check.indexOf('cp factory/checkSandbox.sh "$RUNNER_TEMP/checkSandbox.sh"')

    expect(kept).toBeGreaterThan(check.indexOf('actions/download-artifact'))
    expect(kept).toBeLessThan(check.indexOf('checkout --quiet "$BRANCH"'))
    expect(check).toContain('CHECK_BASE="origin/$BASE" bash "$RUNNER_TEMP/checkSandbox.sh" check\n')
    expect(factory).not.toMatch(/^\s+bwrap --die-with-parent/m)
  })

  test('the scheduled check runs on a schedule, on a push that changes the workflows or the factory, and by hand', () => {
    const on = smoke.slice(smoke.indexOf('\non:\n'), smoke.indexOf('\npermissions:\n'))

    expect(on).toMatch(/\n {2}schedule:\n {4}- cron: '\d+ \d+ \* \* \*'\n/)
    expect(on).toContain("\n  push:\n    branches: [main]\n    paths: ['.github/workflows/**', 'factory/**']\n")
    expect(on).toContain('\n  workflow_dispatch:\n')
  })

  test('the scheduled check runs the config’s commands through the script, and the tests check:ci runs for the reports', () => {
    const check = job(smoke, 'check')
    const env = workflowEnv('factory-smoke.yml')
    const scripts = (JSON.parse(read('../../package.json')) as { scripts: Record<string, string> }).scripts

    expect(env.CHECK_COMMAND).toBe(workflowEnv().CHECK_COMMAND)
    expect(scripts['check:ci']?.endsWith(` && ${env.TEST_COMMAND}`)).toBe(true)
    expect(check).toContain('run: bash factory/checkSandbox.sh check\n')
    expect(check).toContain('bash factory/checkSandbox.sh run "$TEST_COMMAND -- $REPORTERS=$REPORTS/sandbox.json"')
    expect(check).toContain('$TEST_COMMAND -- $REPORTERS="$REPORTS/runner.json"')
    expect(check).toContain('run: node factory/sandboxSkipsRun.ts "$REPORTS/sandbox.json" "$REPORTS/runner.json"\n')
    expect(check).not.toMatch(/^\s+bwrap /m)
  })

  // the agent's smoke test spends the owner's model usage, so only a run by hand starts it
  test('the scheduled check holds no secret and installs no Claude Code, and only a run by hand starts the agent', () => {
    const check = job(smoke, 'check')

    expect(check).not.toMatch(/secrets\.|CLAUDE|claude(?!-code: false)/)
    expect(check).toContain('      - uses: ./factory/actions/sandbox\n        with:\n          claude-code: false\n')
    expect(check).not.toMatch(/^ {4}(if|permissions):/m)
    expect(job(smoke, 'smoke')).toContain("\n    if: github.event_name == 'workflow_dispatch' && inputs.agent\n")
  })
})

import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

const WRAPPER = fileURLToPath(new URL('../ghRead.sh', import.meta.url))

/** One try of the fake `gh`: what it prints to stdout and stderr, and its exit status. */
interface Try {
  out: string
  err: string
  status: number
}

/**
 * Runs the wrapper with `args` against a fake `gh` that answers each call with the next of `tries`, and a fake `sleep`
 * that waits for nothing, both first on PATH. Gives what the wrapper printed and exited with, the arguments each `gh`
 * call got, and each sleep's seconds.
 */
function run(tries: Try[], args = ['api', 'repos/o/r/issues/1']) {
  const dir = mkdtempSync(join(tmpdir(), 'gh-read-'))
  tries.forEach(({ out, err, status }, at) => {
    writeFileSync(join(dir, `out.${at + 1}`), out)
    writeFileSync(join(dir, `err.${at + 1}`), err)
    writeFileSync(join(dir, `status.${at + 1}`), String(status))
  })
  const fake = (name: string, body: string) => {
    writeFileSync(join(dir, name), `#!/usr/bin/env bash\n${body}\n`)
    chmodSync(join(dir, name), 0o755)
  }
  fake(
    'gh',
    `n=$(( $(cat "${dir}/calls" 2>/dev/null || echo 0) + 1 )); echo "$n" > "${dir}/calls"
printf '%s\\n' "$*" >> "${dir}/args"
cat "${dir}/out.$n"; cat "${dir}/err.$n" >&2; exit "$(cat "${dir}/status.$n")"`,
  )
  fake('sleep', `printf '%s\\n' "$1" >> "${dir}/sleeps"`)
  const result = spawnSync(WRAPPER, args, { encoding: 'utf8', env: { ...process.env, PATH: `${dir}:${process.env.PATH ?? ''}` } })
  const lines = (name: string) => {
    try {
      return readFileSync(join(dir, name), 'utf8').trim().split('\n')
    } catch {
      return []
    }
  }
  return { stdout: result.stdout, stderr: result.stderr, status: result.status, calls: lines('args'), sleeps: lines('sleeps') }
}

const ok = (out: string): Try => ({ out, err: '', status: 0 })
const badGateway: Try = { out: '', err: 'gh: Server Error (HTTP 502)\n', status: 1 }
const notFound: Try = { out: '{"message":"Not Found","status":"404"}', err: 'gh: Not Found (HTTP 404)\n', status: 1 }

test('a call that succeeds runs once, with its arguments unchanged, and gives its output', () => {
  const args = ['api', '--paginate', '--slurp', 'repos/o/r/issues/1/comments', '--jq', '.[] | .body']
  const result = run([ok('[[1]]\n')], args)

  expect(result).toMatchObject({ stdout: '[[1]]\n', stderr: '', status: 0, sleeps: [] })
  expect(result.calls).toEqual([args.join(' ')])
})

// On run 47719294054 a single 502 failed the ask job (#479)
test('a 502 then a success retries, and gives only the success’s output, once', () => {
  const result = run([{ ...badGateway, out: '[[1],' }, ok('[[1],[2]]\n')])

  expect(result).toMatchObject({ stdout: '[[1],[2]]\n', status: 0, sleeps: ['5'] })
  expect(result.calls).toHaveLength(2)
})

test('three 5xx fail after three tries, with backoff between, and the last try’s status, output and stderr', () => {
  const result = run([
    badGateway,
    { out: '', err: 'HTTP 503: Service Unavailable\n', status: 1 },
    { out: 'last', err: 'gh: Gateway Timeout (HTTP 504)\n', status: 4 },
  ])

  expect(result).toMatchObject({ stdout: 'last', status: 4, sleeps: ['5', '15'] })
  expect(result.stderr).toMatch(/gh: Gateway Timeout \(HTTP 504\)\n$/)
  expect(result.calls).toHaveLength(3)
})

// The collaborator-permission checks read a 404 as "not a collaborator"
test('a 404 fails after one try, exactly as gh did', () => {
  const result = run([notFound, ok('never')], ['api', 'repos/o/r/collaborators/someone/permission', '--jq', '.permission'])

  expect(result).toEqual({ stdout: notFound.out, stderr: notFound.err, status: 1, calls: [expect.any(String)], sleeps: [] })
})

test.each([
  'Get "https://api.github.com/repos/o/r": read tcp 10.0.0.1:1->140.82.0.1:443: read: connection reset by peer',
  'Post "https://api.github.com/graphql": dial tcp 140.82.0.1:443: connect: connection refused',
  'Get "https://api.github.com/repos/o/r": dial tcp: lookup api.github.com: no such host',
  'Get "https://api.github.com/repos/o/r": net/http: TLS handshake timeout',
  'Get "https://api.github.com/repos/o/r": dial tcp 140.82.0.1:443: i/o timeout',
  'Get "https://api.github.com/repos/o/r": unexpected EOF',
  'Get "https://api.github.com/repos/o/r": EOF',
  'Get "https://api.github.com/repos/o/r": dial tcp 140.82.0.1:443: connect: connection timed out',
  'Get "https://api.github.com/repos/o/r": dial tcp 140.82.0.1:443: connect: network is unreachable',
  'Get "https://api.github.com/repos/o/r": dial tcp: lookup api.github.com on 127.0.0.53:53: server misbehaving',
  'error connecting to api.github.com: Temporary failure in name resolution',
])('a network error retries: %s', (err) => {
  const result = run([{ out: '', err: `${err}\n`, status: 1 }, ok('{}')])

  expect(result).toMatchObject({ stdout: '{}', status: 0, sleeps: ['5'] })
})

test.each([
  ['a 4xx', { out: '', err: 'gh: Validation Failed (HTTP 422)\n', status: 1 }],
  // gh's own words for `--jq '.['`, which end as a dropped connection's do
  ['a --jq error', { out: '', err: 'failed to parse jq expression (line 1, column 3)\n    .[\n      ^  unexpected EOF\n', status: 1 }],
  ['bad arguments', { out: '', err: 'unknown flag: --nope\n', status: 1 }],
])('%s fails on the first try', (_, failure) => {
  const result = run([failure, ok('never')])

  expect(result).toEqual({ stdout: '', stderr: failure.err, status: 1, calls: [expect.any(String)], sleeps: [] })
})

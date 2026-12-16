import { readdirSync, readFileSync } from 'node:fs'
import { convertV4MiniflareOptions, Miniflare, Response as WorkerResponse, type Request as WorkerRequest } from 'miniflare'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { CannedGitHub, CLIENT_ID, CLIENT_SECRET, tokenKey } from './backendForTest.js'

// The Worker's script as `npm run build:web` bundles it (test/buildOnce.ts builds it before any test file), run in
// workerd with a local D1 holding the store's migrations and every request out of the Worker answered by a canned
// GitHub: an EM signs in, reads GitHub through the proxy, then signs out. The rest of Seam E runs the backend in Node; this shows the bundle runs where it
// is deployed, on D1, its settings read from the Worker's secrets.

const ORIGIN = 'https://forecaster.test'
const github = new CannedGitHub()
let worker: Miniflare

beforeAll(async () => {
  worker = new Miniflare(
    // Miniflare 5 takes its own config; Miniflare 4's options, converted, say this one more plainly
    convertV4MiniflareOptions({
      name: 'forecaster',
      modules: true,
      scriptPath: new URL('../../dist/backendWorker/worker.js', import.meta.url).pathname,
      compatibilityDate: '2026-12-01',
      d1Databases: { DB: 'forecaster' },
      ratelimits: { PROXY_LIMIT: { namespace_id: '1001', simple: { limit: 60, period: 60 } } },
      bindings: { GITHUB_CLIENT_ID: CLIENT_ID, GITHUB_CLIENT_SECRET: CLIENT_SECRET, TOKEN_KEY_V1: tokenKey('one') },
      outboundService: async (request: WorkerRequest) => {
        const body = request.method === 'POST' ? await request.text() : null
        const answer = await github.fetch(new Request(request.url, { method: request.method, headers: [...request.headers], body }))
        return new WorkerResponse(await answer.text(), { status: answer.status, headers: [...answer.headers] })
      },
    }),
  )
  const db = await worker.getD1Database('DB')
  const migrations = new URL('../../src/backend/migrations/', import.meta.url)
  for (const file of readdirSync(migrations).sort()) {
    // D1's exec takes one statement a line
    const sql = readFileSync(new URL(file, migrations), 'utf8').replace(/--.*$/gm, '').replace(/\s+/g, ' ')
    await db.exec(
      sql
        .split(';')
        .map((each) => each.trim())
        .filter(Boolean)
        .join(';\n'),
    )
  }
}, 60_000)

afterAll(async () => {
  await worker.dispose()
})

const cookies = new Map<string, string>()
async function sent(path: string, init: { method?: string; origin?: boolean } = {}) {
  const headers: Record<string, string> = { Cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join('; ') }
  if (init.origin) headers.Origin = ORIGIN
  const response = await worker.dispatchFetch(new URL(path, ORIGIN), { method: init.method ?? 'GET', headers, redirect: 'manual' })
  for (const line of response.headers.getSetCookie()) {
    const [, name = '', value = ''] = /^([^=]+)=([^;]*)/.exec(line) ?? []
    if (/Max-Age=0\b/.test(line)) cookies.delete(name)
    else cookies.set(name, value)
  }
  return response
}

const signedIn = async (): Promise<boolean> => ((await (await sent('/api/auth/session')).json()) as { signedIn: boolean }).signedIn

test('in workerd, an EM signs in with GitHub, reads through the proxy, then signs out', async () => {
  expect(await signedIn()).toBe(false)

  const started = await sent('/api/auth/start')
  await started.arrayBuffer()
  expect(started.status).toBe(302)
  const callback = await sent(github.authorised(started.headers.get('Location') ?? '', 4001))
  expect(callback.status).toBe(200)
  await callback.arrayBuffer()
  expect(await signedIn()).toBe(true)

  const read = await sent('/api/github/repos/random11235/forecaster-synthetic/labels?per_page=100')
  expect(read.status).toBe(200)
  expect(await read.json()).toEqual({ read: 'https://api.github.com/repos/random11235/forecaster-synthetic/labels?per_page=100' })
  expect(read.headers.get('Content-Type')).toBe('application/json')

  const signedOut = await sent('/api/auth/signout', { method: 'POST', origin: true })
  await signedOut.arrayBuffer()
  expect(signedOut.status).toBe(303)
  expect(await signedIn()).toBe(false)
}, 30_000)

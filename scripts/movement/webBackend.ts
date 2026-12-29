// The web build's page served as the Worker serves it, with a backend of the movement check's own (#651): it says the EM
// is signed in with GitHub, and answers the GitHub proxy (`/api/github/*`, #545) from a canned repo, so the web build's
// setup steps, its find box among them, are walked as the local app's are, with no GitHub, token or real data. The
// repo's epics are named as the local app's demo fixture names them, so one action finds the same choice on both. It
// runs in a process of its own, as the movement check drives the browser with calls that block its own.
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { fileURLToPath } from 'node:url'
import { stopApp } from '../localApp.ts'

/** The repo the Connect step connects to. */
export const CANNED_REPO = 'canned/repo'

const AREAS = ['onboarding', 'search', 'reporting', 'notifications', 'accounts', 'settings', 'exports', 'billing', 'admin', 'mobile']
/** The repo's top-level epics: "Epic: onboarding 1" to "Epic: mobile 2". */
const EPICS = [1, 2].flatMap((round) => AREAS.map((area, at) => ({ number: 200 + (round - 1) * AREAS.length + at, title: `Epic: ${area} ${round}` })))
const LABELS = ['bug', 'onboarding', 'reporting']
const MILESTONES = ['Launch']
const DAY_MS = 86_400_000

/** An issue as GitHub's search gives it. */
const issue = (number: number, title: string, closedDaysAgo?: number) => ({
  node_id: `I_${number}`,
  number,
  title,
  state: closedDaysAgo === undefined ? 'open' : 'closed',
  closed_at: closedDaysAgo === undefined ? null : new Date(Date.now() - closedDaysAgo * DAY_MS).toISOString(),
  html_url: `https://github.com/${CANNED_REPO}/issues/${number}`,
  labels: [],
  milestone: null,
})

/** The leaf tickets any query reads: five open, and nine finished over the last nine weeks. */
const LEAVES = [
  ...[0, 1, 2, 3, 4].map((at) => issue(300 + at, `Ticket ${300 + at}`)),
  ...[3, 10, 17, 24, 31, 38, 45, 52, 59].map((daysAgo, at) => issue(310 + at, `Ticket ${310 + at}`, daysAgo)),
]

/** Whether `title` holds every word of the search's `in:title` terms, quoted as the connector quotes them. */
const titleMatches = (title: string, q: string): boolean =>
  [...q.matchAll(/"([^"]+)"/g)].every(([, word]) => title.toLowerCase().includes((word ?? '').toLowerCase()))

/** Issue search: the top-level epics, those matching the title's words typed; no sub-epics; else the leaves, all on page one. */
function searched(q: string, page: number): unknown[] {
  if (page > 1) return []
  if (q.includes('no:parent-issue')) return EPICS.filter(({ title }) => titleMatches(title, q)).map(({ number, title }) => issue(number, title))
  if (q.includes('has:sub-issue')) return []
  return LEAVES
}

/** What the canned repo answers a read of GitHub's API at `path` with `params`, as the proxy forwards it. */
function github(path: string, params: URLSearchParams): { status: number; body: unknown } {
  const page = Number(params.get('page') ?? '1')
  const repo = `/repos/${CANNED_REPO}`
  if (path === repo) return { status: 200, body: { id: 1 } }
  if (path === `${repo}/labels`) return { status: 200, body: page > 1 ? [] : LABELS.map((name) => ({ name })) }
  if (path === `${repo}/milestones`) return { status: 200, body: page > 1 ? [] : MILESTONES.map((title) => ({ title })) }
  if (path === '/search/labels') {
    const text = (params.get('q') ?? '').toLowerCase()
    return { status: 200, body: { items: LABELS.filter((name) => name.includes(text)).map((name) => ({ name })) } }
  }
  if (path === '/search/issues') {
    const items = searched(params.get('q') ?? '', page)
    return { status: 200, body: { total_count: items.length, incomplete_results: false, items } }
  }
  return { status: 404, body: { message: 'Not Found' } }
}

/** The page served, at the URL it gives, and how to stop it. */
export interface WebBackend {
  url: string
  close(): Promise<void>
}

/**
 * Serves `page`, the Worker's page (dist/worker/index.html), at its root, with the canned backend, on a free port, in a
 * process of its own: resolves once it prints its URL.
 */
export async function serveWebPage(page: string): Promise<WebBackend> {
  const served = spawn(process.execPath, [fileURLToPath(import.meta.url), page], { stdio: ['ignore', 'pipe', 'inherit'] })
  const url = await new Promise<string>((resolve, reject) => {
    let output = ''
    served.stdout.on('data', (chunk: Buffer) => {
      output += chunk.toString()
      const match = output.match(/http:\/\/\S+\//)
      if (match) resolve(match[0])
    })
    served.once('exit', (code) => reject(new Error(`the web build's backend exited with ${code} before printing its URL`)))
  })
  return { url, close: () => stopApp(served) }
}

/** Serves `page` with the canned backend on a free port, printing its URL. */
function serve(page: string): void {
  const html = readFileSync(page)
  const server: Server = createServer((request, response) => {
    const { pathname, searchParams } = new URL(request.url ?? '/', 'http://localhost')
    const json = (status: number, body: unknown): void => {
      response.writeHead(status, { 'content-type': 'application/json' })
      response.end(JSON.stringify(body))
    }
    if (pathname === '/' || pathname === '/index.html') {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      response.end(html)
    } else if (pathname === '/api/auth/session') json(200, { signedIn: true })
    else if (pathname.startsWith('/api/github/')) {
      const { status, body } = github(pathname.slice('/api/github'.length), searchParams)
      json(status, body)
    } else json(404, { message: 'Not Found' })
  })
  server.listen(0, '127.0.0.1', () => {
    const address = server.address()
    if (address !== null && typeof address !== 'string') console.log(`http://127.0.0.1:${address.port}/`)
  })
}

const [, script, page] = process.argv
if (script === fileURLToPath(import.meta.url) && page) serve(page)

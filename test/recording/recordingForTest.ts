import { execFileSync } from 'node:child_process'
import { appendFileSync, copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { afterEach, beforeEach } from 'vitest'
import { openRecording, type Keychain, type Recording, type RecordingTeam, type Transport } from '../../src/recording/recording.js'
import { memoryKeychain } from '../../src/secrets/memorySecrets.js'

// What test/recording/'s tests share: recording/ opened on a real temp folder and a clock, a git repo for the session's
// `cwd` whose `remote.origin.url` a case sets, and transcripts: #596's fixtures, copied, or lines a case writes in the
// shape Claude Code 2.1.331 writes (test/recording/fixtures/transcripts/fork-session/, its first line).

/** The fixed instant the clock gives, unless a case moves it. */
export const NOW = '2026-12-20T09:00:00.000Z'

/** The session id of every fixture's source session, `…0001`. */
export const SESSION = '00000000-0000-4000-8000-000000000001'

/** A GitHub team on `acme/shop`, and a Jira team on SHOP. */
export const GITHUB_TEAM: RecordingTeam = { id: 'team-github', tracker: 'github', repo: 'acme/shop' }
export const JIRA_TEAM: RecordingTeam = { id: 'team-jira', tracker: 'jira', site: 'acme.atlassian.net', cloudId: 'cloud-1', projects: ['SHOP'] }

const FIXTURES = new URL('fixtures/transcripts/', import.meta.url)

/** One assistant entry, as Claude Code writes it, with `fields` laid over it; a field given as undefined is left out. */
export function assistantLine(fields: Record<string, unknown> = {}, usage: Record<string, unknown> = {}): string {
  const entry: Record<string, unknown> = {
    type: 'assistant',
    uuid: '00000000-0000-4000-a000-000000000001',
    isSidechain: false,
    sessionId: SESSION,
    timestamp: '2026-12-20T05:39:31.373Z',
    version: '2.1.331',
    gitBranch: '214-checkout',
    cwd: '/home/dev/secret-project',
    entrypoint: 'cli',
    effort: 'high',
    requestId: 'req_1',
    message: {
      id: 'msg_1',
      type: 'message',
      role: 'assistant',
      model: 'claude-opus-5-5',
      content: [{ type: 'text', text: 'the secret answer' }],
      usage: {
        input_tokens: 2,
        cache_creation_input_tokens: 100,
        cache_read_input_tokens: 1000,
        output_tokens: 50,
        iterations: [{ input_tokens: 2, output_tokens: 50, type: 'message' }],
        ...usage,
      },
    },
  }
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) delete entry[key]
    else entry[key] = value
  }
  return JSON.stringify(entry)
}

/** A fine-grained GitHub token, as a recording token is. */
export const PAT = 'github_pat_11AAAAAAA0abcdefghijklmnopqrstuvwxyz'

/** A response's line: its own message id, on `branch`, at `time`. */
export function line(id: string, { branch = '214-checkout', time = '2026-12-20T05:39:31.373Z', output = 50 } = {}): string {
  const entry = JSON.parse(assistantLine({ gitBranch: branch, timestamp: time, requestId: `req_${id}` }, { output_tokens: output })) as {
    message: { id: string }
  }
  entry.message.id = `msg_${id}`
  return JSON.stringify(entry)
}

/** The usage comment a post carried: its marker line, then its fields in a fenced JSON block. */
export function commentOf(post: { body: string } | undefined) {
  const [marker, , fence, ...rest] = (post?.body ?? '').split('\n')
  if (marker !== 'Forecaster usage record v2' || fence !== '```json') throw new Error(`not a v2 usage comment: ${post?.body}`)
  return JSON.parse(rest.slice(0, rest.indexOf('```')).join('\n')) as {
    version: number
    runId: string
    ticket: unknown
    timestamp: string
    models: { tokens: { output: number } }[]
  }
}

/** A fake tracker answering each post with the next of `statuses`, then 201. */
export const answering =
  (...statuses: (number | { status: number; body?: string; headers?: Record<string, string> })[]) =>
  async () => {
    const next = statuses.shift() ?? 201
    const { status, body = '{}', headers = {} } = typeof next === 'number' ? { status: next } : next
    return new Response(body, { status, headers })
  }

/** A user's entry, whose content no reader looks at. */
export const userLine = (): string => JSON.stringify({ type: 'user', sessionId: SESSION, message: { role: 'user', content: 'the secret prompt' } })

/** `keychain`, but refusing to delete anything, quoting what it holds as it does. */
export const refusingToDelete =
  (keychain: Keychain): Keychain =>
  (service, account) => {
    const item = keychain(service, account)
    return { ...item, deletePassword: async () => Promise.reject(new Error(`denied ${await item.getPassword()}`)) }
  }

/** `keychain`, but answering no delete, as one waiting for its owner to unlock it. */
export const neverDeleting =
  (keychain: Keychain): Keychain =>
  (service, account) => ({ ...keychain(service, account), deletePassword: () => new Promise(() => {}) })

/** A post the fake tracker was sent: where, the comment's text, the signal that aborts it, and the authorization it carried. */
export interface Post {
  url: string
  body: string
  signal: AbortSignal | undefined
  authorization: string | null
}

/** A fresh folder, repo and transcripts for each test of the calling file, removed after it. */
export function recordingForTest() {
  let dir = ''
  let now = NOW
  let keychain: Keychain = memoryKeychain()
  let posts: Post[] = []
  let answer: Transport = async () => new Response('{"id":1}', { status: 201 })
  beforeEach(() => {
    keychain = memoryKeychain()
    posts = []
    answer = async () => new Response('{"id":1}', { status: 201 })
    dir = mkdtempSync(join(tmpdir(), 'forecaster-recording-'))
    mkdirSync(join(dir, 'repo'))
    mkdirSync(join(dir, 'projects'))
    execFileSync('git', ['init', '-q'], { cwd: join(dir, 'repo') })
    now = NOW
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  const at = {
    /** The recording folder. */
    get folder() {
      return join(dir, 'recording')
    },
    /** The session's working tree. */
    get repo() {
      return join(dir, 'repo')
    },
    /** Recording, opened on the folder, the clock, the keychain (one in memory, unless a case swaps it) and the fake tracker. */
    open(): Recording {
      const transport: Transport = (url, init) => {
        posts.push({
          url,
          body: (JSON.parse(String(init?.body)) as { body: string }).body,
          signal: init?.signal ?? undefined,
          authorization: new Headers(init?.headers).get('authorization'),
        })
        return answer(url, init)
      }
      return openRecording({ folder: at.folder, clock: { now: () => now }, keychain, transport })
    },
    /** Every post the fake tracker was sent, in order. */
    get posts(): readonly Post[] {
      return posts
    },
    /** Sets how the fake tracker answers each post: 201 unless a case sets it. */
    answer(with_: Transport) {
      answer = with_
    },
    /** The clock's instant. */
    get now() {
      return now
    },
    /** Swaps the keychain recording is opened with. */
    useKeychain(other: Keychain) {
      keychain = other
    },
    /** Moves the clock. */
    setNow(instant: string) {
      now = instant
    },
    /** Sets the repo's `remote.origin.url`. */
    remote(url: string) {
      execFileSync('git', ['config', 'remote.origin.url', url], { cwd: at.repo })
    },
    /** A transcript of `lines`, each ended by a line end unless `cutOff` leaves the last without one; its path. */
    transcript(name: string, lines: readonly string[], { cutOff = false } = {}): string {
      const path = join(dir, 'projects', `${name}.jsonl`)
      writeFileSync(path, lines.map((line, i) => (cutOff && i === lines.length - 1 ? line : `${line}\n`)).join(''))
      return path
    },
    /** Appends `lines` to a transcript. */
    append(path: string, lines: readonly string[]) {
      appendFileSync(path, lines.map((line) => `${line}\n`).join(''))
    },
    /** A copy of one of #596's fixtures (`fork-session/…0001`), its path. */
    fixture(name: string): string {
      const path = join(dir, 'projects', name.replaceAll('/', '-'))
      copyFileSync(new URL(name, FIXTURES), path)
      return path
    },
    /** A copy of one of the fixtures' project folders (`worktree-subagent`), subagents' files and all; the path of `session`'s transcript in it. */
    fixtureFolder(name: string, session: string): string {
      const project = join(dir, 'projects', name)
      cpSync(new URL(`${name}/`, FIXTURES), project, { recursive: true })
      return join(project, `${session}.jsonl`)
    },
    /**
     * A subagent's transcript of `lines` beside the session's transcript `session`, as Claude Code writes it, in
     * `<session>/subagents/agent-<id>.jsonl`; and its meta file: `meta` as JSON, a text as it is, or none where undefined.
     */
    subagent(session: string, id: string, lines: readonly string[], meta: Record<string, unknown> | string | undefined): string {
      const folder = join(dirname(session), basename(session, '.jsonl'), 'subagents')
      mkdirSync(folder, { recursive: true })
      const path = join(folder, `agent-${id}.jsonl`)
      writeFileSync(path, lines.map((line) => `${line}\n`).join(''))
      if (meta !== undefined) writeFileSync(join(folder, `agent-${id}.meta.json`), typeof meta === 'string' ? meta : JSON.stringify(meta))
      return path
    },
    /** Writes a subagent's meta file, over the one there. */
    meta(subagent: string, meta: Record<string, unknown>) {
      writeFileSync(subagent.replace(/\.jsonl$/, '.meta.json'), JSON.stringify(meta))
    },
    /** The session-end of `transcript`, as the hook is given it. */
    session(transcript: string, sessionId = SESSION) {
      return { transcript: { sessionId, path: transcript, cwd: at.repo } }
    },
    /** A file in the folder, as text. */
    read(path: string): string {
      return readFileSync(join(at.folder, path), 'utf8')
    },
    /** Writes a file in the folder. */
    write(path: string, text: string) {
      mkdirSync(join(at.folder, path, '..'), { recursive: true })
      writeFileSync(join(at.folder, path), text)
    },
  }
  return at
}

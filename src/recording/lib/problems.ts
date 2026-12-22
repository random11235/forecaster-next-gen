import { join } from 'node:path'
import { readWhole, writeWhole, type FileRead } from './folder.js'

// `problems.json` (spec #489, the outbox; ADR 0013): what went wrong at each poster's last try, for the page. Each team
// whose recording token the keychain couldn't give: who tried, when, and what the keychain answered; how each poster's
// last try at posting a team's comments went; and each comment a ticket refused, with the tracker's answer. Written
// whole, inside one of the folder's turns. Version 2 always holds all three lists; version 1 (#605's and #606's) left
// `tries` and `refused` out where empty. Both are read; the app rewrites a version 1 file as version 2 when it starts.

/** Who tried: the hook, at a session's end, or the app. Each poster's last try is kept apart. */
export type Poster = 'hook' | 'app'

/** A team whose recording token a poster couldn't read from the keychain at its last try. */
export interface TokenUnread {
  team: string
  poster: Poster
  /** When it tried, a UTC instant. */
  at: string
  /** What the keychain answered, or that it didn't within its limit. */
  why: string
}

/**
 * How a poster's last try at a team's comments went: each it reached posted (a ticket refusing one aside, which is
 * noted apart); the tracker not answering in time; a rate limit; or the recording token refused, `status` saying how.
 */
export interface PostTry {
  team: string
  poster: Poster
  at: string
  outcome: 'posted' | 'unreachable' | 'rateLimited' | 'tokenRefused'
  status?: number
}

/** A comment its ticket refused, as the page lists it: the ticket as shown, and the tracker's answer. */
export interface TicketRefusal {
  runId: string
  team: string
  /** `acme/shop#214`, or a Jira issue's key. */
  ticket: string
  /** The tracker's status; none where the post was refused before it was sent. */
  status: number | null
  message: string
  at: string
}

export interface Problems {
  tokenUnread: TokenUnread[]
  tries: PostTry[]
  refused: TicketRefusal[]
}

/** The version of `problems.json` this reader knows, and writes. */
export const PROBLEMS_VERSION = 2

const problemsFile = (folder: string) => join(folder, 'problems.json')

export function readProblems(folder: string): Promise<FileRead<Problems>> {
  return readWhole(
    problemsFile(folder),
    (fields, version) => {
      if (version === PROBLEMS_VERSION && keysOf(fields) !== 'refused,tokenUnread,tries,version') return undefined
      const { tokenUnread, tries = [], refused = [] } = fields
      if (!Object.keys(fields).every((key) => ['version', 'tokenUnread', 'tries', 'refused'].includes(key))) return undefined
      if (!Array.isArray(tokenUnread) || !tokenUnread.every(isTokenUnread)) return undefined
      if (!Array.isArray(tries) || !tries.every(isPostTry) || !Array.isArray(refused) || !refused.every(isRefusal)) return undefined
      return { tokenUnread, tries, refused }
    },
    PROBLEMS_VERSION,
  )
}

/** Rewrites a `problems.json` of an older version as this version: whether there was one to. Runs inside one of the folder's turns. */
export async function migrateProblems(folder: string): Promise<boolean> {
  const read = await readProblems(folder)
  if (read.status !== 'read' || read.version === PROBLEMS_VERSION) return false
  await writeProblems(folder, read.value)
  return true
}

const writeProblems = (folder: string, problems: Problems): Promise<void> => writeWhole(problemsFile(folder), { ...problems }, PROBLEMS_VERSION)

/** A poster's try at a team's token: `unread` where it failed. With no poster, the token was saved anew or deleted, clearing every poster's note of the team. */
export interface TokenTry {
  team: string
  poster?: Poster
  unread?: TokenUnread
}

/** Notes each try, over that poster's last try at the team: what failed, and nothing where it read, or found no token. */
export function noteTokenReads(folder: string, tries: readonly TokenTry[]): Promise<void> {
  return noteProblems(folder, { tokens: tries })
}

/** What a try at posting came to, for the page: token reads, each team's try, refusals noted, and comments that left the queue. */
export interface ProblemNotes {
  tokens?: readonly TokenTry[]
  tries?: readonly PostTry[]
  refused?: readonly TicketRefusal[]
  /** Run ids of comments posted or removed, whose refusals go. */
  gone?: readonly string[]
}

/** Notes `notes` over the last: each poster's try at a team over its last; each refusal over the comment's last. */
export async function noteProblems(folder: string, notes: ProblemNotes): Promise<void> {
  const read = await readProblems(folder)
  // a file newer than this reader knows, or unreadable, is left as it is: nothing is noted over it
  if (read.status === 'newer' || read.status === 'unreadable') return
  const last: Problems = read.status === 'read' ? read.value : { tokenUnread: [], tries: [], refused: [] }
  const { tokens = [], tries = [], refused = [], gone = [] } = notes
  const replaced = (entry: TokenUnread) => tokens.some(({ team, poster }) => team === entry.team && (poster === undefined || poster === entry.poster))
  const tokenUnread = [...last.tokenUnread.filter((entry) => !replaced(entry)), ...tokens.flatMap(({ unread }) => (unread ? [unread] : []))]
  // a token saved anew or deleted (a token try with no poster) clears the team's tries too: the next try says how it goes
  const savedAnew = (entry: PostTry) => tokens.some(({ team, poster }) => team === entry.team && poster === undefined)
  const triedAgain = (entry: PostTry) => tries.some(({ team, poster }) => team === entry.team && poster === entry.poster)
  const triesKept = [...last.tries.filter((entry) => !triedAgain(entry) && !savedAnew(entry)), ...tries]
  const leaves = new Set([...gone, ...refused.map(({ runId }) => runId)])
  const refusedKept = [...last.refused.filter(({ runId }) => !leaves.has(runId)), ...refused]
  if (read.status === 'none' && tokenUnread.length === 0 && triesKept.length === 0 && refusedKept.length === 0) return
  await writeProblems(folder, { tokenUnread, tries: triesKept, refused: refusedKept })
}

const isInstant = (value: unknown): boolean => typeof value === 'string' && !Number.isNaN(Date.parse(value))
const isText = (value: unknown): boolean => typeof value === 'string' && value !== ''
const isPoster = (value: unknown): boolean => value === 'hook' || value === 'app'
const keysOf = (value: object): string => Object.keys(value).sort().join()

function isTokenUnread(value: unknown): value is TokenUnread {
  if (typeof value !== 'object' || value === null) return false
  const { team, poster, at, why } = value as Record<string, unknown>
  return keysOf(value) === 'at,poster,team,why' && isText(team) && isPoster(poster) && isInstant(at) && typeof why === 'string'
}

function isPostTry(value: unknown): value is PostTry {
  if (typeof value !== 'object' || value === null) return false
  const { team, poster, at, outcome, status } = value as Record<string, unknown>
  return (
    (keysOf(value) === 'at,outcome,poster,team' || (keysOf(value) === 'at,outcome,poster,status,team' && Number.isSafeInteger(status))) &&
    isText(team) &&
    isPoster(poster) &&
    isInstant(at) &&
    ['posted', 'unreachable', 'rateLimited', 'tokenRefused'].includes(outcome as string)
  )
}

function isRefusal(value: unknown): value is TicketRefusal {
  if (typeof value !== 'object' || value === null) return false
  const { runId, team, ticket, status, message, at } = value as Record<string, unknown>
  return (
    keysOf(value) === 'at,message,runId,status,team,ticket' &&
    isText(runId) &&
    isText(team) &&
    isText(ticket) &&
    (status === null || Number.isSafeInteger(status)) &&
    typeof message === 'string' &&
    isInstant(at)
  )
}

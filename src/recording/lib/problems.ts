import { join } from 'node:path'
import { readWhole, writeWhole, type FileRead } from './folder.js'

// `problems.json` (spec #489, the outbox): what went wrong at each poster's last try, for the page. So far, each team
// whose recording token the keychain couldn't give: who tried, when, and what the keychain answered. Written whole,
// `"version": 1`, inside one of the folder's turns.

/** Who tried to read the token: so far only the hook, at a session's end; the app's posting (#606) will try too. */
export type Poster = 'hook'

/** A team whose recording token a poster couldn't read from the keychain at its last try. */
export interface TokenUnread {
  team: string
  poster: Poster
  /** When it tried, a UTC instant. */
  at: string
  /** What the keychain answered, or that it didn't within its limit. */
  why: string
}

export interface Problems {
  tokenUnread: TokenUnread[]
}

const problemsFile = (folder: string) => join(folder, 'problems.json')

export function readProblems(folder: string): Promise<FileRead<Problems>> {
  return readWhole(problemsFile(folder), (fields) => {
    const { tokenUnread } = fields
    if (Object.keys(fields).sort().join() !== 'tokenUnread,version' || !Array.isArray(tokenUnread) || !tokenUnread.every(isTokenUnread)) return undefined
    return { tokenUnread }
  })
}

/** Notes each team's last try: `unread` where it failed, and none where it read, or found no token. */
export async function noteTokenReads(folder: string, tries: readonly { team: string; unread?: TokenUnread }[]): Promise<void> {
  const read = await readProblems(folder)
  // a file newer than this reader knows, or unreadable, is left to the page to say: nothing is noted over it
  if (read.status === 'newer' || read.status === 'unreadable') return
  const tried = new Set(tries.map(({ team }) => team))
  const kept = read.status === 'read' ? read.value.tokenUnread.filter(({ team }) => !tried.has(team)) : []
  const tokenUnread = [...kept, ...tries.flatMap(({ unread }) => (unread ? [unread] : []))]
  if (read.status === 'none' && tokenUnread.length === 0) return
  await writeWhole(problemsFile(folder), { tokenUnread })
}

function isTokenUnread(value: unknown): value is TokenUnread {
  if (typeof value !== 'object' || value === null) return false
  const { team, poster, at, why } = value as Record<string, unknown>
  return (
    Object.keys(value).sort().join() === 'at,poster,team,why' &&
    typeof team === 'string' &&
    team !== '' &&
    poster === 'hook' &&
    typeof at === 'string' &&
    !Number.isNaN(Date.parse(at)) &&
    typeof why === 'string'
  )
}

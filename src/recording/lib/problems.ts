import { join } from 'node:path'
import { readWhole, writeWhole, type FileRead } from './folder.js'

// `problems.json` (spec #489, the outbox): what went wrong at each poster's last try, for the page. So far, each team
// whose recording token the keychain couldn't give: who tried, when, and what the keychain answered. Written whole,
// `"version": 1`, inside one of the folder's turns.

/**
 * Who tried to read the token: the hook, at a session's end, or the app. Only the hook reads it yet; the app, when it
 * posts (#606), notes its own tries beside the hook's, each poster's last try kept apart.
 */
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

/** A poster's try at a team's token: `unread` where it failed. With no poster, the token was saved anew, clearing every poster's note of the team. */
export interface TokenTry {
  team: string
  poster?: Poster
  unread?: TokenUnread
}

/** Notes each try, over that poster's last try at the team: what failed, and nothing where it read, or found no token. */
export async function noteTokenReads(folder: string, tries: readonly TokenTry[]): Promise<void> {
  const read = await readProblems(folder)
  // a file newer than this reader knows, or unreadable, is left as it is: nothing is noted over it
  if (read.status === 'newer' || read.status === 'unreadable') return
  const replaced = (entry: TokenUnread) => tries.some(({ team, poster }) => team === entry.team && (poster === undefined || poster === entry.poster))
  const kept = read.status === 'read' ? read.value.tokenUnread.filter((entry) => !replaced(entry)) : []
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
    (poster === 'hook' || poster === 'app') &&
    typeof at === 'string' &&
    !Number.isNaN(Date.parse(at)) &&
    typeof why === 'string'
  )
}

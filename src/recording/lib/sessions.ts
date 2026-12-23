import { readdir } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { isSubagentTranscript } from './claudeCodeSubagents.js'
import { readWhole, writeWhole, type FileRead } from './folder.js'

// `sessions/` (spec #489): one file per session read, named by its session id, holding its cursor, each transcript
// file's lines read, by the transcript's path, and how many lines it skipped as lost. Written whole, `"version": 1`.

/** Where a session's reading stands. */
export interface SessionCursor {
  /** Each transcript file of the session, and how many of its lines were read past. */
  transcripts: { path: string; lines: number }[]
  /** Lines before a transcript's last that weren't JSON, skipped for good. */
  lost: number
}

const SESSION_ID = '[A-Za-z0-9_-]{1,128}'

/** A session id names its file, so it may hold only what a file name can. */
export const isSessionId = (id: string): boolean => new RegExp(`^${SESSION_ID}$`).test(id)

/** The path of the session's own transcript among those its cursor names, not a subagent's; none where it names none. */
export const ownTranscript = (cursor: SessionCursor): string | undefined => cursor.transcripts.find(({ path }) => !isSubagentTranscript(path))?.path

export const sessionFile = (folder: string, sessionId: string) => join(folder, 'sessions', `${sessionId}.json`)

/** The ids of every session read, by the files in `sessions/`, sorted; none where nothing was read yet. */
export async function sessionIds(folder: string): Promise<string[]> {
  try {
    const names = (await readdir(join(folder, 'sessions'))).filter((name) => new RegExp(`^${SESSION_ID}\\.json$`).test(name))
    return names.map((name) => basename(name, '.json')).sort()
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}

export function readSession(folder: string, sessionId: string): Promise<FileRead<SessionCursor>> {
  return readWhole(sessionFile(folder, sessionId), (fields) => {
    const { transcripts, lost } = fields
    if (Object.keys(fields).sort().join() !== 'lost,transcripts,version' || !isCount(lost) || !Array.isArray(transcripts)) return undefined
    if (!transcripts.every(isTranscriptCursor)) return undefined
    return { transcripts, lost }
  })
}

export const writeSession = (folder: string, sessionId: string, cursor: SessionCursor): Promise<void> =>
  writeWhole(sessionFile(folder, sessionId), { transcripts: cursor.transcripts, lost: cursor.lost })

function isTranscriptCursor(value: unknown): value is SessionCursor['transcripts'][number] {
  if (typeof value !== 'object' || value === null) return false
  const { path, lines } = value as Record<string, unknown>
  return Object.keys(value).sort().join() === 'lines,path' && typeof path === 'string' && path !== '' && isCount(lines)
}

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

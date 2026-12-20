import { randomUUID } from 'node:crypto'
import { link, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

// The recording folder's files (spec #489, "What the folder holds"): the ledger's month files are appended to; every
// other file is written whole, to a temporary name then renamed, and carries its own `"version": 1`, read strictly.
// Recording runs whole in one of the folder's turns: a lock file, which one older than 10 s no longer holds.

/** The version of each file written whole that this reader knows, and writes. */
export const FILE_VERSION = 1

/** A file written whole, read: its fields; none, where it isn't there; or why it stops a reader. */
export type FileRead<T> = { status: 'read'; value: T } | { status: 'none' } | { status: 'newer' | 'unreadable'; file: string }

/** How long a turn's lock holds, and how long a caller waits for one before giving up. */
const LOCK_HOLDS_MS = 10_000
const WAIT_TRIES = 100
const WAIT_MS = 50

/** The text of `path`, or none where it isn't there. */
export async function readIfThere(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if (isCode(error, 'ENOENT')) return undefined
    throw error
  }
}

/** A file written whole, its version checked, then its fields by `parse`, which gives none for fields it can't read. */
export async function readWhole<T>(path: string, parse: (fields: Record<string, unknown>) => T | undefined): Promise<FileRead<T>> {
  const text = await readIfThere(path)
  if (text === undefined) return { status: 'none' }
  let fields: unknown
  try {
    fields = JSON.parse(text)
  } catch {
    return { status: 'unreadable', file: path }
  }
  if (typeof fields !== 'object' || fields === null || Array.isArray(fields)) return { status: 'unreadable', file: path }
  const version = (fields as Record<string, unknown>).version
  if (typeof version === 'number' && Number.isSafeInteger(version) && version > FILE_VERSION) return { status: 'newer', file: path }
  const value = version === FILE_VERSION ? parse(fields as Record<string, unknown>) : undefined
  return value === undefined ? { status: 'unreadable', file: path } : { status: 'read', value }
}

/** Writes `fields` whole, with this version, to a temporary name and then over `path`, so no reader sees half of it. */
export async function writeWhole(path: string, fields: Record<string, unknown>): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  const temporary = `${path}.${randomUUID()}.tmp`
  await writeFile(temporary, `${JSON.stringify({ version: FILE_VERSION, ...fields }, null, 2)}\n`)
  await rename(temporary, path)
}

/**
 * Runs `work` in one of the folder's turns, given back however it ends; none, if another holds the turn throughout.
 * The lock is made whole under another name and linked into place, which fails if one is there, so it is never seen
 * half written. It names when it was taken, by `now`; one taken more than 10 s ago, left by a killed hook, is removed.
 */
export async function inTurn<T>(folder: string, now: () => string, work: () => Promise<T>): Promise<{ done: T } | undefined> {
  await mkdir(folder, { recursive: true })
  const lock = join(folder, 'lock')
  const mine = join(folder, `lock.${randomUUID()}.tmp`)
  await writeFile(mine, `${JSON.stringify({ takenAt: now() })}\n`)
  try {
    for (let tries = 0; tries < WAIT_TRIES; tries += 1) {
      if (await took(mine, lock)) {
        try {
          return { done: await work() }
        } finally {
          await unlink(lock)
        }
      }
      if (await stale(lock, now())) await unlink(lock).catch(() => undefined)
      else await new Promise((resolve) => setTimeout(resolve, WAIT_MS))
    }
    return undefined
  } finally {
    await unlink(mine)
  }
}

async function took(mine: string, lock: string): Promise<boolean> {
  try {
    await link(mine, lock)
    return true
  } catch (error) {
    if (isCode(error, 'EEXIST')) return false
    throw error
  }
}

/** Whether the lock was taken more than 10 s before `now`, or names no time it was taken. */
async function stale(lock: string, now: string): Promise<boolean> {
  const text = await readIfThere(lock)
  if (text === undefined) return false
  let takenAt: unknown
  try {
    takenAt = (JSON.parse(text) as { takenAt?: unknown }).takenAt
  } catch {
    return true
  }
  return typeof takenAt !== 'string' || !(Date.parse(now) - Date.parse(takenAt) <= LOCK_HOLDS_MS)
}

const isCode = (error: unknown, code: string): boolean => error instanceof Error && (error as NodeJS.ErrnoException).code === code

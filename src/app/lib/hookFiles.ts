import { createHash, randomUUID } from 'node:crypto'
import { chmod, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'

// The hook's files in the app's data folder (spec #489, "The script"; ADR 0014): its script, and beside it the
// keychain's native addon (`@napi-rs/keyring`), which the bundled script can't hold. The app rewrites both from its own
// copies at each launch, into a folder only the user can write: mode 0700 on macOS and Linux, where the files are made
// the user's alone too; on Windows, the folder is in the user's own `%LOCALAPPDATA%`, which only they can write.
// Before rewriting, it compares each with the sha256 it last wrote, kept in `hook.json` beside the folder, and notes a
// change, with when it was found, for the page. A folder or file other users can write is tightened, and noted; one
// that can't be is said. The hook loads the addon only where its sha256 is the one `hook.json` holds. `hook.json` also says whether the app installed the hook's entry, so the page can tell an
// entry taken out of the settings from one never added. A `hook.json` that can't be read is kept aside, and said.

/** The app's own copies of the hook's files. */
export interface HookSources {
  /** The bundled hook, `dist/sessionEndHook.js`. */
  script: string
  /** The keychain's addon for this platform, such as `keyring.linux-x64-gnu.node`. */
  addon: string
}

/** Where the hook's files are written. */
export interface HookFiles {
  script: string
  addon: string
}

/**
 * What the app found of the hook's files: one changed on disk since it wrote it, with its sha256 then; one others could
 * write, tightened; or `hook.json` damaged, and what it held lost to the page, kept aside as `file`.
 */
export type HookFinding =
  | { kind: 'changed'; file: string; sha256: string; foundAt: string }
  | { kind: 'tightened'; file: string; foundAt: string }
  | { kind: 'damaged'; file: string; foundAt: string }

/** `hook.json`: each hook file's sha256 as last written, whether the app installed the entry, and what it found, until dismissed. */
interface HookRecord {
  written: Record<string, string>
  installed: boolean
  found: HookFinding[]
}

/**
 * The script's name in the folder: `.mjs`, so Node runs it as the ES module it is bundled as wherever the folder is,
 * with no `package.json` beside it.
 */
const SCRIPT = 'sessionEndHook.mjs'

const RECORD_VERSION = 1

/** The hook's files, kept in `base`: the folder they are written into, where they are, and the clock findings are dated by. */
export interface HookFolder {
  base: string
  folder: string
  files: HookFiles
  platform: NodeJS.Platform
  now: () => string
}

/** The hook's files in `base`'s `hook/` folder, for the app's copies `from`. */
export function hookFolder(from: HookSources, base: string, platform: NodeJS.Platform, now: () => string): HookFolder {
  const folder = join(base, 'hook')
  return { base, folder, files: { script: join(folder, SCRIPT), addon: join(folder, basename(from.addon)) }, platform, now }
}

/**
 * Rewrites the hook's script and addon from `from`, after noting each changed since it was last written, and making
 * their folders and them writable by the user alone: the paths still writable by others.
 */
export async function writeHookFiles(from: HookSources, hook: HookFolder): Promise<{ loose: string[] }> {
  const posix = hook.platform !== 'win32'
  await mkdir(hook.folder, { recursive: true, ...(posix && { mode: 0o700 }) })
  const record = await readRecord(hook)
  const changed: HookFinding[] = []
  for (const file of [hook.files.script, hook.files.addon]) {
    const sha256 = await sha256Of(file)
    const last = record.written[file]
    if (sha256 !== undefined && last !== undefined && sha256 !== last) changed.push({ kind: 'changed', file, sha256, foundAt: hook.now() })
  }
  const paths = [hook.base, hook.folder, hook.files.script, hook.files.addon]
  const looseBefore = posix ? await looseOf(paths) : []
  if (posix) for (const folder of [hook.base, hook.folder]) await chmod(folder, 0o700).catch(cantChange)
  const written = {
    [hook.files.script]: await copyWhole(from.script, hook.files.script, posix ? 0o600 : undefined),
    [hook.files.addon]: await copyWhole(from.addon, hook.files.addon, posix ? 0o700 : undefined),
  }
  const loose = posix ? await looseOf(paths) : []
  const tightened = looseBefore.filter((file) => !loose.includes(file)).map((file): HookFinding => ({ kind: 'tightened', file, foundAt: hook.now() }))
  await writeRecord(hook, { ...record, written, found: [...record.found, ...changed, ...tightened] })
  return { loose }
}

/**
 * Makes the hook's folders and files writable by the user alone where others can write them, noting each tightened:
 * the paths that still are, where the app can't change them. None on Windows, whose folder is the user's own.
 */
export async function tighten(hook: HookFolder): Promise<{ loose: string[] }> {
  if (hook.platform === 'win32') return { loose: [] }
  const paths = [hook.base, hook.folder, hook.files.script, hook.files.addon]
  const loose = await looseOf(paths)
  if (loose.length === 0) return { loose }
  // the folders are made the user's alone; of a file, only others' write is taken away
  const folders = [hook.base, hook.folder]
  for (const path of loose) await chmod(path, folders.includes(path) ? 0o700 : (await stat(path)).mode & 0o755).catch(cantChange)
  const left = await looseOf(paths)
  const tightened = loose.filter((path) => !left.includes(path))
  if (tightened.length > 0) {
    const record = await readRecord(hook)
    await writeRecord(hook, {
      ...record,
      found: [...record.found, ...tightened.map((file): HookFinding => ({ kind: 'tightened', file, foundAt: hook.now() }))],
    })
  }
  return { loose: left }
}

/** What the app found of the hook's files, not yet dismissed, and whether it installed the hook's entry. */
export async function hookRecord(hook: HookFolder): Promise<Pick<HookRecord, 'installed' | 'found'>> {
  const { installed, found } = await readRecord(hook)
  return { installed, found }
}

/**
 * Writes the hook's files again where the record holds no sha256 of them, as when a damaged one was just replaced: the
 * hook loads no addon the record doesn't name. `installed` is whether the settings hold the hook's entry now.
 */
export async function restoreRecord(from: HookSources, hook: HookFolder, installed: boolean): Promise<void> {
  const record = await readRecord(hook)
  if (record.newer || Object.keys(record.written).length > 0) return
  await writeRecord(hook, { ...record, installed })
  await writeHookFiles(from, hook)
}

/** Notes whether the app installed the hook's entry: on turning recording on, or off. */
export async function markInstalled(hook: HookFolder, installed: boolean): Promise<void> {
  const record = await readRecord(hook)
  if (record.installed !== installed) await writeRecord(hook, { ...record, installed })
}

/** Clears what the app found, once the page has shown it and the user dismissed it. */
export async function dismissFound(hook: HookFolder): Promise<void> {
  await writeRecord(hook, { ...(await readRecord(hook)), found: [] })
}

/** A mode the app can't change, as on a folder another user owns: it stays as it is, and is said to be loose. */
const cantChange = (): undefined => undefined

const recordFile = (hook: HookFolder) => join(hook.base, 'hook.json')

const EMPTY: HookRecord = { written: {}, installed: false, found: [] }

/**
 * The record; an empty one where there is none yet. One a newer app wrote is read as empty too, and never written over.
 * One that can't be read is kept aside, and a new one started, which says so.
 */
async function readRecord(hook: HookFolder): Promise<HookRecord & { newer?: true }> {
  try {
    const record = recordOf(await readFile(recordFile(hook), 'utf8'))
    if (record) return record
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return EMPTY
    throw error
  }
  const foundAt = hook.now()
  const aside = `${recordFile(hook)}.damaged-${foundAt.replace(/\D/g, '')}`
  await rename(recordFile(hook), aside)
  const started: HookRecord = { ...EMPTY, found: [{ kind: 'damaged', file: aside, foundAt }] }
  await writeRecord(hook, started)
  return started
}

/** The record `text` holds; none where it is damaged. */
function recordOf(text: string): (HookRecord & { newer?: true }) | undefined {
  let fields: unknown
  try {
    fields = JSON.parse(text)
  } catch {
    return undefined
  }
  if (typeof fields !== 'object' || fields === null) return undefined
  const { version, written, installed, found } = fields as Record<string, unknown>
  if (typeof version === 'number' && version > RECORD_VERSION) return { ...EMPTY, newer: true }
  if (version !== RECORD_VERSION || typeof written !== 'object' || written === null || Array.isArray(written) || !Array.isArray(found)) return undefined
  return { written: written as Record<string, string>, installed: installed === true, found: found.filter(isFinding) }
}

async function writeRecord(hook: HookFolder, { newer, ...record }: HookRecord & { newer?: true }): Promise<void> {
  if (newer) return
  const temporary = `${recordFile(hook)}.${randomUUID()}.tmp`
  await writeFile(temporary, `${JSON.stringify({ version: RECORD_VERSION, ...record }, null, 2)}\n`, { mode: 0o600 })
  await rename(temporary, recordFile(hook))
}

function isFinding(value: unknown): value is HookFinding {
  if (typeof value !== 'object' || value === null) return false
  const { kind, file, sha256, foundAt } = value as Record<string, unknown>
  return (
    typeof file === 'string' &&
    typeof foundAt === 'string' &&
    (kind === 'tightened' || kind === 'damaged' || (kind === 'changed' && typeof sha256 === 'string'))
  )
}

/** The paths among `paths` that users other than their owner can write: group- or other-writable. */
async function looseOf(paths: readonly string[]): Promise<string[]> {
  const loose: string[] = []
  for (const path of paths) {
    const mode = await stat(path).then(
      (stats) => stats.mode,
      () => undefined,
    )
    if (mode !== undefined && (mode & 0o022) !== 0) loose.push(path)
  }
  return loose
}

/** The sha256 hex of `file`; none where there is no file. */
async function sha256Of(file: string): Promise<string | undefined> {
  try {
    return createHash('sha256')
      .update(await readFile(file))
      .digest('hex')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
}

/** Copies `from` to a temporary name beside `to`, sets its mode, then renames it over `to`: the sha256 of what it wrote. */
async function copyWhole(from: string, to: string, mode: number | undefined): Promise<string> {
  const content = await readFile(from)
  const temporary = `${to}.${process.pid}.tmp`
  await writeFile(temporary, content)
  if (mode !== undefined) await chmod(temporary, mode)
  await rename(temporary, to)
  return createHash('sha256').update(content).digest('hex')
}

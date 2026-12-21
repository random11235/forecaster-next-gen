import { copyFile, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

// The recording hook's entry in the user's Claude Code settings (spec #489, "Install"): one `SessionEnd` entry in
// `settings.json`, never a repo's, naming the app's Node, the hook's script and the recording folder by absolute paths,
// with `"timeout": 10`. Adding it backs the file up first, as `settings.json.forecaster-backup`, and keeps the rest of
// the file, written back in the indent it was read in. Removing it takes out that entry alone: where what is left is
// the backup, as JSON, the backup's own bytes are put back, and where there was no file to back up and nothing is
// left, the file goes; otherwise the entry is taken out, with the `SessionEnd` list and `hooks` object it leaves
// empty. A file that isn't valid JSON, or whose `hooks` aren't as Claude Code reads
// them, is left alone, with why.

/** The hook's time limit, in seconds: Claude Code's exit is never held up longer. */
export const HOOK_TIMEOUT = 10

/** What the entry runs, each an absolute path: the Node the app runs under, the hook's script, and its recording folder. */
export interface HookPaths {
  node: string
  script: string
  folder: string
}

/**
 * The settings file, as read: its text (none where there is no file yet), whether the entry is in it as the app adds
 * it, and the first hook naming the hook's script, whatever its Node or time limit: the Node it runs, and its timeout.
 */
export type SettingsRead =
  { kind: 'read'; text?: string; settings: Settings; installed: boolean; ours?: { node?: string; timeout: unknown } } | { kind: 'unreadable'; why: string }

/** A `settings.json`'s top-level object. */
type Settings = Record<string, unknown>

/** One `SessionEnd` matcher group, as Claude Code reads it. */
interface HookGroup {
  hooks: Record<string, unknown>[]
  [key: string]: unknown
}

/** `settings.json` in Claude Code's folder. */
export const settingsFile = (claudeFolder: string): string => join(claudeFolder, 'settings.json')

/** The command the entry runs: each path quoted, so a space in one doesn't split it, in any shell Claude Code uses. */
export function hookCommand({ node, script, folder }: HookPaths): string {
  return [node, script, folder].map((path) => `"${path}"`).join(' ')
}

/** The `SessionEnd` group the app adds. */
export const hookGroup = (paths: HookPaths): HookGroup => ({ hooks: [{ type: 'command', command: hookCommand(paths), timeout: HOOK_TIMEOUT }] })

/** The settings file `file`, read: none yet reads as empty settings. */
export async function readSettings(file: string, paths: HookPaths): Promise<SettingsRead> {
  let text: string
  try {
    text = await readFile(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { kind: 'read', settings: {}, installed: false }
    return { kind: 'unreadable', why: `It couldn’t be read: ${(error as Error).message}` }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch (error) {
    return { kind: 'unreadable', why: `It isn’t valid JSON: ${(error as Error).message}.` }
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return { kind: 'unreadable', why: 'It isn’t a JSON object.' }
  const settings = parsed as Settings
  const groups = sessionEndGroups(settings)
  if (groups === undefined) return { kind: 'unreadable', why: 'Its `hooks.SessionEnd` isn’t a list of hook groups, as Claude Code reads it.' }
  const command = hookCommand(paths)
  const installed = groups.some(({ hooks }) => hooks.some((hook) => hook.command === command && hook.timeout === HOOK_TIMEOUT))
  const hook = groups.flatMap((group) => ourHooks(group, paths.script))[0]
  // the entry's Node is its command's first path, quoted as the app writes it
  const node = hook && /^"([^"]+)"/.exec(String(hook.command))?.[1]
  return { kind: 'read', text, settings, installed, ...(hook && { ours: { ...(node && { node }), timeout: hook.timeout } }) }
}

/** Whether the read settings hold an entry naming the hook's script, whatever its Node or time limit. */
export function namesScript(read: Extract<SettingsRead, { kind: 'read' }>, script: string): boolean {
  return (sessionEndGroups(read.settings) ?? []).some((group) => ourHooks(group, script).length > 0)
}

/** Adds the entry, replacing one naming the hook's script that differs, after backing the file up. */
export async function addEntry(file: string, read: Extract<SettingsRead, { kind: 'read' }>, paths: HookPaths): Promise<void> {
  const added = withEntry(withoutEntry(read.settings, paths.script), paths)
  await mkdir(dirname(file), { recursive: true })
  if (read.text !== undefined) await copyFile(file, `${file}.forecaster-backup`)
  await writeWhole(file, formattedLike(read.text, added))
}

/** `settings` with the entry added at the end of its `SessionEnd` list. */
function withEntry(settings: Settings, paths: HookPaths): Settings {
  const hooks = (settings.hooks ?? {}) as Settings
  const groups = (hooks.SessionEnd ?? []) as HookGroup[]
  return { ...settings, hooks: { ...hooks, SessionEnd: [...groups, hookGroup(paths)] } }
}

/** Removes every entry naming the hook's script, and nothing else. */
export async function removeEntry(file: string, read: Extract<SettingsRead, { kind: 'read' }>, paths: HookPaths): Promise<void> {
  const left = withoutEntry(read.settings, paths.script)
  const backup = await readFile(`${file}.forecaster-backup`, 'utf8').catch(() => undefined)
  if (backup === undefined && Object.keys(left).length === 0) return rm(file)
  if (backup !== undefined && isBackupWithEntry(backup, read.settings, paths)) return writeWhole(file, backup)
  await writeWhole(file, formattedLike(read.text, left))
}

/** Whether `settings` are the backup `text` with the entry added, and nothing else changed since: keys in the same order. */
function isBackupWithEntry(text: string, settings: Settings, paths: HookPaths): boolean {
  try {
    const backedUp = JSON.parse(text) as unknown
    if (typeof backedUp !== 'object' || backedUp === null || Array.isArray(backedUp)) return false
    return JSON.stringify(withEntry(backedUp as Settings, paths)) === JSON.stringify(settings)
  } catch {
    return false
  }
}

/** `settings` without the hooks naming `script`, and without a group, `SessionEnd` list or `hooks` object they leave empty. */
function withoutEntry(settings: Settings, script: string): Settings {
  const groups = sessionEndGroups(settings)
  if (!groups?.some((group) => ourHooks(group, script).length > 0)) return settings
  const kept = groups.flatMap((group) => {
    const ours = ourHooks(group, script)
    if (ours.length === 0) return [group]
    const left = group.hooks.filter((hook) => !ours.includes(hook))
    return left.length === 0 ? [] : [{ ...group, hooks: left }]
  })
  const { SessionEnd: _ended, ...otherHooks } = settings.hooks as Settings
  const hooks = kept.length === 0 ? otherHooks : { ...(settings.hooks as Settings), SessionEnd: kept }
  const { hooks: _hooks, ...rest } = settings
  return Object.keys(hooks).length === 0 ? rest : { ...settings, hooks }
}

/** The hooks in `group` whose command names `script`. */
const ourHooks = (group: HookGroup, script: string): Record<string, unknown>[] =>
  group.hooks.filter((hook) => typeof hook.command === 'string' && hook.command.includes(`"${script}"`))

/** The `SessionEnd` groups in `settings`, none where it has none; undefined where `hooks` isn't as Claude Code reads it. */
function sessionEndGroups(settings: Settings): HookGroup[] | undefined {
  const { hooks } = settings
  if (hooks === undefined) return []
  if (typeof hooks !== 'object' || hooks === null || Array.isArray(hooks)) return undefined
  const groups = (hooks as Settings).SessionEnd
  if (groups === undefined) return []
  const isGroup = (group: unknown): group is HookGroup =>
    typeof group === 'object' &&
    group !== null &&
    Array.isArray((group as HookGroup).hooks) &&
    (group as HookGroup).hooks.every((hook) => typeof hook === 'object' && hook !== null)
  return Array.isArray(groups) && groups.every(isGroup) ? groups : undefined
}

/** `settings` as JSON, in the indent `text` was written in (two spaces where none shows), ending as `text` ended. */
function formattedLike(text: string | undefined, settings: Settings): string {
  const indent = /\n([ \t]+)\S/.exec(text ?? '')?.[1] ?? '  '
  const ending = text === undefined || text.endsWith('\n') ? '\n' : ''
  return JSON.stringify(settings, null, indent) + ending
}

/**
 * Writes `text` to a temporary name beside `file`, with `file`'s mode, then renames it over `file`, so a reader never
 * sees half of it.
 */
async function writeWhole(file: string, text: string): Promise<void> {
  const temporary = `${file}.forecaster-${process.pid}.tmp`
  const mode = await stat(file).then(
    ({ mode }) => mode & 0o777,
    () => 0o600,
  )
  await writeFile(temporary, text, { mode })
  await rename(temporary, file)
}

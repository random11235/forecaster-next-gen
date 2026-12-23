import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import {
  openRecording,
  type Counted,
  type Disconnected,
  type Keychain,
  type PastSessions,
  type Posted,
  type RecordingClock,
  type RecordingTeam,
  type Swept,
  type TeamPosting,
  type TokenSaved,
  type Transport,
  type UsageRecord,
} from '../recording/recording.js'
import { addEntry, HOOK_TIMEOUT, hookGroup, readSettings, removeEntry, settingsFile, type FoundHook, type HookPaths } from './lib/claudeSettings.js'
import { ciStepOf, type CiRecorderSource, type CiStep } from './lib/ciRecorder.js'
import { folderTrouble, isFileError, makeFolder } from './lib/recordingFolder.js'
import {
  dismissFound,
  hookFolder,
  hookRecord,
  markInstalled,
  restoreRecord,
  tighten,
  writeHookFiles,
  type HookFinding,
  type HookSources,
} from './lib/hookFiles.js'
import { countsShown, lastRun, type RecordingBroken, type RecordingCommon, type RecordingState } from './lib/recordingState.js'
import { keepTeams } from './lib/recordingTeams.js'

// Turning recording on and off from the Recording usage page (spec #489, #603). At each launch the app rewrites the
// hook's script and the keychain's addon into its data folder, and writes the teams whose tickets a session's branch
// can name; the switch then adds or removes the hook's one `SessionEnd` entry in the user's Claude Code settings, and
// says whether it is on and the last run recorded. The app exports and posts the queue when it starts, once the
// sweep's lines are in, and on the page's Post now and Post again (#606). Recording itself, the ledger and its folder
// are recording/'s. At launch, before rewriting the hook's files, the app looks for a file in the folder
// newer than it reads: one leaves everything as it is, for a newer app. After rewriting them it prunes the ledger. The page
// says when recording has broken (#607): the entry taken out of the settings, without its time limit or with a lower
// one, naming a Node that's gone or its script gone, one quoted command on Windows, or the hook's files writable by
// others where the app can't tighten them; and warns of a hook file changed on disk since the app wrote it, until
// dismissed. An entry that differs from the app's but still records is on, and is written again only when the page's
// form posts. A folder the app can't write is said, never thrown.

export { githubTeams, jiraConnected, keyringAddon } from './lib/launchSources.js'
export type { LastRun, RecordingBroken, RecordingCommon, RecordingState, RecordingUnusable } from './lib/recordingState.js'
export type {
  CiRecorderSource,
  CiStep,
  Counted,
  Disconnected,
  HookFinding,
  HookSources,
  PastSessions,
  Posted,
  RecordingTeam,
  Swept,
  TeamPosting,
  TokenSaved,
  UsageRecord,
}

/** Where the app is, and what it records with, at launch. */
export interface RecordingLaunch {
  /** The folder the app's data file is in. */
  dataFolder: string
  /** The environment: `CLAUDE_CONFIG_DIR` moves Claude Code's folder, and on Windows `LOCALAPPDATA` holds the app's. */
  env: Readonly<Record<string, string | undefined>>
  /** The user's home folder, where Claude Code's folder is unless `CLAUDE_CONFIG_DIR` moves it. */
  home: string
  /** This computer's platform, unless given: on Windows the folder is in `LOCALAPPDATA`, and no modes are set. */
  platform?: NodeJS.Platform
  /** The Node the app runs under, by its absolute path: the hook runs with it, never with `node` from `PATH`. */
  node: string
  /** The app's own copies of the hook's script and addon. */
  sources: HookSources
  /** The teams whose tickets a session's branch can name, from the app's connections. */
  teams: () => RecordingTeam[]
  /** Whether a team is connected to Jira, whose tickets recording can't name yet, for the page to say so; none is unless given. */
  jiraConnected?: () => boolean
  /** The keychain recording tokens are kept in: the OS keychain, or demo mode's in memory. */
  keychain: Keychain
  /** A team's connection's own token, which is never kept as its recording token; none where it has none or it can't be read. */
  connectionToken: (teamId: string) => Promise<string | undefined>
  clock: RecordingClock
  /** What usage comments post through: `fetch` unless given. */
  transport?: Transport
  /** The CI recorder this copy of the app ships, and the release it is in, for the page's CI step; none where it ships none. */
  ciRecorder?: CiRecorderSource
}

/** Turns recording on and off. */
export interface RecordingSwitch {
  state(): Promise<RecordingState>
  /** As `state`, for a screen that only says whether recording is on: without the last run and the counts, which read every transcript Claude Code keeps. */
  status(): Promise<RecordingState>
  /** The sessions Claude Code still keeps that turning recording on would record, counted on the teams connected now; nothing recorded. */
  pastSessions(): Promise<PastSessions>
  /** Adds the entry, after backing the settings up, then records the sessions Claude Code still keeps: unchanged where it is there already. */
  turnOn(): Promise<RecordingState>
  /** Removes the entry and nothing else, leaving the ledger as it is; where it can't, the state says why. */
  stop(): Promise<RecordingState>
  /**
   * Writes the teams connected now for the hook, where they changed, and deletes the recording token of each no longer
   * connected: called after each form that may change a connection. Never fails: what it couldn't do, the next call, or
   * the next launch, tries again.
   */
  teamsChanged(): Promise<void>
  /** Clears what the app found of the hook's files, once the page has shown it. */
  dismiss(): Promise<void>
  /** Every line of this computer's ledger, for this copy of the app to count at once. */
  lines(): Promise<UsageRecord[]>
  /** The run ids of the usage comments the ledger's lines were exported as, which the costing counts nowhere beside them. */
  exported(): Promise<string[]>
  /** Exports and posts every usage comment waiting but those a ticket refused: Post now. */
  postNow(): Promise<Posted>
  /** Posts one usage comment again, though its ticket refused it: Post again. */
  postAgain(runId: string): Promise<Posted>
  /** Takes one usage comment out of the queue unposted, its lines kept in the ledger: Remove, once asked. Whether it was waiting. */
  remove(runId: string): Promise<boolean>
  /** Each connected team's posting: whether its recording token is saved, and the hook's last failed read of it. */
  posting(): Promise<TeamPosting[]>
  /** What repos no longer connected leave behind: recording tokens the keychain wouldn't delete, and comments no team posts. */
  disconnected(): Promise<Disconnected>
  /** Whether a team is connected to Jira, whose tickets recording can't name yet. */
  jiraConnected(): boolean
  /** Saves a team's recording token from the page's form, or refuses it, saying why. */
  saveToken(form: { team: string; token: string }): Promise<TokenSaved>
  /** The sweep started at launch where recording is on, or its entry's Node is gone, once it ends, for the app to say what it recorded; none otherwise, or where it failed. */
  swept: Promise<Swept | undefined>
  /** The posting started at launch, once the sweep ends; none where it failed. */
  posted: Promise<Posted | undefined>
  /** The CI step this copy of the app gives: its release, version and the recorder's sha256; none where it can't name them. */
  ciStep(): Promise<CiStep | undefined>
}

/**
 * Readies recording at launch: rewrites the hook's files into a folder of the app's data folder only the user can
 * write, writes the teams, and opens the switch on Claude Code's folder.
 */
export async function launchRecording(launch: RecordingLaunch): Promise<RecordingSwitch> {
  const { env, home, node, clock, platform = process.platform } = launch
  // a folder of the app's own, so tightening it never touches a folder the data file was merely put in
  const base = join(platform === 'win32' && env.LOCALAPPDATA ? join(env.LOCALAPPDATA, 'Forecaster') : launch.dataFolder, 'recording')
  const folder = join(base, 'ledger')
  const recording = openRecording({ folder, clock, keychain: launch.keychain, ...(launch.transport && { transport: launch.transport }) })
  const hook = hookFolder(launch.sources, base, platform, () => clock.now())
  const { script } = hook.files
  // a file newer than this app reads is a newer app's: its folder, its hook
  // files and its ledger are left as they are, and the page says to update the app
  let current = false
  const teams = keepTeams(recording, launch.teams)
  /** Why the folder couldn't be readied at launch, where it couldn't. */
  let unready: string | undefined
  try {
    await makeFolder(base, platform)
    current = (await recording.newer()) === undefined
    if (current) await writeHookFiles(launch.sources, hook)
    await teams.update()
    if (current) await recording.prune().catch(failed)
  } catch (error) {
    if (!isFileError(error)) throw error
    console.error(`Forecaster can’t write its recording folder: ${error.message}`)
    unready = error.message
    current = false
  }
  const trouble = async () => unready ?? (await folderTrouble(base, folder))
  const paths: HookPaths = { node, script, folder }
  // CLAUDE_CONFIG_DIR moves Claude Code's folder: its settings.json and its projects/ both
  const claude = env.CLAUDE_CONFIG_DIR || join(home, '.claude')
  const file = settingsFile(claude)
  const projects = join(claude, 'projects')

  /** How the settings' hook broke, if it did; on, where it still records; off, where there is none, or it records elsewhere. */
  async function entry(ours: FoundHook | undefined): Promise<'off' | 'on' | RecordingBroken> {
    if (ours?.folder !== folder) return 'off'
    // the app's own Node is running it
    if (ours.node !== undefined && ours.node !== node && !(await exists(ours.node))) return { why: 'nodeGone', node: ours.node }
    // a timeout Claude Code wouldn't read as seconds is none
    if (typeof ours.timeout !== 'number') return { why: 'noTimeout' }
    if (ours.timeout < HOOK_TIMEOUT) return { why: 'lowerTimeout', timeout: ours.timeout }
    if (ours.quoted && platform === 'win32') return { why: 'quoted' }
    return 'on'
  }

  async function state(counted = true): Promise<RecordingState> {
    const why = await trouble()
    if (why !== undefined) return unusable(why)
    try {
      return await readState(counted)
    } catch (error) {
      if (!isFileError(error)) throw error
      return unusable(error.message)
    }
  }

  async function unusable(why: string): Promise<RecordingState> {
    const read = await readSettings(file, paths)
    return { kind: 'unusable', settings: file, folder: base, why, installed: read.kind === 'read' && read.ours !== undefined }
  }

  async function readState(counted: boolean): Promise<RecordingState> {
    const read = await readSettings(file, paths)
    const found = read.kind === 'read' ? await entry(read.ours) : 'off'
    // the hook's files others can write are tightened as the page looks, and what was is noted before the record is read
    const loose = found === 'on' ? (await tighten(hook)).loose : []
    if (current && read.kind === 'read') await restoreRecord(launch.sources, hook, found !== 'off')
    const [record, keptMonths, newer] = await Promise.all([hookRecord(hook), recording.keptMonths(), recording.newer()])
    const common: RecordingCommon = { settings: file, keptMonths, found: record.found, ...(newer !== undefined && { newer }) }
    if (read.kind === 'unreadable') return { ...common, kind: 'unreadable', why: read.why }
    const adds = JSON.stringify(hookGroup(paths), null, 2)
    if (found === 'on') {
      if (!(await exists(script))) return { ...common, kind: 'broken', adds, why: 'scriptGone', script, entryKept: read.exact }
      if (loose.length > 0) return { ...common, kind: 'broken', adds, why: 'loose', loose }
      const on = { ...common, kind: 'on', hooksOff: read.hooksOff } as const
      if (!counted) return on
      const last = lastRun(await recording.lines())
      return { ...on, ...(last && { last }), ...(await countsShown(recording, projects)) }
    }
    if (found !== 'off') return { ...common, kind: 'broken', adds, ...found }
    if (read.ours === undefined && record.installed) {
      if (!stopped) return { ...common, kind: 'broken', adds, why: 'removed' }
      await markInstalled(hook, false)
    }
    return { ...common, kind: 'off', adds }
  }

  /** The ledger's `read`, for the costing screens: nothing where the app can't read its folder, which the page says. */
  async function ledgerRead<T>(read: () => Promise<T[]>): Promise<T[]> {
    try {
      return await read()
    } catch (error) {
      if ((await trouble()) === undefined) throw error
      return []
    }
  }

  // sessions the hook missed (crashed, untrusted, ended while recording was off, or since the Node its entry names went)
  // are swept up at each launch; one that fails leaves them to the next
  const read = await readSettings(file, paths)
  const held = current && read.kind === 'read' ? await entry(read.ours) : 'off'
  const sweeps = held === 'on' || (held !== 'off' && held.why === 'nodeGone')
  // an entry the app's before this one installed is the app's too, and so is one that has broken since
  if (held !== 'off') await markInstalled(hook, true).catch(failed)
  const swept = sweeps ? recording.sweep({ projects }).then(said, failed) : Promise.resolve(undefined)
  // the queue the hook left, and the sweep's lines, post as the app starts
  const posted = current ? swept.then(() => recording.post()).catch(failed) : Promise.resolve(undefined)
  // the recorder this copy ships is hashed once, the first time the page shows its step
  let ciStep: Promise<CiStep | undefined> | undefined
  /** Whether recording was stopped where the hook's record couldn't be written to say so. */
  let stopped = false

  return {
    state: () => state(),
    status: () => state(false),
    pastSessions: () => recording.pastSessions({ projects }),
    async turnOn() {
      const before = await state()
      if (before.kind === 'unusable' || before.kind === 'unreadable') return before
      const read = await readSettings(file, paths)
      // the hook's files others can write are tightened again: where they can't be, the page still says so
      await tighten(hook)
      const scriptGone = current && !(await exists(script))
      if (scriptGone) await writeHookFiles(launch.sources, hook)
      if (read.kind !== 'read' || (read.exact && !scriptGone)) return state()
      try {
        await teams.update()
      } catch (error) {
        return unusable((error as Error).message)
      }
      if (!read.exact) {
        try {
          await addEntry(file, read, paths)
        } catch (error) {
          const { settings, keptMonths, found } = before
          return {
            settings,
            keptMonths,
            found,
            kind: 'unreadable',
            why: `The file couldn’t be written: ${(error as Error).message}. Check that you can read and write the file, then turn recording on.`,
          }
        }
      }
      stopped = false
      await markInstalled(hook, true)
      await recording.sweep({ projects }).catch(failed)
      // the past sessions' lines arrive: they post as the app's
      await recording.post().catch(failed)
      return state()
    },
    teamsChanged: () =>
      teams.update().catch((error: Error) => console.error(`Forecaster couldn’t update recording’s list of connected repos: ${error.message}`)),
    lines: () => ledgerRead(() => recording.lines()),
    exported: () => ledgerRead(() => recording.exported()),
    postNow: () => recording.post(),
    postAgain: (runId) => recording.postAgain(runId),
    remove: (runId) => recording.remove(runId),
    posting: () => recording.posting(),
    disconnected: () => recording.disconnected(),
    jiraConnected: () => launch.jiraConnected?.() ?? false,
    async saveToken(form) {
      const connectionToken = await launch.connectionToken(form.team).catch(() => undefined)
      return teams.saveToken({ ...form, ...(connectionToken !== undefined && { connectionToken }) })
    },
    swept,
    posted,
    async stop() {
      const read = await readSettings(file, paths)
      if (read.kind !== 'read') return state()
      try {
        if (read.ours !== undefined) await removeEntry(file, read, script)
      } catch (error) {
        return { ...(await state()), notStopped: (error as Error).message }
      }
      // where the app can't write its folder, the state says so, and it is noted once it can
      await markInstalled(hook, false).catch(() => (stopped = true))
      return state()
    },
    dismiss: () => dismissFound(hook).catch(failed),
    ciStep: () => (ciStep ??= ciStepOf(launch.ciRecorder)),
  }
}

const exists = (path: string): Promise<boolean> =>
  stat(path).then(
    () => true,
    () => false,
  )

/** A sweep or a posting at launch that failed: nothing to say it came to, and the next launch tries again. */
const failed = (): undefined => undefined

/** A sweep at launch, said in the app's log where it recorded anything or a file stopped it. */
function said(swept: Swept): Swept {
  if (swept.status === 'stopped')
    console.error(`Forecaster stopped sweeping past sessions: ${swept.file} is ${swept.why === 'newer' ? 'newer than this app reads' : 'unreadable'}.`)
  else if (swept.sessions > 0) console.log(`Forecaster recorded ${swept.written} responses of ${swept.sessions} sessions the hook missed.`)
  return swept
}

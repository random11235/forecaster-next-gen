import { chmod, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { openRecording, type RecordingClock, type RecordingTeam } from '../recording/recording.js'
import { addEntry, hookGroup, namesScript, readSettings, removeEntry, settingsFile, type HookPaths } from './lib/claudeSettings.js'
import { writeHookFiles, type HookSources } from './lib/hookFiles.js'

// Turning recording on and off from the Recording usage page (spec #489, #603). At each launch the app rewrites the
// hook's script and the keychain's addon into its data folder, and writes the teams whose tickets a session's branch
// can name; the switch then adds or removes the hook's one `SessionEnd` entry in the user's Claude Code settings, and
// says whether it is on and the last run recorded. Recording itself, the ledger and its folder are recording/'s.

export type { HookSources }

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
  clock: RecordingClock
}

/** The last run recorded: when it was written, and the ticket it is on, if any. */
export interface LastRun {
  at: string
  /** `owner/repo#214`, or a Jira issue's key. */
  ticket?: string
}

/** Recording on this computer, as the page shows it. */
export type RecordingState =
  /** Off: the settings file, and the entry turning it on adds to its `hooks.SessionEnd`. */
  | { kind: 'off'; settings: string; adds: string }
  /** On, with the last run recorded, if any. */
  | { kind: 'on'; settings: string; last?: LastRun }
  /** The settings file can't be changed, and why: it is left alone. */
  | { kind: 'unreadable'; settings: string; why: string }

/** Turns recording on and off. */
export interface RecordingSwitch {
  state(): Promise<RecordingState>
  /** Adds the entry, after backing the settings up: unchanged where it is there already. */
  turnOn(): Promise<RecordingState>
  /** Removes the entry and nothing else, leaving the ledger as it is. */
  stop(): Promise<RecordingState>
}

/**
 * Readies recording at launch: rewrites the hook's files into a folder of the app's data folder only the user can
 * write, writes the teams, and opens the switch on Claude Code's folder.
 */
export async function launchRecording(launch: RecordingLaunch): Promise<RecordingSwitch> {
  const { env, home, node, clock, platform = process.platform } = launch
  // a folder of the app's own, so tightening it never touches a folder the data file was merely put in
  const base = join(platform === 'win32' && env.LOCALAPPDATA ? join(env.LOCALAPPDATA, 'Forecaster') : launch.dataFolder, 'recording')
  await mkdir(base, { recursive: true })
  if (platform !== 'win32') await chmod(base, 0o700)
  const folder = join(base, 'ledger')
  const { script } = await writeHookFiles(launch.sources, join(base, 'hook'), platform)
  const recording = openRecording({ folder, clock })
  const writeTeams = () => recording.setTeams(launch.teams())
  await writeTeams()
  const paths: HookPaths = { node, script, folder }
  const file = settingsFile(env.CLAUDE_CONFIG_DIR || join(home, '.claude'))

  async function state(): Promise<RecordingState> {
    const read = await readSettings(file, paths)
    if (read.kind === 'unreadable') return { kind: 'unreadable', settings: file, why: read.why }
    // an entry naming the script with another Node or time limit is off: Turn on recording puts it right
    if (!read.installed) return { kind: 'off', settings: file, adds: JSON.stringify(hookGroup(paths), null, 2) }
    const last = lastRun(await recording.lines())
    return { kind: 'on', settings: file, ...(last && { last }) }
  }

  return {
    state,
    async turnOn() {
      const read = await readSettings(file, paths)
      if (read.kind === 'read' && !read.installed) {
        await writeTeams()
        await addEntry(file, read, paths)
      }
      return state()
    },
    async stop() {
      const read = await readSettings(file, paths)
      if (read.kind === 'read' && namesScript(read, script)) await removeEntry(file, read, paths)
      return state()
    },
  }
}

/** The line written last, by when it was written. */
function lastRun(lines: Awaited<ReturnType<ReturnType<typeof openRecording>['lines']>>): LastRun | undefined {
  const last = lines.reduce<(typeof lines)[number] | undefined>(
    (latest, line) => (latest === undefined || line['forecaster.recorded_at'] >= latest['forecaster.recorded_at'] ? line : latest),
    undefined,
  )
  if (last === undefined) return undefined
  const ticket = last['forecaster.ticket']
  const named = ticket && (ticket.tracker === 'github' ? `${ticket.project}#${ticket.ref}` : ticket.ref)
  return { at: last['forecaster.recorded_at'], ...(named && { ticket: named }) }
}

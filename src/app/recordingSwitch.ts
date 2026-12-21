import { chmod, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import {
  openRecording,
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
import { addEntry, hookGroup, namesScript, readSettings, removeEntry, settingsFile, type HookPaths } from './lib/claudeSettings.js'
import { writeHookFiles, type HookSources } from './lib/hookFiles.js'

// Turning recording on and off from the Recording usage page (spec #489, #603). At each launch the app rewrites the
// hook's script and the keychain's addon into its data folder, and writes the teams whose tickets a session's branch
// can name; the switch then adds or removes the hook's one `SessionEnd` entry in the user's Claude Code settings, and
// says whether it is on and the last run recorded. The app exports and posts the queue when it starts, once the
// sweep's lines are in, and on the page's Post now and Post again (#606). Recording itself, the ledger and its folder
// are recording/'s.

export type { HookSources, PastSessions, Posted, RecordingTeam, Swept, TeamPosting, TokenSaved, UsageRecord }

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
  /** The keychain recording tokens are kept in: the OS keychain, or demo mode's in memory. */
  keychain: Keychain
  /** A team's connection's own token, which is never kept as its recording token; none where it has none or it can't be read. */
  connectionToken: (teamId: string) => Promise<string | undefined>
  clock: RecordingClock
  /** What usage comments post through: `fetch` unless given. */
  transport?: Transport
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
  /** The sessions Claude Code still keeps that turning recording on would record, counted on the teams connected now; nothing recorded. */
  pastSessions(): Promise<PastSessions>
  /** Adds the entry, after backing the settings up, then records the sessions Claude Code still keeps: unchanged where it is there already. */
  turnOn(): Promise<RecordingState>
  /** Removes the entry and nothing else, leaving the ledger as it is. */
  stop(): Promise<RecordingState>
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
  /** Saves a team's recording token from the page's form, or refuses it, saying why. */
  saveToken(form: { team: string; token: string; email?: string }): Promise<TokenSaved>
  /** The sweep started at launch where recording is on, once it ends, for the app to say what it recorded; none where recording is off, or it failed. */
  swept: Promise<Swept | undefined>
  /** The posting started at launch, once the sweep ends; none where it failed. */
  posted: Promise<Posted | undefined>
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
  const recording = openRecording({ folder, clock, keychain: launch.keychain, ...(launch.transport && { transport: launch.transport }) })
  const writeTeams = () => recording.setTeams(launch.teams())
  await writeTeams()
  const paths: HookPaths = { node, script, folder }
  // CLAUDE_CONFIG_DIR moves Claude Code's folder: its settings.json and its projects/ both
  const claude = env.CLAUDE_CONFIG_DIR || join(home, '.claude')
  const file = settingsFile(claude)
  const projects = join(claude, 'projects')

  async function state(): Promise<RecordingState> {
    const read = await readSettings(file, paths)
    if (read.kind === 'unreadable') return { kind: 'unreadable', settings: file, why: read.why }
    // an entry naming the script with another Node or time limit is off: Turn on recording puts it right
    if (!read.installed) return { kind: 'off', settings: file, adds: JSON.stringify(hookGroup(paths), null, 2) }
    const last = lastRun(await recording.lines())
    return { kind: 'on', settings: file, ...(last && { last }) }
  }

  // sessions the hook missed (crashed, untrusted, or ended while recording was off) are swept up at each launch; one
  // that fails leaves them to the next
  const on = await readSettings(file, paths)
  const swept = on.kind === 'read' && on.installed ? recording.sweep({ projects }).then(said, failed) : Promise.resolve(undefined)
  // the queue the hook left, and the sweep's lines, post as the app starts
  const posted = swept.then(() => recording.post()).catch(failed)

  return {
    state,
    async pastSessions() {
      // the teams as connected now, so the count names the tickets turning on would record them on
      await writeTeams()
      return recording.pastSessions({ projects })
    },
    async turnOn() {
      const read = await readSettings(file, paths)
      if (read.kind === 'read' && !read.installed) {
        await writeTeams()
        await addEntry(file, read, paths)
        await recording.sweep({ projects })
        // the past sessions' lines arrive: they post as the app's
        await recording.post()
      }
      return state()
    },
    lines: () => recording.lines(),
    exported: () => recording.exported(),
    postNow: () => recording.post(),
    postAgain: (runId) => recording.postAgain(runId),
    remove: (runId) => recording.remove(runId),
    async posting() {
      // the teams as connected now, so a team connected since launch is asked for its token; where another reader holds
      // the folder throughout, the teams written before are shown, and the page still opens
      await writeTeams().catch(() => undefined)
      return recording.posting()
    },
    async saveToken(form) {
      const connectionToken = await launch.connectionToken(form.team).catch(() => undefined)
      return recording.saveToken({ ...form, ...(connectionToken !== undefined && { connectionToken }) })
    },
    swept,
    posted,
    async stop() {
      const read = await readSettings(file, paths)
      if (read.kind === 'read' && namesScript(read, script)) await removeEntry(file, read, paths)
      return state()
    },
  }
}

/** A sweep or a posting at launch that failed: nothing to say it came to, and the next launch tries again. */
const failed = (): undefined => undefined

/** A sweep at launch, said in the app's log where it recorded anything or a file stopped it. */
function said(swept: Swept): Swept {
  if (swept.status === 'stopped')
    console.error(`Forecaster stopped sweeping past sessions: ${swept.file} is ${swept.why === 'newer' ? 'newer than this app reads' : 'unreadable'}.`)
  else if (swept.sessions > 0) console.log(`Forecaster recorded ${swept.written} responses of ${swept.sessions} sessions the hook missed.`)
  return swept
}

/** The line written last, by when it was written. */
function lastRun(lines: readonly UsageRecord[]): LastRun | undefined {
  const last = lines.reduce<UsageRecord | undefined>(
    (latest, line) => (latest === undefined || line['forecaster.recorded_at'] >= latest['forecaster.recorded_at'] ? line : latest),
    undefined,
  )
  if (last === undefined) return undefined
  const ticket = last['forecaster.ticket']
  const named = ticket && (ticket.tracker === 'github' ? `${ticket.project}#${ticket.ref}` : ticket.ref)
  return { at: last['forecaster.recorded_at'], ...(named && { ticket: named }) }
}

import type { Counted, Recording, UsageRecord } from '../../recording/recording.js'
import type { HookFinding } from './hookFiles.js'

// Recording on this computer as the Recording usage page shows it (spec #489, #603, #607): the states the switch gives,
// and what the On state shows of the ledger.

/** The last run recorded: when it was written, and the ticket it is on, if any. */
export interface LastRun {
  at: string
  /** `owner/repo#214`, or a Jira issue's key. */
  ticket?: string
}

/**
 * How recording broke: the entry taken out of the settings since the app added it, without its `timeout`, with a lower
 * one, naming a Node that's gone, or one quoted command on Windows, whose PowerShell runs nothing of it; the hook's script
 * gone; or the hook's files writable by others, where the app can't tighten them.
 */
export type RecordingBroken =
  | { why: 'removed' | 'noTimeout' | 'quoted' }
  | { why: 'scriptGone'; script: string; /** Whether the entry is as the app writes it, so only the script is put back. */ entryKept: boolean }
  | { why: 'lowerTimeout'; timeout: number }
  | { why: 'nodeGone'; node: string }
  | { why: 'loose'; loose: string[] }

/** What every state of recording shows: the settings file, how many months the ledger keeps, what the app found of the hook's files, and a file newer than it reads. */
export interface RecordingCommon {
  settings: string
  keptMonths: number
  found: HookFinding[]
  /** A file in the recording folder newer than this app reads, which stops recording here until the app is updated. */
  newer?: string
  /** Why Stop recording, just asked for, couldn't take the entry out. */
  notStopped?: string
}

/** Recording where the app can't write its own folder, and why: the page says so, and turns nothing on. `installed`: the hook's entry is in the settings, to be taken out. */
export interface RecordingUnusable {
  kind: 'unusable'
  settings: string
  folder: string
  why: string
  installed: boolean
  notStopped?: string
}

/** Recording on this computer, as the page shows it. */
export type RecordingState =
  | RecordingUnusable
  | (RecordingCommon &
      (
        | /** Off: the entry turning it on adds to its `hooks.SessionEnd`. */ { kind: 'off'; adds: string }
        | /**
           * On, with the last run recorded, if any, and what recording counts: what wasn't recorded, and the lines with no
           * ticket; none where a file stops it, as `newer` says. `hooksOff`: the settings turn every hook off.
           */ { kind: 'on'; hooksOff: boolean; last?: LastRun; counts?: Counted }
        | /** Broken, and the entry turning it on again puts back. */ ({ kind: 'broken'; adds: string } & RecordingBroken)
        | /** The settings file can't be changed, and why: it is left alone. */ { kind: 'unreadable'; why: string }
      ))

/** What recording counts, as the On state shows it: none where a file stops it, or the count fails, which leaves the counts out, never the page. */
export async function countsShown(recording: Recording, projects: string): Promise<{ counts?: Counted }> {
  try {
    const counts = await recording.counts({ projects })
    return counts.status === 'counted' ? { counts } : {}
  } catch {
    return {}
  }
}

/** The line written last, by when it was written. */
export function lastRun(lines: readonly UsageRecord[]): LastRun | undefined {
  const last = lines.reduce<UsageRecord | undefined>(
    (latest, line) => (latest === undefined || line['forecaster.recorded_at'] >= latest['forecaster.recorded_at'] ? line : latest),
    undefined,
  )
  if (last === undefined) return undefined
  const ticket = last['forecaster.ticket']
  const named = ticket && (ticket.tracker === 'github' ? `${ticket.project}#${ticket.ref}` : ticket.ref)
  return { at: last['forecaster.recorded_at'], ...(named && { ticket: named }) }
}

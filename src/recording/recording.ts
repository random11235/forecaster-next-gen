// recording/'s entry point (spec #489, "One recording module"): recording a Claude Code session's responses into this
// computer's ledger, reading the ledger back, and the teams whose tickets a session's branches name. Whoever records
// (the hook in scripts/; the app's sweep, its count of past sessions and its page in app/) passes only what differs: the folder and the clock. Nothing
// else reads a transcript, a ledger or a file of the folder itself. Each call runs whole in one of the folder's turns,
// or, for past sessions, each session in one of its own.
import type { UsageRecord } from '../cost/usageRecord.js'
import { inTurn } from './lib/folder.js'
import { readLedger } from './lib/ledgerFiles.js'
import { countPastSessions, sweepPastSessions, type PastSessions, type Swept } from './lib/pastSessions.js'
import { recordSession, type Recorded, type SessionEnd } from './lib/recordSession.js'
import { writeTeams, type RecordingTeam } from './lib/teams.js'

export type { PastSessions, Recorded, RecordingTeam, SessionEnd, Swept, UsageRecord }

/** The UTC instant now, as `2026-12-20T09:00:00.000Z`. */
export interface RecordingClock {
  now(): string
}

/** What recording is opened on: the folder in the app's data folder, and the clock. */
export interface RecordingOptions {
  folder: string
  clock: RecordingClock
}

/** Recording, opened on one folder. */
export interface Recording {
  /**
   * Records a session that ended, as the hook does, into the ledger: its responses past its cursor. Busy, where another
   * reader holds the folder throughout the wait.
   */
  record(from: { transcript: SessionEnd }): Promise<Recorded | { status: 'busy' }>
  /**
   * Counts the sessions in Claude Code's `projects` folder with responses past their cursors, as recording them would:
   * sessions, the tickets they name, those naming none, and the oldest response's time. Writes nothing.
   */
  pastSessions(from: { projects: string }): Promise<PastSessions>
  /** Records every session in Claude Code's `projects` folder past its cursor, as the sweep, oldest session first. */
  sweep(from: { projects: string }): Promise<Swept>
  /** Every line of the ledger that this version reads, by month, then as written. */
  lines(): Promise<UsageRecord[]>
  /** Writes the teams whose tickets sessions are recorded on, as the app's connections name them, over those before. */
  setTeams(teams: readonly RecordingTeam[]): Promise<void>
}

export function openRecording({ folder, clock }: RecordingOptions): Recording {
  const now = () => clock.now()
  return {
    async record({ transcript }) {
      const done = await inTurn(folder, now, () => recordSession(folder, transcript, 'hook', now()))
      return done?.done ?? { status: 'busy' }
    },
    pastSessions: ({ projects }) => countPastSessions({ folder, now }, projects),
    sweep: ({ projects }) => sweepPastSessions({ folder, now }, projects),
    async lines() {
      return (await readLedger(folder)).records
    },
    async setTeams(teams) {
      const done = await inTurn(folder, now, () => writeTeams(folder, teams))
      if (!done) throw new Error('Another reader held the recording folder')
    },
  }
}

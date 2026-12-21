// recording/'s entry point (spec #489, "One recording module"): recording a Claude Code session's responses into this
// computer's ledger, reading the ledger back, and the teams whose tickets a session's branches name. Whoever records
// (the hook in scripts/; the app's sweep, its count of past sessions and its page in app/) passes only what differs: the folder and the clock. Nothing
// else reads a transcript, a ledger or a file of the folder itself. Each call runs whole in one of the folder's turns,
// or, for past sessions, each session in one of its own.
import type { UsageRecord } from '../cost/usageRecord.js'
import { openRecordingTokens, type Keychain } from '../secrets/recordingToken.js'
import { inTurn } from './lib/folder.js'
import { readLedger } from './lib/ledgerFiles.js'
import { countPastSessions, sweepPastSessions, type PastSessions, type Swept } from './lib/pastSessions.js'
import { readTokensFor, saveToken, teamPostings, type TeamPosting, type TokenGiven, type TokenSaved } from './lib/postingTokens.js'
import { recordSession, type Recorded, type SessionEnd } from './lib/recordSession.js'
import { writeTeams, type RecordingTeam } from './lib/teams.js'

export type { Keychain, PastSessions, Recorded, RecordingTeam, SessionEnd, Swept, TeamPosting, TokenGiven, TokenSaved, UsageRecord }

/** The UTC instant now, as `2026-12-20T09:00:00.000Z`. */
export interface RecordingClock {
  now(): string
}

/**
 * What recording is opened on: the folder in the app's data folder, the clock, and the keychain recording tokens are
 * kept in, which the app and the hook each load from the keychain's addon, and tests fake.
 */
export interface RecordingOptions {
  folder: string
  clock: RecordingClock
  keychain: Keychain
}

/** Recording, opened on one folder. */
export interface Recording {
  /**
   * Records a session that ended, as the hook does, into the ledger: its responses past its cursor. Busy, where another
   * reader holds the folder throughout the wait. Then reads the recording token of each team whose tickets its new
   * lines name, as posting them will, noting for the page each the keychain couldn't give within its limit.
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
  /** Saves a team's recording token in the keychain, or refuses it, saying why: one that isn't the kind its tracker takes, or is its connection's own. */
  saveToken(given: TokenGiven): Promise<TokenSaved>
  /** Each team written, with whether its recording token is saved and the hook's last failed read of it. */
  posting(): Promise<TeamPosting[]>
}

export function openRecording({ folder, clock, keychain }: RecordingOptions): Recording {
  const now = () => clock.now()
  const tokens = openRecordingTokens(keychain)
  return {
    async record({ transcript }) {
      const done = await inTurn(folder, now, () => recordSession(folder, transcript, 'hook', now()))
      if (!done) return { status: 'busy' }
      await readTokensFor({ folder, now, tokens }, done.done.fresh)
      return done.done.recorded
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
    saveToken: (given) => saveToken({ folder, now, tokens }, given),
    posting: () => teamPostings({ folder, tokens }),
  }
}

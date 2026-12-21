// recording/'s entry point (spec #489, "One recording module"): recording a Claude Code session's responses into this
// computer's ledger, reading the ledger back, the teams whose tickets a session's branches name, and exporting each
// ticket's lines as usage comments and posting them with the team's recording token (ADR 0013). Whoever records
// (the hook in scripts/; the app's sweep, its count of past sessions and its page in app/) passes only what differs: the folder and the clock. Nothing
// else reads a transcript, a ledger or a file of the folder itself. Each call runs whole in one of the folder's turns,
// or, for past sessions, each session in one of its own.
import type { UsageRecord } from '../cost/usageRecord.js'
import { openRecordingTokens, type Keychain } from '../secrets/recordingToken.js'
import { inTurn } from './lib/folder.js'
import { readLedger } from './lib/ledgerFiles.js'
import { countPastSessions, sweepPastSessions, type PastSessions, type Swept } from './lib/pastSessions.js'
import type { Transport } from '../connectors/postComment.js'
import { readExportLogs } from './lib/exportQueue.js'
import { postQueue, removeQueued, waitingComments, type Posted } from './lib/posting.js'
import { saveToken, teamPostings, type TeamPosting, type TokenGiven, type TokenSaved } from './lib/postingTokens.js'
import { recordSession, type Recorded, type SessionEnd } from './lib/recordSession.js'
import { writeTeams, type RecordingTeam } from './lib/teams.js'

export type { Keychain, PastSessions, Posted, Transport, Recorded, RecordingTeam, SessionEnd, Swept, TeamPosting, TokenGiven, TokenSaved, UsageRecord }

/** The UTC instant now, as `2026-12-20T09:00:00.000Z`. */
export interface RecordingClock {
  now(): string
}

/**
 * What recording is opened on: the folder in the app's data folder, the clock, the keychain recording tokens are
 * kept in, which the app and the hook each load from the keychain's addon, and the transport usage comments post
 * through, `fetch` unless given; tests fake the keychain and the transport.
 */
export interface RecordingOptions {
  folder: string
  clock: RecordingClock
  keychain: Keychain
  transport?: Transport
}

/** Recording, opened on one folder. */
export interface Recording {
  /**
   * Records a session that ended, as the hook does, into the ledger: its responses past its cursor. Busy, where another
   * reader holds the folder throughout the wait. Then, where nothing stopped it, exports and posts the queue as the
   * hook, within its time limits (`post`).
   */
  record(from: { transcript: SessionEnd }): Promise<Recorded | { status: 'busy' }>
  /**
   * Queues one usage comment for each ticket, session and month among the ledger's lines not yet exported, then posts
   * every comment waiting, oldest first, but those a ticket refused: none started after 5 s, none waited on past 3 s.
   * A comment leaves the queue only when its ticket accepts it; a team whose token can't be read, or is refused, posts
   * nothing more until the next session ends or a new token is saved; whatever went wrong is noted for the page. As the app.
   */
  post(): Promise<Posted>
  /** Posts one comment again, as the app, though its ticket refused it: Post again. */
  postAgain(runId: string): Promise<Posted>
  /** Takes one comment out of the queue unposted: the page's Remove. Its lines stay in the ledger. Whether it was waiting. */
  remove(runId: string): Promise<boolean>
  /** The run ids of every comment the ledger's lines were exported as, from each month's export log. */
  exported(): Promise<string[]>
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
  /** Each team written, with whether its recording token is saved, the hook's last failed read of it, and its comments waiting. */
  posting(): Promise<TeamPosting[]>
}

export function openRecording({ folder, clock, keychain, transport = globalThis.fetch }: RecordingOptions): Recording {
  const now = () => clock.now()
  const tokens = openRecordingTokens(keychain)
  const posting = { folder, now, tokens, transport }
  return {
    async record({ transcript }) {
      // the hook's time limits run from its start, recording included
      const startedAt = now()
      const done = await inTurn(folder, now, () => recordSession(folder, transcript, 'hook', now()))
      if (!done) return { status: 'busy' }
      // a file newer than this reader knows stops it: it writes and posts nothing, leaving the session to a newer app
      if (done.done.recorded.status === 'recorded') await postQueue(posting, 'hook', { startedAt })
      return done.done.recorded
    },
    post: () => postQueue(posting, 'app'),
    postAgain: (runId) => postQueue(posting, 'app', { only: runId }),
    remove: (runId) => removeQueued(folder, now, runId),
    async exported() {
      const read = await readExportLogs(folder)
      return read.status === 'read' ? read.exported.map(({ runId }) => runId) : []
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
    posting: async () => teamPostings({ folder, tokens }, await waitingComments(folder, now)),
  }
}

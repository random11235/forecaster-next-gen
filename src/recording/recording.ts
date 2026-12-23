// recording/'s entry point (spec #489, "One recording module"): recording a Claude Code session's responses into this
// computer's ledger, reading the ledger back, the teams whose tickets a session's branches name, and exporting each
// ticket's lines as usage comments and posting them with the team's recording token (ADR 0013). Whoever records
// (the hook and the CI step in scripts/; the app's sweep, its count of past sessions and its page in app/) passes only what differs: the folder and the clock. Nothing
// else reads a transcript, a ledger or a file of the folder itself. Each call runs whole in one of the folder's turns,
// or, for past sessions, each session in one of its own.
import type { UsageRecord } from '../cost/usageRecord.js'
import { openRecordingTokens, type Keychain } from '../secrets/recordingToken.js'
import { inTurn } from './lib/folder.js'
import { readLedger } from './lib/ledgerFiles.js'
import { countRecording, countsKept, type Counted, type Counts, type HeldTurns } from './lib/counts.js'
import { countPastSessions, sweepPastSessions, type PastSessions, type Swept } from './lib/pastSessions.js'
import type { Transport } from '../connectors/postComment.js'
import { readExportLogs } from './lib/exportQueue.js'
import { postQueue, removeQueued, waitingComments, type Posted } from './lib/posting.js'
import { deleteRemovedTokens, disconnected, setTeams, type Disconnected } from './lib/disconnected.js'
import { saveToken, teamPostings, type TeamPosting, type TokenGiven, type TokenSaved } from './lib/postingTokens.js'
import { recordSession, type Recorded, type SessionEnd } from './lib/recordSession.js'
import type { RecordingTeam } from './lib/teams.js'
import { keptMonths, LEDGER_MONTHS, prune, type Pruned } from './lib/retention.js'
import { newerIn } from './lib/versions.js'
import { recordCiJob, type CiJob, type CiRecorded } from './lib/ci.js'

export type {
  CiJob,
  CiRecorded,
  Counted,
  Counts,
  Disconnected,
  HeldTurns,
  Keychain,
  Pruned,
  PastSessions,
  Posted,
  Transport,
  Recorded,
  RecordingTeam,
  SessionEnd,
  Swept,
  TeamPosting,
  TokenGiven,
  TokenSaved,
  UsageRecord,
}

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
  /**
   * What wasn't recorded: the responses held past each session's cursor, by the Claude Code version of the turn each
   * read stopped at, the most first, and the lines skipped as lost, in the sessions whose transcripts are still on disk;
   * and the sessions in Claude Code's `projects` folder, where given, whose transcripts can't be read. Apart from those,
   * the ledger's lines naming no ticket, and among them those from a checkout no GitHub team connects. Writes nothing.
   */
  counts(from?: { projects?: string }): Promise<Counts>
  /** Every line of the ledger that this version reads, by month, then as written. */
  lines(): Promise<UsageRecord[]>
  /**
   * Writes the teams whose tickets sessions are recorded on, as the app's connections name them, over those before. The
   * recording token of each no longer among them, or on another repo or Jira site since, is to be deleted, by
   * `deleteRemovedTokens`: until then the team reads as having none, and the app posts nothing with it.
   */
  setTeams(teams: readonly RecordingTeam[]): Promise<void>
  /** The first file in the folder holding a line or a version newer than this app reads, which stops every reader; none where nothing does. */
  newer(): Promise<string | undefined>
  /**
   * Deletes each month of the ledger, with its export log, once every day in it is older than the months kept, but one
   * holding a line naming a ticket not yet exported; and the file of each session whose transcripts are
   * all gone. The queue is left as it is. As the app does when it starts; throws where another reader holds the folder throughout.
   */
  prune(): Promise<Pruned>
  /** How many months the ledger keeps: the setting, or its default. */
  keptMonths(): Promise<number>
  /** Saves a team's recording token in the keychain, or refuses it, saying why: one that isn't the kind its tracker takes, or is its connection's own. */
  saveToken(given: TokenGiven): Promise<TokenSaved>
  /**
   * Deletes from the keychain each recording token `setTeams` left to delete: why each it wouldn't delete wasn't, for
   * the next call to try again, by any app opened on the folder. The old repo's comments waiting stay, posting nothing.
   */
  deleteRemovedTokens(): Promise<string[]>
  /** What repos no longer connected leave behind: tokens the keychain wouldn't delete, and comments waiting that no team posts. */
  disconnected(): Promise<Disconnected>
  /** Each team written, with whether its recording token is saved, the hook's last failed read of it, and its comments waiting. */
  posting(): Promise<TeamPosting[]>
}

/**
 * Records a GitHub Actions job's Claude Code sessions as the CI step (#609), into `folder`, a fresh temporary folder the
 * job throws away: each response once, as `forecaster.recorder: ci`, on the ticket its branches name, else the step's
 * `issue` input's, else `GITHUB_HEAD_REF`'s; then each ticket's lines exported as one usage comment stamped `ci`, and
 * posted with the job's token through `transport`, `fetch` unless given. Lines naming no ticket are only counted.
 */
export function recordCi({ folder, clock, transport = globalThis.fetch }: Omit<RecordingOptions, 'keychain'>, job: CiJob): Promise<CiRecorded> {
  return recordCiJob({ folder, now: () => clock.now(), transport }, job)
}

/** What posting came to where a newer file stopped it: nothing posted, and the queue left to a newer app. */
const NOTHING_POSTED: Posted = { posted: 0, waiting: 0 }

export function openRecording({ folder, clock, keychain, transport = globalThis.fetch }: RecordingOptions): Recording {
  const now = () => clock.now()
  const tokens = openRecordingTokens(keychain)
  const counted = countsKept()
  const posting = { folder, now, tokens, transport }
  const left = new Map<string, RecordingTeam>()
  /** Runs `work` in one of the folder's turns; throws where another reader holds it throughout the wait. */
  const turn = async <T>(work: () => Promise<T>): Promise<T> => {
    const done = await inTurn(folder, now, work)
    if (!done) throw new Error('Another reader held the recording folder')
    return done.done
  }
  return {
    async record({ transcript }) {
      // the hook's time limits run from its start, recording included
      const startedAt = now()
      const done = await inTurn(folder, now, async () => {
        // a line or a file newer than this reader knows stops it whole, before it writes anything
        const newer = await newerIn(folder)
        if (newer !== undefined) return { recorded: { status: 'stopped', why: 'newer', file: newer } satisfies Recorded }
        return recordSession(folder, transcript, 'hook', now())
      })
      if (!done) return { status: 'busy' }
      // a file newer than this reader knows stops it: it writes and posts nothing, leaving the session to a newer app
      if (done.done.recorded.status === 'recorded') await postQueue(posting, 'hook', { startedAt })
      return done.done.recorded
    },
    // a file newer than this reader knows stops the app's posting and sweeping as it stops the hook: none posts or records
    post: async () => ((await newerIn(folder)) === undefined ? postQueue(posting, 'app') : NOTHING_POSTED),
    postAgain: async (runId) => ((await newerIn(folder)) === undefined ? postQueue(posting, 'app', { only: runId }) : NOTHING_POSTED),
    remove: (runId) => removeQueued(folder, now, runId),
    async exported() {
      const read = await readExportLogs(folder)
      return read.status === 'read' ? read.exported.map(({ runId }) => runId) : []
    },
    async pastSessions({ projects }) {
      const newer = await newerIn(folder)
      return newer === undefined ? countPastSessions({ folder, now }, projects) : { status: 'stopped', why: 'newer', file: newer }
    },
    async sweep({ projects }) {
      const newer = await newerIn(folder)
      return newer === undefined ? sweepPastSessions({ folder, now }, projects) : { status: 'stopped', why: 'newer', file: newer }
    },
    counts: ({ projects } = {}) => countRecording(folder, now(), counted, projects),
    async lines() {
      return (await readLedger(folder)).records
    },
    async setTeams(teams) {
      await turn(() => setTeams(folder, teams, left))
    },
    newer: () => newerIn(folder),
    prune: () => turn(() => prune(folder, now())),
    async keptMonths() {
      const kept = await keptMonths(folder)
      return kept.status === 'read' ? kept.months : LEDGER_MONTHS
    },
    saveToken: (given) => saveToken({ folder, now, tokens }, given),
    deleteRemovedTokens: () => deleteRemovedTokens({ folder, now, tokens }),
    disconnected: async () => disconnected({ folder, tokens }, await waitingComments(folder, now)),
    posting: async () => teamPostings({ folder, tokens }, await waitingComments(folder, now)),
  }
}

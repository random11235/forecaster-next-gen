import type { CostContext, MarkedTicket, MarkedTicketsRead, RecordsShown, TicketLink, UnmatchedSetup } from '../../forecast/costingPort.js'
import type { CostStorage, StoredAgentSetup, StoredRecordedTicket, UsageRecord } from '../costStorage.js'
import { readUsageRecord, USAGE_RECORD_MARKER } from '../usageRecord.js'
import { HARNESSES } from './harnesses.js'
import { recordMatches } from './measuredUsage.js'

// Usage records read from the tracker (spec #451, "Reading records"): through the context's reader, with the marker
// cost/ names; each marked comment parsed strictly, keeping only the record's fields, never its text or author, so
// records from any commenter count. What they come to on Agent setups: when read, those matching no setup, and those
// that couldn't be read, with their tickets.

/** Why a read of records failed, as Agent setups says it after "The read on 6 Dec 2026 failed: ". */
const FAILED: Record<Extract<MarkedTicketsRead, { ok: false }>['failure'], string> = {
  unavailable: 'the tracker can’t be reached just now, or is limiting requests',
  unauthorised: 'the tracker refused the token',
  notFound: 'the tracker can’t find the connection’s repo or project',
  invalidQuery: 'the tracker refused the search',
  outOfScope: 'the tracker refused the search',
  keychainFailed: 'this computer’s keychain couldn’t give the token',
  notConnected: 'no tracker is connected',
  notRead: 'records can’t be read from this tracker yet',
}

/**
 * Reads the team's usage records through the context's reader, at `now`, replacing those last read; a failed read
 * keeps them, saying why. Nothing without a reader, as in the browser build.
 */
export async function readRecords(storage: CostStorage, { teamId, readMarked }: CostContext, now: string): Promise<void> {
  if (!readMarked) return
  const read = await readMarked(USAGE_RECORD_MARKER)
  if (!read.ok) {
    const kept = storage.usageRecords(teamId) ?? { readAt: undefined, tickets: [] }
    storage.saveUsageRecords(teamId, { ...kept, failed: { at: now, reason: FAILED[read.failure] } })
    return
  }
  storage.saveUsageRecords(teamId, { readAt: now, tickets: read.tickets.map(recordedTicket), failed: undefined })
}

/** A marked ticket's records, each comment parsed strictly: its fields kept, or counted as unreadable. */
function recordedTicket({ id, url, finishedAt, comments }: MarkedTicket): StoredRecordedTicket {
  const records: UsageRecord[] = []
  let unreadable = 0
  for (const comment of comments) {
    const read = readUsageRecord(comment)
    if (read.ok) records.push(read.record)
    else unreadable += 1
  }
  return { id, url, finishedAt, records, unreadable }
}

/** A ticket as a screen names it: `#12` for an issue numbered 12, else the last part of where it is shown (`ABC-12`). */
function ticketLink(url: string): TicketLink {
  const last = url.replace(/\/+$/, '').split('/').at(-1) ?? url
  return { url, name: /^\d+$/.test(last) ? `#${last}` : last }
}

/**
 * The records last read, as Agent setups says them, against the team's setups as they are now; none in the browser
 * build, which reads none. Each run is counted once, by its run id.
 */
export function recordsShown(storage: CostStorage, { teamId, readMarked }: CostContext, setups: readonly StoredAgentSetup[]): RecordsShown | undefined {
  if (!readMarked) return undefined
  const stored = storage.usageRecords(teamId)
  const runs = new Map<string, UsageRecord>()
  for (const { records } of stored?.tickets ?? []) for (const record of records) if (!runs.has(record.runId)) runs.set(record.runId, record)
  const unmatched = [...runs.values()].filter((record) => !setups.some((setup) => recordMatches(record, setup)))
  const withUnreadable = (stored?.tickets ?? []).filter(({ unreadable }) => unreadable > 0)
  return {
    ...(stored?.readAt !== undefined && { readAt: stored.readAt }),
    ...(stored?.failed && { failed: stored.failed }),
    unmatched: unmatched.length,
    unmatchedSetups: unmatchedSetups(unmatched),
    unreadable: {
      count: withUnreadable.reduce((sum, { unreadable }) => sum + unreadable, 0),
      tickets: withUnreadable.map(({ url }) => ticketLink(url)),
    },
  }
}

/** Runs matching no setup, grouped by harness, model and effort, each group as a setup to add; the most runs first, then by name. */
function unmatchedSetups(runs: readonly UsageRecord[]): UnmatchedSetup[] {
  const groups = new Map<string, UnmatchedSetup>()
  for (const { harness, effort, models } of runs) {
    // a run of several models is grouped under the one it used most tokens of
    const tokensOf = ({ tokens }: UsageRecord['models'][number]) => tokens.input + tokens.output + tokens.cacheWrite + tokens.cacheRead
    const main = models.reduce((most, model) => (tokensOf(model) > tokensOf(most) ? model : most))
    const key = JSON.stringify([harness, main.provider, main.id, effort])
    const group = groups.get(key) ?? {
      name: `${HARNESSES[harness].name} · ${main.id} · ${effort}`,
      harness,
      effort,
      provider: main.provider,
      model: main.id,
      runs: 0,
    }
    group.runs += 1
    groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => b.runs - a.runs || a.name.localeCompare(b.name))
}

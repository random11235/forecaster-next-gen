import type { CostContext, RecordingUsageView } from '../../forecast/costingPort.js'
import { usageRecordsOf, type Kept } from './agentSetups.js'
import { mixedTickets } from './measuredUsage.js'
import { USAGE_COMMENT_MARKER_V1, writeUsageComment } from '../usageRecord.js'
import { HARNESSES } from './harnesses.js'
import type { StoredUsageRecords } from '../costStorage.js'

/**
 * The Recording usage page: the recorder records headless Claude Code runs, so the page names its harness and effort
 * levels, and shows a record as the recorder writes it; and, where the context reads the tracker, the tickets worked
 * with mixed setups, counted from the records Agent setups counts them from (#599), this computer's ledger's included;
 * and when the CI step last recorded, from the `ci` stamp on the usage comments it posted (#609).
 */
export function recordingUsageView(kept: Kept, context: CostContext): RecordingUsageView {
  const { name, efforts, provider } = HARNESSES.claudeCode
  const example = writeUsageComment({
    version: 1,
    runId: '6f1c2b9e-3d4a-4e8b-9a51-0c7d2e8f4b13',
    timestamp: '2026-12-06T09:00:00Z',
    harness: 'claudeCode',
    harnessVersion: '2.1.331',
    effort: 'high',
    models: [{ provider: 'anthropic', id: 'claude-opus-5-5', tokens: { input: 512, output: 41207, cacheWrite: 84211, cacheRead: 2311870 } }],
  })
  const view = { marker: USAGE_COMMENT_MARKER_V1, harness: { harness: 'claudeCode', name, efforts, provider }, example }
  if (!context.readMarked) return view
  const ciLast = lastCiRecord(kept.storage.usageRecords(context.teamId))
  return { ...view, mixed: mixedTickets(usageRecordsOf(kept, context.teamId)), ...(ciLast !== undefined && { ciLast }) }
}

/** The latest timestamp of a usage comment the CI step posted, stamped `ci`, among the records read; none where none is. */
function lastCiRecord(records: StoredUsageRecords | undefined): string | undefined {
  let last: string | undefined
  for (const ticket of records?.tickets ?? []) {
    for (const record of ticket.records) {
      if (record.version === 2 && record.recorder === 'ci' && (last === undefined || Date.parse(record.timestamp) > Date.parse(last))) last = record.timestamp
    }
  }
  return last
}

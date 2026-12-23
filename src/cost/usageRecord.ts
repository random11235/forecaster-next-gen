// cost/'s usage formats (spec #451; spec #489, "The ledger"): the usage record, one model response as one line of a
// computer's ledger, and the usage comment a ticket's usage is posted to it as, under either version's marker; and
// the export of a ticket's records as a comment. cost/ owns them, writing and parsing them strictly; whoever records
// builds a record (recording/), and the command-line recorder (scripts/recordUsage.ts) a comment, from a `result` event.
// Tokens only, never a cost: they are priced when read.

export type { UsageComment, UsageCommentModel, UsageCommentV1, UsageCommentV2, UsageTicket } from './costStorage.js'
export {
  isUsageTicket,
  readUsageRecord,
  readUsageRecords,
  USAGE_RECORD_VERSION,
  writeUsageRecord,
  type UsageRecord,
  type UsageRecorder,
  type UsageRecordRead,
  type UsageRecordsRead,
} from './lib/ledgerLine.js'
export { readUsageComment, USAGE_COMMENT_MARKER_V1, USAGE_COMMENT_MARKER_V2, writeUsageComment, type UsageCommentRead } from './lib/usageComment.js'
export { exportUsageComment, recordTokens, usageCommentKey, type UsageCommentExport } from './lib/commentExport.js'
export { usageCommentOfResult, type RunLabels } from './lib/resultComment.js'

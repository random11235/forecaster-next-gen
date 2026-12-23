import type { TokenKind, UsageCommentModel, UsageCommentV2 } from '../costStorage.js'
import type { UsageRecord } from './ledgerLine.js'
import { orderedTicket } from './ledgerLine.js'
import { sha256Hex } from './sha256.js'
import { sortedModels, V2_RUN_ID } from './usageComment.js'

// Exporting a ticket's usage records (spec #489, "Exporting to tickets"): one session's lines on one ticket summed per
// model into one version 2 usage comment, its run id the sha256 of the session id, a `/` and a uuid, so the session id
// never leaves the computer. A line with no ticket is never exported.

/** The comment a ticket's lines export as; or why they can't, as a clause: `a line names no ticket`. */
export type UsageCommentExport = { ok: true; comment: UsageCommentV2 } | { ok: false; reason: string }

/**
 * A usage record's tokens by the kinds `cost/` prices: OpenTelemetry's input counts both cache kinds, so its uncached
 * input is its input less its cache reads and cache writes; output, reasoning included, is priced as output.
 */
export const recordTokens = (record: UsageRecord): Record<TokenKind, number> => ({
  input: record['gen_ai.usage.input_tokens'] - record['gen_ai.usage.cache_read.input_tokens'] - record['gen_ai.usage.cache_write.input_tokens'],
  output: record['gen_ai.usage.output_tokens'],
  cacheWrite: record['gen_ai.usage.cache_write.input_tokens'],
  cacheRead: record['gen_ai.usage.cache_read.input_tokens'],
})

/**
 * What one usage comment is of, as a key: a line's ticket, session, harness and effort. Whatever groups the ledger's
 * lines into comments, to count them here or to post them, groups them by this, so both make the same comments.
 */
export const usageCommentKey = (record: UsageRecord): string =>
  JSON.stringify([
    record['forecaster.ticket'] && orderedTicket(record['forecaster.ticket']),
    record['gen_ai.conversation.id'],
    record['forecaster.harness.name'],
    record['gen_ai.request.reasoning.level'],
  ])

/** OpenTelemetry's provider names as models.dev names the providers, where they differ, so a comment's models match setups'. */
const MODELS_DEV: Record<string, string> = { 'aws.bedrock': 'amazon-bedrock', 'gcp.vertex_ai': 'google-vertex-anthropic' }

/**
 * The version 2 usage comment of `records`, one session's lines on one ticket, all of one harness at one effort (or
 * none): tokens summed per model, its harness version and timestamp its latest line's, its run id the sha256 of
 * the session id, a `/` and `uuid`; stamped `ci` where the CI step recorded every line. Lines naming no ticket, or of another ticket, session, harness or effort, are refused.
 */
export function exportUsageComment(records: readonly UsageRecord[], uuid: string): UsageCommentExport {
  const [first] = records
  if (!first) return { ok: false, reason: 'there are no lines' }
  const ticket = first['forecaster.ticket']
  if (!ticket || records.some((record) => !record['forecaster.ticket'])) return { ok: false, reason: 'a line names no ticket' }
  const same = (what: string, of: (record: UsageRecord) => unknown) =>
    records.every((record) => JSON.stringify(of(record)) === JSON.stringify(of(first))) || what
  const differ = [
    same('ticket', (record) => record['forecaster.ticket'] && orderedTicket(record['forecaster.ticket'])),
    same('session', (record) => record['gen_ai.conversation.id']),
    same('harness', (record) => record['forecaster.harness.name']),
    same('effort', (record) => record['gen_ai.request.reasoning.level']),
  ].find((one) => one !== true)
  if (differ !== undefined) return { ok: false, reason: `the lines are of more than one ${differ}` }
  const runId = `${sha256Hex(first['gen_ai.conversation.id'])}/${uuid}`
  if (!V2_RUN_ID.test(runId)) return { ok: false, reason: 'the uuid isn’t a lowercase uuid' }
  const latest = records.reduce((last, record) => (Date.parse(record.time) > Date.parse(last.time) ? record : last))
  const models = new Map<string, UsageCommentModel>()
  for (const record of records) {
    const provider = MODELS_DEV[record['gen_ai.provider.name']] ?? record['gen_ai.provider.name']
    const id = record['gen_ai.response.model']
    const key = JSON.stringify([provider, id])
    const model = models.get(key) ?? { provider, id, tokens: { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 } }
    const tokens = recordTokens(record)
    for (const kind of Object.keys(tokens) as TokenKind[]) model.tokens[kind] += tokens[kind]
    models.set(key, model)
  }
  return {
    ok: true,
    comment: {
      version: 2,
      runId,
      ticket: orderedTicket(ticket),
      timestamp: latest.time,
      harness: first['forecaster.harness.name'],
      harnessVersion: latest['forecaster.harness.version'],
      effort: first['gen_ai.request.reasoning.level'],
      models: sortedModels([...models.values()]),
      // the CI step's comments say so, for the page's "CI last recorded on…"
      ...(records.every((record) => record['forecaster.recorder'] === 'ci') && { recorder: 'ci' as const }),
    },
  }
}

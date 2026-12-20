// The usage record (spec #451, docs/design/cost.md): what a run leaves on its ticket, as a comment, so measured usage
// can be read back from the tracker. cost/ owns its format, writing it and parsing it strictly; the recorder script
// (scripts/recordUsage.ts) builds one from a headless Claude Code run's `result` event. A record holds tokens only, never
// a cost: they are priced when they are read.
import type { TokenKind, UsageComment, UsageCommentModel } from './costStorage.js'
import { effortOf, HARNESSES, isHarness } from './lib/harnesses.js'

/** The line a record's comment opens with, which the tracker is searched for. */
export const USAGE_COMMENT_MARKER_V1 = 'Forecaster usage record v1'

// the record's fields, which the cost store keeps as read
export type { UsageComment, UsageCommentModel }

/** A record read, or built; or why it couldn't be, as a clause: `it has no run id`. */
export type UsageCommentRead = { ok: true; record: UsageComment } | { ok: false; reason: string }

/** What the `result` event doesn't say about a run, which whoever records it gives. */
export interface RunLabels {
  harness: string
  harnessVersion: string
  effort: string
  /** A UTC instant. */
  timestamp: string
}

const KINDS: readonly TokenKind[] = ['input', 'output', 'cacheWrite', 'cacheRead']

/**
 * The comment a record is posted as: the marker line, then its fields in a fenced JSON block, in a fixed order, so the
 * same record is always written byte for byte the same.
 */
export function writeUsageComment(record: UsageComment): string {
  const ordered = {
    version: record.version,
    runId: record.runId,
    timestamp: record.timestamp,
    harness: record.harness,
    harnessVersion: record.harnessVersion,
    effort: record.effort,
    models: sortedModels(record.models).map(({ provider, id, tokens }) => ({
      provider,
      id,
      tokens: Object.fromEntries(KINDS.map((kind) => [kind, tokens[kind]])),
    })),
  }
  return `${USAGE_COMMENT_MARKER_V1}\n\n\`\`\`json\n${JSON.stringify(ordered, null, 2)}\n\`\`\`\n`
}

/**
 * The record a comment holds: the marker as its first line, then one fenced JSON block holding every field and
 * nothing else. A field missing, of the wrong kind or out of range makes the record unreadable: none is ever defaulted.
 */
export function readUsageComment(comment: string): UsageCommentRead {
  const text = comment.replace(/\r\n/g, '\n').trim()
  const lines = text.split('\n')
  if (lines[0]?.trim() !== USAGE_COMMENT_MARKER_V1) return refused(`it doesn't open with “${USAGE_COMMENT_MARKER_V1}”`)
  // only blank lines between the marker and the block, and nothing after it; none opens it when nothing follows the marker
  const open = lines.findIndex((line, index) => index > 0 && line.trim() !== '')
  const opening = lines[open]
  const close = lines.length - 1
  const closing = text.slice(text.lastIndexOf('\n') + 1)
  if (opening === undefined || !/^```json\s*$/.test(opening) || close <= open || !/^```\s*$/.test(closing)) {
    return refused('it isn’t the marker line, then one fenced JSON block and nothing else')
  }
  let fields: unknown
  try {
    fields = JSON.parse(lines.slice(open + 1, close).join('\n'))
  } catch {
    return refused('its JSON block isn’t JSON')
  }
  return checked(fields)
}

/**
 * The record of a headless Claude Code run, from its `result` event and what `run` says the event doesn't: tokens by
 * kind per model from `modelUsage`. Claude Code already counts thinking inside `outputTokens`, and 5-minute and 1-hour
 * cache writes inside `cacheCreationInputTokens`, so those are taken as they are, each counted once. An event that
 * isn't a `result`, or has no `modelUsage`, is refused.
 */
export function usageCommentOfResult(event: unknown, run: RunLabels): UsageCommentRead {
  if (!isRecord(event) || event.type !== 'result') {
    return refused(`it isn’t a result event${isRecord(event) && typeof event.type === 'string' ? ` (its type is ${event.type})` : ''}`)
  }
  const usage = event.modelUsage
  if (!isRecord(usage) || Object.keys(usage).length === 0) return refused('the result event has no modelUsage')
  const models: unknown[] = []
  for (const [model, used] of Object.entries(usage)) {
    if (!isRecord(used)) return refused(`modelUsage's ${model} isn’t an object`)
    models.push({
      provider: providerOf(used.provider),
      id: model,
      tokens: { input: used.inputTokens, output: used.outputTokens, cacheWrite: used.cacheCreationInputTokens, cacheRead: used.cacheReadInputTokens },
    })
  }
  if (run.harness !== 'claudeCode') return refused('the recorder records Claude Code runs only: give --harness claudeCode')
  return checked({ version: 1, runId: event.session_id, ...run, models })
}

/**
 * Who served a model, as models.dev names the provider: Claude Code's `firstParty` (or none given) is Anthropic's own
 * API; Bedrock and Vertex have their own providers on models.dev; any other is kept as Claude Code names it.
 */
function providerOf(provider: unknown): unknown {
  if (provider === undefined || provider === 'firstParty') return 'anthropic'
  const modelsDev: Record<string, string> = { bedrock: 'amazon-bedrock', vertex: 'google-vertex-anthropic' }
  return typeof provider === 'string' && Object.hasOwn(modelsDev, provider) ? modelsDev[provider] : provider
}

const FIELDS = ['version', 'runId', 'timestamp', 'harness', 'harnessVersion', 'effort', 'models'] as const
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/

/** `fields` as a record, if each is there, of its kind and in range, and there's nothing else; or the first that isn't. */
function checked(fields: unknown): UsageCommentRead {
  if (!isRecord(fields)) return refused('its JSON isn’t an object')
  const extra = Object.keys(fields).find((key) => !(FIELDS as readonly string[]).includes(key))
  if (extra !== undefined) return refused(`it has a field no record has: ${extra}`)
  const { version, runId, timestamp, harness, harnessVersion, effort, models } = fields
  if (version !== 1) return refused('its version isn’t 1')
  if (!isText(runId)) return refused('it has no run id')
  // a calendar date that doesn't exist, such as 30 February, reads back as another day
  if (typeof timestamp !== 'string' || !INSTANT.test(timestamp) || !isRealInstant(timestamp)) {
    return refused('its timestamp isn’t a UTC instant, such as 2026-12-06T09:00:00Z')
  }
  if (typeof harness !== 'string' || !isHarness(harness)) return refused(`its harness isn’t one of ${Object.keys(HARNESSES).join(', ')}`)
  if (!isText(harnessVersion)) return refused('it has no harness version')
  const level = typeof effort === 'string' ? effortOf(harness, effort) : undefined
  if (level === undefined) return refused(`its effort isn’t one of ${HARNESSES[harness].name}’s: ${HARNESSES[harness].efforts.join(', ')}`)
  if (!Array.isArray(models) || models.length === 0) return refused('it has no models')
  const read: UsageCommentModel[] = []
  for (const model of models) {
    const one = modelOf(model)
    if (typeof one === 'string') return refused(one)
    if (read.some(({ provider, id }) => provider === one.provider && id === one.id)) return refused(`it has ${one.provider}/${one.id} twice`)
    read.push(one)
  }
  return { ok: true, record: { version, runId, timestamp, harness, harnessVersion, effort: level, models: sortedModels(read) } }
}

/** `model` as a record's model, or why it isn't one. */
function modelOf(model: unknown): UsageCommentModel | string {
  if (!isRecord(model) || Object.keys(model).some((key) => !['provider', 'id', 'tokens'].includes(key))) return 'a model isn’t a provider, id and tokens'
  const { provider, id, tokens } = model
  if (!isText(provider) || !isText(id)) return 'a model has no provider or id'
  if (!isRecord(tokens) || Object.keys(tokens).length !== KINDS.length) return `${provider}/${id}’s tokens aren’t its ${KINDS.join(', ')}`
  const counted: Partial<Record<TokenKind, number>> = {}
  for (const kind of KINDS) {
    const count = tokens[kind]
    if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) return `${provider}/${id}’s ${kind} isn’t a whole number of tokens, 0 or more`
    counted[kind] = count
  }
  // each kind was checked above, so every one is there
  return { provider, id, tokens: counted as Record<TokenKind, number> }
}

/** Why a record can't be read, or built: `why`, in a clause, such as `it has no run id`. */
/** Whether `instant` names a real moment: one that reads back as the same date and time. */
function isRealInstant(instant: string): boolean {
  const time = Date.parse(instant)
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 19) === instant.slice(0, 19)
}

const refused = (why: string): UsageCommentRead => ({ ok: false, reason: why })

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''

/** Models in a fixed order, by provider, then id, whatever order they came in. */
function sortedModels<T extends { provider: string; id: string }>(models: readonly T[]): T[] {
  const key = ({ provider, id }: T): string => `${provider}\u0000${id}`
  return [...models].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0))
}

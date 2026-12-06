// The usage record (spec #451, docs/design/cost.md): what a run leaves on its ticket, as a comment, so measured usage
// can be read back from the tracker. cost/ owns its format, writing it and parsing it strictly; the recorder script
// (scripts/recordUsage.ts) builds one from a headless Claude Code run's `result` event. A record holds tokens only, never
// a cost: they are priced when they are read.
import type { Effort, Harness, TokenKind } from './costStorage.js'
import { effortOf, HARNESSES, isHarness } from './lib/harnesses.js'

/** The line a record's comment opens with, which the tracker is searched for. */
export const USAGE_RECORD_MARKER = 'Forecaster usage record v1'

/** One model a run used, by its provider and id as models.dev names them, and the tokens of each kind it used. */
export interface UsageRecordModel {
  provider: string
  id: string
  tokens: Record<TokenKind, number>
}

/** What a run used: its tokens by kind per model, which harness (and its version) at which effort, the run's id and when it ran. */
export interface UsageRecord {
  version: 1
  /** The run's id, Claude Code's `session_id`: two records with the same one are the same run. */
  runId: string
  /** When the run was recorded, a UTC instant. */
  timestamp: string
  harness: Harness
  harnessVersion: string
  effort: Effort
  /** At least one, each model once, in order of provider, then id. */
  models: UsageRecordModel[]
}

/** A record read, or built; or why it couldn't be, as a clause: `it has no run id`. */
export type UsageRecordRead = { ok: true; record: UsageRecord } | { ok: false; reason: string }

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
export function writeUsageRecord(record: UsageRecord): string {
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
  return `${USAGE_RECORD_MARKER}\n\n\`\`\`json\n${JSON.stringify(ordered, null, 2)}\n\`\`\`\n`
}

/**
 * The record a comment holds: the marker as its first line, then one fenced JSON block holding every field and
 * nothing else. A field missing, of the wrong kind or out of range makes the record unreadable: none is ever defaulted.
 */
export function readUsageRecord(comment: string): UsageRecordRead {
  const lines = comment.replace(/\r\n/g, '\n').trim().split('\n')
  if (lines[0]?.trim() !== USAGE_RECORD_MARKER) return refused(`it doesn't open with “${USAGE_RECORD_MARKER}”`)
  // only blank lines between the marker and the block, and nothing after it
  const open = lines.findIndex((line, index) => index > 0 && line.trim() !== '')
  const close = lines.length - 1
  if (open < 0 || !/^```json\s*$/.test(lines[open] ?? '') || close <= open || !/^```\s*$/.test(lines[close] ?? '')) {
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
export function usageRecordOfResult(event: unknown, run: RunLabels): UsageRecordRead {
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
function checked(fields: unknown): UsageRecordRead {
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
  const read: UsageRecordModel[] = []
  for (const model of models) {
    const one = modelOf(model)
    if (typeof one === 'string') return refused(one)
    if (read.some(({ provider, id }) => provider === one.provider && id === one.id)) return refused(`it has ${one.provider}/${one.id} twice`)
    read.push(one)
  }
  return { ok: true, record: { version, runId, timestamp, harness, harnessVersion, effort: level, models: sortedModels(read) } }
}

/** `model` as a record's model, or why it isn't one. */
function modelOf(model: unknown): UsageRecordModel | string {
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

const refused = (why: string): UsageRecordRead => ({ ok: false, reason: why })

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''

/** Models in a fixed order, by provider, then id, whatever order they came in. */
function sortedModels<T>(models: readonly T[]): T[] {
  const key = (model: T): string => (isRecord(model) ? `${String(model.provider)}\u0000${String(model.id)}` : '')
  return [...models].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0))
}

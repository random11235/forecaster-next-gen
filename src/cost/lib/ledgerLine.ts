import type { Effort, Harness, UsageTicket } from '../costStorage.js'
import { isCount, isInstant, isObject, isText, parsedJson } from './fields.js'
import { effortOf, isHarness } from './harnesses.js'

// The usage record (spec #489, "The ledger"): one model response as one line of a computer's ledger, JSON Lines in
// UTF-8, its keys OpenTelemetry's gen-ai names where the meaning matches and Forecaster's own under `forecaster.`, in a
// fixed order, so the same response is always the same bytes. Version 1, whose JSON Schema the repo publishes
// (docs/design/usage-record.schema.json). It knows no harness's transcripts: whoever records builds the line.

/** The line format's version this reader knows, and writes. */
export const USAGE_RECORD_VERSION = 1

/** One model response: its tokens with OpenTelemetry's meanings, input counting both cache kinds and output reasoning. */
export interface UsageRecord {
  'forecaster.record.version': 1
  /** `<harness>:` and the sha256 hex of the harness's response key: two lines with one id are one response. */
  'forecaster.record.id': string
  /** One response, or a whole run read from a `result` event, which has no per-response ids. */
  'forecaster.record.kind': 'response' | 'run'
  'forecaster.recorder': UsageRecorder
  /** When the response happened, a UTC instant. */
  time: string
  /** When the line was written, a UTC instant. */
  'forecaster.recorded_at': string
  'forecaster.harness.name': Harness
  'forecaster.harness.version': string
  /** OpenTelemetry's provider name, such as `anthropic`. */
  'gen_ai.provider.name': string
  /** The model id exactly as the agent wrote it, normalised when read. */
  'gen_ai.response.model': string
  /** The effort, or null where none is named. */
  'gen_ai.request.reasoning.level': Effort | null
  /** The agent's session id; a subagent's lines take their session's. */
  'gen_ai.conversation.id': string
  /** All input, both cache kinds included. */
  'gen_ai.usage.input_tokens': number
  'gen_ai.usage.cache_read.input_tokens': number
  'gen_ai.usage.cache_write.input_tokens': number
  /** All output, reasoning included. */
  'gen_ai.usage.output_tokens': number
  /** Part of output, where the agent reports it. */
  'gen_ai.usage.reasoning.output_tokens'?: number
  /** Part of cache write, where the agent splits 1-hour writes from 5-minute ones. */
  'forecaster.usage.cache_write_1h.input_tokens'?: number
  'forecaster.speed'?: 'fast' | 'normal'
  /** The ticket the response's branch names; absent where none is named. */
  'forecaster.ticket'?: UsageTicket
}

/** What wrote a line: the session-end hook, the app's sweep, the CI step, the command-line recorder, or OpenTelemetry. */
export type UsageRecorder = 'hook' | 'sweep' | 'ci' | 'cli' | 'otel'

/** A line read; or one of a newer version than this reader knows, held to be read by a newer one; or why it is unreadable. */
export type UsageRecordRead = { status: 'read'; record: UsageRecord } | { status: 'held'; version: number } | { status: 'unreadable'; reason: string }

/** A ledger's lines: those read, in order, how many couldn't be, and those held, as they were. */
export interface UsageRecordsRead {
  records: UsageRecord[]
  unreadable: number
  held: string[]
}

/** Every key a line can have, in the order it is written. */
const KEYS = [
  'forecaster.record.version',
  'forecaster.record.id',
  'forecaster.record.kind',
  'forecaster.recorder',
  'time',
  'forecaster.recorded_at',
  'forecaster.harness.name',
  'forecaster.harness.version',
  'gen_ai.provider.name',
  'gen_ai.response.model',
  'gen_ai.request.reasoning.level',
  'gen_ai.conversation.id',
  'gen_ai.usage.input_tokens',
  'gen_ai.usage.cache_read.input_tokens',
  'gen_ai.usage.cache_write.input_tokens',
  'gen_ai.usage.output_tokens',
  'gen_ai.usage.reasoning.output_tokens',
  'forecaster.usage.cache_write_1h.input_tokens',
  'forecaster.speed',
  'forecaster.ticket',
] as const satisfies readonly (keyof UsageRecord)[]

const OPTIONAL: readonly string[] = [
  'gen_ai.usage.reasoning.output_tokens',
  'forecaster.usage.cache_write_1h.input_tokens',
  'forecaster.speed',
  'forecaster.ticket',
]
const RECORDERS: readonly string[] = ['hook', 'sweep', 'ci', 'cli', 'otel']

/** The line a response is kept as, with no line end: its keys in a fixed order, a ticket's too. */
export function writeUsageRecord(record: UsageRecord): string {
  const ordered: Record<string, unknown> = {}
  for (const key of KEYS) if (record[key] !== undefined) ordered[key] = record[key]
  const ticket = record['forecaster.ticket']
  if (ticket) ordered['forecaster.ticket'] = orderedTicket(ticket)
  return JSON.stringify(ordered)
}

/** A ledger's text, line by line; a blank line, as after the last line end, is no line. */
export function readUsageRecords(text: string): UsageRecordsRead {
  const read: UsageRecordsRead = { records: [], unreadable: 0, held: [] }
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue
    const one = readUsageRecord(line)
    if (one.status === 'read') read.records.push(one.record)
    else if (one.status === 'held') read.held.push(line)
    else read.unreadable += 1
  }
  return read
}

/**
 * One line, read strictly: a key missing, unknown, of the wrong kind or out of range, or cache counts exceeding the
 * input, makes it unreadable, never defaulted. A line of a newer version is held, whatever else it holds.
 */
export function readUsageRecord(line: string): UsageRecordRead {
  const parsed = parsedJson(line)
  if (!parsed) return unreadable('it isn’t JSON')
  const fields = parsed.json
  if (!isObject(fields)) return unreadable('it isn’t a JSON object')
  const version = fields['forecaster.record.version']
  if (typeof version === 'number' && Number.isSafeInteger(version) && version > USAGE_RECORD_VERSION) return { status: 'held', version }
  if (version !== USAGE_RECORD_VERSION) return unreadable(`its version isn’t ${USAGE_RECORD_VERSION}`)
  const extra = Object.keys(fields).find((key) => !(KEYS as readonly string[]).includes(key))
  if (extra !== undefined) return unreadable(`it has a key no line has: ${extra}`)
  const missing = KEYS.find((key) => !OPTIONAL.includes(key) && !(key in fields))
  if (missing !== undefined) return unreadable(`it has no ${missing}`)
  const why = problem(fields)
  // every key was checked above, of its kind and in range
  return why === undefined ? { status: 'read', record: fields as unknown as UsageRecord } : unreadable(why)
}

/** Why the line's fields, every required one there, aren't a record; or none, if they are. */
function problem(fields: Record<string, unknown>): string | undefined {
  const harness = fields['forecaster.harness.name']
  if (typeof harness !== 'string' || !isHarness(harness)) return 'its harness isn’t one agent setups name'
  const id = fields['forecaster.record.id']
  if (typeof id !== 'string' || !new RegExp(`^${harness}:[0-9a-f]{64}$`).test(id)) return `its id isn’t ${harness}: and a sha256`
  if (fields['forecaster.record.kind'] !== 'response' && fields['forecaster.record.kind'] !== 'run') return 'its kind isn’t response or run'
  if (!RECORDERS.includes(String(fields['forecaster.recorder']))) return 'its recorder isn’t one Forecaster has'
  if (!isInstant(fields.time) || !isInstant(fields['forecaster.recorded_at'])) return 'a time isn’t a UTC instant'
  for (const key of ['forecaster.harness.version', 'gen_ai.provider.name', 'gen_ai.response.model', 'gen_ai.conversation.id'] as const) {
    if (!isText(fields[key])) return `it has no ${key}`
  }
  const effort = fields['gen_ai.request.reasoning.level']
  if (effort !== null && (typeof effort !== 'string' || effortOf(harness, effort) === undefined)) return 'its effort isn’t one its harness has'
  const counts = KEYS.filter((key) => key.endsWith('_tokens') && key in fields)
  if (!counts.every((key) => isCount(fields[key]))) return 'a count isn’t a whole number of tokens, 0 or more'
  const count = (key: (typeof KEYS)[number]): number => (fields[key] as number | undefined) ?? 0
  if (count('gen_ai.usage.cache_read.input_tokens') + count('gen_ai.usage.cache_write.input_tokens') > count('gen_ai.usage.input_tokens')) {
    return 'its cache counts exceed its input'
  }
  if (count('gen_ai.usage.reasoning.output_tokens') > count('gen_ai.usage.output_tokens')) return 'its reasoning exceeds its output'
  if (count('forecaster.usage.cache_write_1h.input_tokens') > count('gen_ai.usage.cache_write.input_tokens'))
    return 'its 1-hour cache writes exceed its cache writes'
  const speed = fields['forecaster.speed']
  if (speed !== undefined && speed !== 'fast' && speed !== 'normal') return 'its speed isn’t fast or normal'
  const ticket = fields['forecaster.ticket']
  if (ticket !== undefined && !isUsageTicket(ticket)) return 'its ticket isn’t a GitHub issue or a Jira issue of its project'
  return undefined
}

/** Whether `value` names a ticket: a GitHub repo's issue by number, or a Jira site's issue by a key of its project. */
export function isUsageTicket(value: unknown): value is UsageTicket {
  if (!isObject(value)) return false
  const { tracker, site, project, ref } = value
  const keys = Object.keys(value).sort().join()
  if (tracker === 'github') {
    return (
      keys === 'project,ref,tracker' && typeof project === 'string' && /^[\w.-]+\/[\w.-]+$/.test(project) && typeof ref === 'string' && /^[1-9]\d*$/.test(ref)
    )
  }
  return (
    tracker === 'jira' &&
    keys === 'project,ref,site,tracker' &&
    typeof site === 'string' &&
    /^[A-Za-z0-9.-]+$/.test(site) &&
    typeof project === 'string' &&
    /^[A-Z][A-Z0-9_]+$/.test(project) &&
    typeof ref === 'string' &&
    new RegExp(`^${project}-[1-9]\\d*$`).test(ref)
  )
}

/** A ticket's keys in a fixed order: tracker, site, project, ref. */
export const orderedTicket = (ticket: UsageTicket): UsageTicket =>
  ticket.tracker === 'github'
    ? { tracker: ticket.tracker, project: ticket.project, ref: ticket.ref }
    : { tracker: ticket.tracker, site: ticket.site, project: ticket.project, ref: ticket.ref }

const unreadable = (reason: string): UsageRecordRead => ({ status: 'unreadable', reason })

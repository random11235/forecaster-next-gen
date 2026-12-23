import type { Effort, TokenKind, UsageComment, UsageCommentModel, UsageCommentV2, UsageTicket } from '../costStorage.js'
import { isCount, isInstant, isObject, isText, parsedJson } from './fields.js'
import { effortOf, HARNESSES, isHarness } from './harnesses.js'
import { isUsageTicket, orderedTicket } from './ledgerLine.js'

// The usage comment (spec #451; spec #489, "Run ids and reading records"): what a run, or one session's part on one
// ticket, leaves on its ticket, so measured usage can be read back from the tracker. Version 1 is the command-line
// recorder's, for a whole run; version 2 is exported from a ledger's usage records, under its own marker, so a copy of
// the app that reads only version 1 counts too little, never twice. Tokens only, never a cost: priced when read.

/** The line the command-line recorder's comments open with, which the tracker is searched for. */
export const USAGE_COMMENT_MARKER_V1 = 'Forecaster usage record v1'
/** The line comments exported from a ledger open with. */
export const USAGE_COMMENT_MARKER_V2 = 'Forecaster usage record v2'

/** A comment read, or built; or why it couldn't be, as a clause: `it has no run id`. */
export type UsageCommentRead = { ok: true; record: UsageComment } | { ok: false; reason: string }

export const KINDS: readonly TokenKind[] = ['input', 'output', 'cacheWrite', 'cacheRead']
const MARKERS = { 1: USAGE_COMMENT_MARKER_V1, 2: USAGE_COMMENT_MARKER_V2 } as const
/** A version 2 run id: the sha256 hex of a session id, a `/` and a uuid. */
export const V2_RUN_ID = /^[0-9a-f]{64}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/**
 * The comment: its version's marker line, then its fields in a fenced JSON block, in a fixed order, so the same
 * comment is always written byte for byte the same.
 */
export function writeUsageComment(comment: UsageComment): string {
  const models = sortedModels(comment.models).map(({ provider, id, tokens }) => ({
    provider,
    id,
    tokens: Object.fromEntries(KINDS.map((kind) => [kind, tokens[kind]])),
  }))
  const { version, runId, timestamp, harness, harnessVersion, effort } = comment
  const ticket = comment.version === 2 ? { ticket: orderedTicket(comment.ticket) } : {}
  const recorder = comment.version === 2 && comment.recorder !== undefined ? { recorder: comment.recorder } : {}
  const ordered = { version, runId, ...ticket, timestamp, harness, harnessVersion, effort, ...recorder, models }
  return `${MARKERS[version]}\n\n\`\`\`json\n${JSON.stringify(ordered, null, 2)}\n\`\`\`\n`
}

/**
 * The comment `text`, on the ticket the tracker shows at `url`: a marker as its first line, then one fenced JSON
 * block holding every field of its version and nothing else. A field missing, of the wrong kind or out of range makes
 * it unreadable, never defaulted; so does a version 2 comment naming a ticket other than the one it is on.
 */
export function readUsageComment(text: string, url: string): UsageCommentRead {
  const lines = text.replace(/\r\n/g, '\n').trim().split('\n')
  const marker = lines[0]?.trim()
  const version = marker === USAGE_COMMENT_MARKER_V1 ? 1 : marker === USAGE_COMMENT_MARKER_V2 ? 2 : undefined
  if (version === undefined) return refused(`it doesn't open with “${USAGE_COMMENT_MARKER_V1}” or “${USAGE_COMMENT_MARKER_V2}”`)
  // only blank lines between the marker and the block, and nothing after it; none opens it when nothing follows the marker
  const open = lines.findIndex((line, index) => index > 0 && line.trim() !== '')
  const close = lines.length - 1
  // both indexes are the lines' own once `open` is found and before `close`
  if (open < 0 || close <= open || !/^```json\s*$/.test(lines[open]!) || !/^```\s*$/.test(lines[close]!)) {
    return refused('it isn’t the marker line, then one fenced JSON block and nothing else')
  }
  const parsed = parsedJson(lines.slice(open + 1, close).join('\n'))
  if (!parsed) return refused('its JSON block isn’t JSON')
  const read = checked(parsed.json, version)
  if (read.ok && read.record.version === 2 && !isTicketAt(read.record.ticket, url)) return refused('it names another ticket than the one it is on')
  return read
}

const FIELDS = {
  1: ['version', 'runId', 'timestamp', 'harness', 'harnessVersion', 'effort', 'models'],
  2: ['version', 'runId', 'ticket', 'timestamp', 'harness', 'harnessVersion', 'effort', 'recorder', 'models'],
} as const

/** `fields` as a comment of the marker's `version`, if each is there, of its kind and in range, and there's nothing else; or the first that isn't. */
export function checked(fields: unknown, version: 1 | 2): UsageCommentRead {
  if (!isObject(fields)) return refused('its JSON isn’t an object')
  const extra = Object.keys(fields).find((key) => !(FIELDS[version] as readonly string[]).includes(key))
  if (extra !== undefined) return refused(`it has a field no comment of version ${version} has: ${extra}`)
  const { runId, ticket, timestamp, harness, harnessVersion, effort, recorder, models } = fields
  if (fields.version !== version) return refused(`its version isn’t ${version}, as its marker says`)
  if (!isText(runId)) return refused('it has no run id')
  if (version === 1 && runId.includes('/')) return refused('its run id has a /, which only an exported comment’s has')
  if (version === 2 && !V2_RUN_ID.test(runId)) return refused('its run id isn’t a sha256, a / and a uuid')
  if (version === 2 && !isUsageTicket(ticket)) return refused('it names no ticket')
  if (recorder !== undefined && recorder !== 'ci') return refused('its recorder isn’t ci, the one recorder a comment names')
  if (!isInstant(timestamp)) return refused('its timestamp isn’t a UTC instant, such as 2026-12-06T09:00:00Z')
  if (typeof harness !== 'string' || !isHarness(harness)) return refused(`its harness isn’t one of ${Object.keys(HARNESSES).join(', ')}`)
  if (!isText(harnessVersion)) return refused('it has no harness version')
  const level: Effort | null | undefined = version === 2 && effort === null ? null : typeof effort === 'string' ? effortOf(harness, effort) : undefined
  if (level === undefined) return refused(`its effort isn’t one of ${HARNESSES[harness].name}’s: ${HARNESSES[harness].efforts.join(', ')}`)
  if (!Array.isArray(models) || models.length === 0) return refused('it has no models')
  const read: UsageCommentModel[] = []
  for (const model of models) {
    const one = modelOf(model)
    if (typeof one === 'string') return refused(one)
    if (read.some(({ provider, id }) => provider === one.provider && id === one.id)) return refused(`it has ${one.provider}/${one.id} twice`)
    read.push(one)
  }
  const common = { runId, timestamp, harness, harnessVersion, models: sortedModels(read) }
  // only version 2's effort may be null, as `level` was read above
  if (version === 1) return { ok: true, record: { version, ...common, effort: level as Effort } }
  // the ticket was checked above
  const stamp = recorder === 'ci' ? { recorder: 'ci' as const } : {}
  return { ok: true, record: { version, ...common, ticket: orderedTicket(ticket as UsageTicket), effort: level, ...stamp } satisfies UsageCommentV2 }
}

/** `model` as a comment's model, or why it isn't one. */
function modelOf(model: unknown): UsageCommentModel | string {
  if (!isObject(model) || Object.keys(model).some((key) => !['provider', 'id', 'tokens'].includes(key))) return 'a model isn’t a provider, id and tokens'
  const { provider, id, tokens } = model
  if (!isText(provider) || !isText(id)) return 'a model has no provider or id'
  if (!isObject(tokens) || Object.keys(tokens).length !== KINDS.length) return `${provider}/${id}’s tokens aren’t its ${KINDS.join(', ')}`
  const counted: Partial<Record<TokenKind, number>> = {}
  for (const kind of KINDS) {
    const count = tokens[kind]
    if (!isCount(count)) return `${provider}/${id}’s ${kind} isn’t a whole number of tokens, 0 or more`
    counted[kind] = count
  }
  // each kind was checked above, so every one is there
  return { provider, id, tokens: counted as Record<TokenKind, number> }
}

/** Whether `ticket` is the one the tracker shows at `url`: a GitHub repo's issue, or a Jira site's. */
export function isTicketAt(ticket: UsageTicket, url: string): boolean {
  const at = URL.parse(url)
  if (!at) return false
  const path = at.pathname.replace(/\/+$/, '').split('/').slice(1)
  if (ticket.tracker === 'github') {
    const [owner, repo, issues, number] = path
    return path.length === 4 && `${owner}/${repo}`.toLowerCase() === ticket.project.toLowerCase() && issues === 'issues' && number === ticket.ref
  }
  return at.host.toLowerCase() === ticket.site.toLowerCase() && path.length === 2 && path[0] === 'browse' && path[1] === ticket.ref
}

export const refused = (why: string): UsageCommentRead => ({ ok: false, reason: why })

/** Models in a fixed order, by provider, then id, whatever order they came in. */
export function sortedModels<T extends { provider: string; id: string }>(models: readonly T[]): T[] {
  const key = ({ provider, id }: T): string => `${provider}\u0000${id}`
  return [...models].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0))
}

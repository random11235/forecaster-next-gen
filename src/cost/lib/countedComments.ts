import type { StoredAgentSetup, StoredRecordedTicket, UsageComment } from '../costStorage.js'
import { sha256Hex } from './sha256.js'
import { KINDS } from './typed.js'

// Usage comments read once, before they are matched to agent setups (spec #489, "Run ids and reading records"): a
// comment `S` (the command-line recorder's, version 1) is left out wherever a version 2 comment whose run id starts
// with `S`'s hash was read, on whatever ticket; then a run id counts once, on the leaf where a leaf and a parent of it
// both carry it, else on the newest finished; then each ticket's comments name one setup, or mixed setups, or none.

/** A ticket's comments as read, with the ticket it is a leaf of, or a parent's leaves, where the read gives them. */
type Read = Pick<StoredRecordedTicket, 'id' | 'finishedAt' | 'records' | 'leaves'> & { parentId?: string | undefined }

/** Whether ticket `a` finished after `b`, a parent not finished never having. */
const newer = (a: Read, b: Read): boolean => (a.finishedAt ?? '') > (b.finishedAt ?? '')

/**
 * `tickets`, each holding only the comments that count on it: a comment `S` left out beside a version 2 comment of
 * `S`'s session, on any ticket; a run id kept on one ticket, a leaf over its parents, else the newest finished, and
 * once on it. Counting what it gives again changes nothing.
 */
export function countedOnce<T extends Read>(tickets: readonly T[]): T[] {
  const sessions = new Set(tickets.flatMap(({ records }) => records.flatMap(({ version, runId }) => (version === 2 ? [runId.split('/')[0]] : []))))
  const left = (comment: UsageComment) => comment.version === 1 && sessions.has(sha256Hex(comment.runId))
  const byId = new Map(tickets.map((ticket) => [ticket.id, ticket]))
  // whether `ancestor` is a parent of `leaf`, or a parent's parent: among its leaves, or the chain followed through the
  // tickets read
  const isAncestor = (ancestor: Read, leaf: Read): boolean => {
    if (ancestor.leaves?.some(({ id }) => id === leaf.id)) return true
    const seen = new Set<string>()
    for (let parent = leaf.parentId; parent !== undefined && !seen.has(parent); parent = byId.get(parent)?.parentId) {
      if (parent === ancestor.id) return true
      seen.add(parent)
    }
    return false
  }
  const holder = new Map<string, T>()
  for (const ticket of tickets) {
    for (const comment of ticket.records) {
      if (left(comment)) continue
      const kept = holder.get(comment.runId)
      if (!kept || isAncestor(kept, ticket) || (!isAncestor(ticket, kept) && newer(ticket, kept))) holder.set(comment.runId, ticket)
    }
  }
  return tickets.map((ticket) => {
    // each run id once on the ticket holding it: the first of its comments there
    const records = ticket.records.filter(
      (comment) => holder.get(comment.runId) === ticket && ticket.records.find(({ runId }) => runId === comment.runId) === comment,
    )
    return { ...ticket, records }
  })
}

/** The model a run used most tokens of, which it is counted under: a run of Opus with a little Haiku is Opus's. */
export function mainModel({ models }: UsageComment): UsageComment['models'][number] {
  const used = ({ tokens }: UsageComment['models'][number]) => KINDS.reduce((sum, kind) => sum + tokens[kind], 0)
  // a record holds at least one model, as usageRecord.ts reads it
  return models.reduce((most, model) => (used(model) > used(most) ? model : most))
}

/** The setup a ticket's comments were worked with: its harness, its comments' main model and effort, the version aside. */
export type TicketSetup = Pick<StoredAgentSetup, 'harness' | 'model' | 'effort'>

/** Whether two setups are the same: harness, model and effort, the harness version aside. */
export const sameSetup = (a: TicketSetup, b: TicketSetup): boolean =>
  a.harness === b.harness && a.effort === b.effort && a.model.provider === b.model.provider && a.model.id === b.model.id

/**
 * The one setup a ticket's comments name: `mixed` where they span more than one harness, main model or effort, a
 * comment naming no effort judged by its harness and model alone; `none` where none names an effort, or it has none.
 */
export function ticketSetup(records: readonly UsageComment[]): TicketSetup | 'mixed' | 'none' {
  const models = new Set(records.map((record) => JSON.stringify([record.harness, mainModel(record).provider, mainModel(record).id])))
  const efforts = new Set(records.flatMap(({ effort }) => (effort === null ? [] : [effort])))
  if (models.size > 1 || efforts.size > 1) return 'mixed'
  const [first] = records
  const [effort] = efforts
  if (!first || effort === undefined) return 'none'
  const { provider, id } = mainModel(first)
  return { harness: first.harness, model: { provider, id }, effort }
}

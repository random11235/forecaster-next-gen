import type { TokenKind } from '../../forecast/costingPort.js'
import type { StoredRecordedTicket, UsageComment } from '../costStorage.js'
import { byKind } from './typed.js'

// Shared usage (ADR 0012; spec #489, ticket #600): a parent's usage comments, counted once with its leaves'
// (countedComments.ts), spread evenly over its finished leaves, whether or not a leaf has comments of its own, each
// leaf taking a share of each comment as one of its own; a parent with no finished leaf keeps them unspread, for spent
// so far to split evenly over all its leaves.

/** A finished leaf's comments: its own, counted once, and its shares of its parents'. */
export interface LeafComments {
  id: string
  finishedAt: string
  records: UsageComment[]
}

/** A parent's records, with no finished leaf to spread them over: how many, their tokens summed, and every leaf of it, by id. */
export interface Unspread {
  runs: number
  tokens: Record<TokenKind, number>
  leaves: string[]
}

/** `comment`'s share among `of` leaves: each model's tokens of each kind ÷ `of`, kept as fractions, the rest as it is. */
const share = (comment: UsageComment, of: number): UsageComment => ({
  ...comment,
  models: comment.models.map((model) => ({ ...model, tokens: byKind((kind) => model.tokens[kind] / of) })),
})

/**
 * The finished leaves among `counted` (tickets counted once), each with its shares of its parents' records, a finished
 * leaf with none of its own included where a parent has records; and the parents with no finished leaf, unspread. A
 * parent's records count on no ticket of their own.
 */
export function spread(counted: readonly StoredRecordedTicket[]): { leaves: LeafComments[]; unspread: Unspread[] } {
  const leaves = new Map<string, LeafComments>()
  for (const { id, finishedAt, records, leaves: beneath } of counted) {
    if (!beneath && finishedAt !== undefined) leaves.set(id, { id, finishedAt, records: [...records] })
  }
  const unspread: Unspread[] = []
  for (const { records, leaves: beneath } of counted) {
    if (!beneath || records.length === 0) continue
    const finished = beneath.flatMap(({ id, finishedAt }) => (finishedAt === undefined ? [] : [{ id, finishedAt }]))
    if (finished.length === 0) {
      unspread.push({ runs: records.length, tokens: summed(records), leaves: beneath.map(({ id }) => id) })
      continue
    }
    for (const { id, finishedAt } of finished) {
      const leaf = leaves.get(id) ?? { id, finishedAt, records: [] }
      leaf.records.push(...records.map((record) => share(record, finished.length)))
      leaves.set(id, leaf)
    }
  }
  return { leaves: [...leaves.values()], unspread }
}

/** Comments' tokens of each kind, every model in each summed. */
export const summed = (comments: readonly UsageComment[]): Record<TokenKind, number> =>
  byKind((kind) => comments.reduce((sum, { models }) => sum + models.reduce((each, { tokens }) => each + tokens[kind], 0), 0))

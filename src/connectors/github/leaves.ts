import type { FailedCall, MarkedLeaf } from '../connector.js'
import { epicQuery, everyIssue, numberOf, SUB_ISSUE_LEVELS, type SearchPage } from './issueSearch.js'

// The leaves beneath GitHub's parents (ADR 0012; #600), which the read of marked comments and the read by ref both give
// a parent, so its usage spreads the same whichever read it.

/** How many parents one search for sub-issues names, OR'd, so each query stays well within search's limits on its length. */
const PARENTS_PER_SEARCH = 5

type Leaves = { ok: true; leaves: Map<number, MarkedLeaf[]>; incomplete: boolean } | FailedCall

/**
 * The leaves beneath each of `parents`, through any sub-parents: each level's sub-issues found a few parents to a
 * search, its leaves (`no:sub-issue`) and its sub-parents (`has:sub-issue`) apart, at most `SUB_ISSUE_LEVELS` levels.
 */
export async function githubLeaves(repo: string, search: SearchPage, parents: number[]): Promise<Leaves> {
  /** Each parent's own leaves, and its sub-parents, by its number. */
  const ownLeaves = new Map<number, MarkedLeaf[]>()
  const subParents = new Map<number, number[]>()
  const walked = new Set(parents)
  let incomplete = false
  let level = parents
  for (let depth = 0; depth < SUB_ISSUE_LEVELS && level.length > 0; depth++) {
    const next: number[] = []
    for (let at = 0; at < level.length; at += PARENTS_PER_SEARCH) {
      const named = level.slice(at, at + PARENTS_PER_SEARCH).map((parent) => epicQuery(repo, parent))
      for (const kind of ['no:sub-issue', 'has:sub-issue']) {
        const found = await everyIssue(search, `repo:${repo} is:issue ${kind} (${named.join(' OR ')})`)
        if (!found.ok) return found
        incomplete ||= found.incomplete
        for (const issue of found.issues) {
          if (!issue.parent_issue_url) continue
          const parent = numberOf(issue.parent_issue_url)
          if (kind === 'no:sub-issue') {
            const leaf = { id: issue.node_id, ...(issue.state === 'closed' && issue.closed_at && { finishedAt: issue.closed_at }) }
            ownLeaves.set(parent, [...(ownLeaves.get(parent) ?? []), leaf])
            continue
          }
          subParents.set(parent, [...(subParents.get(parent) ?? []), issue.number])
          if (!walked.has(issue.number)) next.push(issue.number)
          walked.add(issue.number)
        }
      }
    }
    level = next
  }
  // GitHub's sub-issues nest as a tree, so no parent is beneath itself
  const beneath = (parent: number): MarkedLeaf[] => [...(ownLeaves.get(parent) ?? []), ...(subParents.get(parent) ?? []).flatMap(beneath)]
  return { ok: true, leaves: new Map(parents.map((parent) => [parent, beneath(parent)])), incomplete }
}

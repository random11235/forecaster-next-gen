// A PR's reviews, for an agent's prompt (#478): the summary a reviewer writes when submitting a review, often where the
// main point is, which the PR's comments on lines of its diff don't hold. A question asked on a PR gets them
// (factory/factoryQuestion.ts), and the revise path's <review> block is to (docs/agents/factory-revise.md).
//
// It imports no package, only the trust module, which imports none, as a question's prompt must
// (factory/test/factoryAsked.test.ts).

import { byFactory, isTrusted, type Authored } from './factoryTrust.ts'

/**
 * A review of a PR, as GitHub's REST API lists them (`gh api repos/<o>/<r>/pulls/<n>/reviews`): `body` is its summary,
 * empty for the review GitHub makes around a line comment left on its own, and `state` is APPROVED, CHANGES_REQUESTED,
 * COMMENTED or DISMISSED.
 */
export type Review = Authored & { state: string; html_url: string; submitted_at?: string }

/**
 * The PR's reviews' summaries for a prompt, oldest first, each a section headed by its author and its state: only the
 * owner's and collaborators', as with comments (ADR 0005), none carrying the factory's `mark`, and none that says
 * nothing.
 */
export const reviewSummaries = (reviews: readonly Review[], mark: string): string[] =>
  reviews
    .filter(({ body }) => (body ?? '').trim() !== '')
    .filter(({ user, author_association, body }) => user.type === 'User' && isTrusted(author_association) && !byFactory(body, mark))
    .toSorted((a, b) => (a.submitted_at ?? '').localeCompare(b.submitted_at ?? ''))
    .map(({ user, state, body }) => `\n## Review by @${user.login} (${state})\n\n${body ?? ''}`)

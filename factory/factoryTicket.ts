// What the factory (.github/workflows/factory.yml) says about a ticket: the prompt it gives its agent, `/implement <n>`,
// then the factory's rules for an unattended run, then the ticket's text, which a workflow step fetched, so the agent
// needs no GitHub token. The rules are the factory's contract with its agent, so `/implement` stays upstream's copy:
// they name no file or rule of the repo's, only the check command, and send the agent to the repo's own rules through
// `AGENTS.md`. The repo is public, so anyone can comment on a ticket: only the text the owner and collaborators wrote
// reaches the prompt, and not the factory's own comments, save triage's brief (factory/factoryTrust.ts). A spec's ticket
// gets the spec too, with its decision log (factory/factoryDecisionLog.ts), but none of the spec's other comments.

import type { FactoryConfig } from './factoryConfig.ts'
import { decisionLogBlock } from './factoryDecisionLog.ts'
import { fitted } from './factoryShell.ts'
import { byFactory, decisionLog, isTrusted, triageBrief, type Authored } from './factoryTrust.ts'

export type { Authored }

/** A ticket as GitHub's REST API gives it (`gh api repos/<o>/<r>/issues/<n>`), the fields the prompt reads. */
export type Ticket = Authored & { number: number; title: string }

/** The spec a ticket is part of, and the spec's comments, which hold its decision log, as GitHub's REST API gives them. */
export type Spec = { issue: Ticket; comments: readonly Authored[] }

/** An issue's title and body, if the owner or a collaborator opened it, or a line saying they're left out. */
export const titleAndBody = (issue: Ticket, kind: 'ticket' | 'spec'): string[] =>
  isTrusted(issue.author_association)
    ? [`# ${issue.title}`, '', issue.body ?? '']
    : [`(The ${kind}'s own title and body are left out: @${issue.user.login}, who opened it, isn't the owner or a collaborator.)`]

/**
 * The factory's rules for an unattended run, in place of what `/implement` says about fetching the ticket and asking,
 * with `check` the command the factory runs on the agent's commits.
 */
const factoryRules = (check: string): string[] => [
  '<factory-rules>',
  'The factory is running you, and nobody is there to answer. These rules take the place of what `/implement` says about fetching the ticket and asking.',
  '',
  '- Build from the `<ticket>` block below, and make no call to GitHub at all, read or write: no `gh`, no labels or comments, no issues or PRs, no push. You hold no GitHub token: the factory does those itself.',
  "- A `<spec>` block after the ticket holds the spec it is part of, for context: build only the ticket. Your commits are merged into the spec's branch, where earlier tickets' code already is.",
  '- Where you would ask, choose the reading of the ticket that changes least, and say so in your commit message.',
  '- Give `code-review` the `<ticket>` block as the ticket to review against.',
  `- The factory runs \`${check}\` on your commits and opens no PR if it fails, so whatever that check requires must be in them. The repo's rules, which you reach through \`AGENTS.md\`, say what it requires.`,
  "- Commit everything you change: the factory doesn't open a PR from a tree left dirty.",
  `- The check reads files as committed, not as on disk, so a run before a commit misses that commit's changes. Once more, after your last commit, run \`${check}\`; if it fails, fix it in a new commit and run it again.`,
  "- End your reply with the PR's body, written with the `pr` skill, in a `<pr-body>` block. The factory opens the PR with it and adds the line closing the ticket itself.",
  '</factory-rules>',
]

/** The config's values a ticket's prompt reads: the check command its rules name, and the marks it sorts comments by. */
export type TicketConfig = Pick<FactoryConfig, 'checkCommand' | 'mark' | 'briefMark'>

/**
 * `/implement <n>`, then the factory's rules, then the ticket's text in a `<ticket>` block: its title and body, if the owner or a collaborator
 * opened it, triage's brief, whoever opened it, and the owner's and collaborators' comments, leaving out the factory's.
 * A spec's ticket is followed by the spec's title and body, on the same terms, and its decision log, oldest first, in a
 * `<spec>` block. Too long for a command line, it leaves out the log's oldest entries, saying how many.
 */
export function ticketPrompt(ticket: Ticket, comments: readonly Authored[], config: TicketConfig, spec?: Spec): string {
  const trustedComments = comments
    .filter((each) => isTrusted(each.author_association) && !byFactory(each.body, config.mark))
    .map(({ user, body }) => `\n## Comment by @${user.login}\n\n${body ?? ''}`)
  const brief = triageBrief(comments, config.briefMark)
  const briefSection = brief === undefined ? [] : ['', "## Triage's brief", '', brief]
  const log = spec ? decisionLog(spec.comments) : []
  const specBlock = (dropped: number) =>
    spec ? ['', `<spec number="${spec.issue.number}">`, ...titleAndBody(spec.issue, 'spec'), ...decisionLogBlock(log, dropped), '</spec>'] : []
  const prompt = (dropped: number) =>
    [
      `/implement ${ticket.number}`,
      '',
      ...factoryRules(config.checkCommand),
      '',
      `<ticket number="${ticket.number}">`,
      ...titleAndBody(ticket, 'ticket'),
      ...briefSection,
      ...trustedComments,
      '</ticket>',
      ...specBlock(dropped),
    ].join('\n')
  return fitted(prompt, log.length)
}

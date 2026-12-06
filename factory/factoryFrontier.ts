// What the factory (.github/workflows/factory.yml) does next on the issue its gate admitted (#337, #408): build a ticket
// outside any spec on agent/<n>-<run id>; on a spec, build its next ticket on spec/<n>, open the spec's PR to main once
// every ticket is in, or stop, saying why. It decides every output the gate gives the jobs after it, so the workflow
// only routes on them. A workflow step fetches a spec's sub-issues with `gh api graphql` and factory/factoryNext.ts
// hands them over.
//
// The tickets it can build now are the spec's sub-issues, in their order, that are neither done, nor parked, nor for a
// human, nor blocked; the first of them is the one built. A run builds one ticket: the rest are listed for a later
// fan-out over the frontier to route on. A ticket is done once closed, or once it merged into spec/<n>, which leaves it
// open (it closes with the spec's PR): that is the factory's comment `merged into spec/<n>`, which opens with its mark
// and is by the factory's github-actions bot, or by the owner or a collaborator by hand (factory/factoryTrust.ts). A
// blocker counts while it is open and not merged into spec/<n>, as the ticket built on it then has its code. A parked
// ticket waits for the owner, who takes the label off. A `ready-for-human` ticket waits for a person to build it locally
// and comment it merged by hand.
//
// After a ticket merges, the factory starts its own next run on the spec (#338), one hop further along the chain; the
// run its label started is hop 0. Each hop builds one ticket, so a chain needs at most one hop per sub-issue: at the
// spec's number of sub-issues it stops rather than build, so a bug that keeps picking the same ticket can't rebuild it
// past that (R5 in docs/research/sandcastle-factory.md). Labelling the spec again starts a new chain at hop 0.

import type { FactoryConfig } from './factoryConfig.ts'
import { factoryWords, isActionsBot, isTrusted, type Association, type Author } from './factoryTrust.ts'

type State = 'OPEN' | 'CLOSED'

/** One of a spec's sub-issues, as GitHub's GraphQL API gives it. */
export type SubIssue = {
  number: number
  state: State
  labels: { nodes: readonly { name: string }[] }
  blockedBy: { nodes: readonly { number: number; state: State }[] }
  comments: { nodes: readonly { body: string; authorAssociation: Association; author: Author | null }[] }
}

export type Next = { action: 'build'; tickets: [number, ...number[]] } | { action: 'open-pr' } | { action: 'stop'; why: string }

type Comment = SubIssue['comments']['nodes'][number]

/** What `gh api graphql` gave for the spec's sub-issues: the data, or GitHub's errors. */
export type SubIssuesResponse = {
  data?: { repository?: { issue?: { subIssues?: { nodes?: SubIssue[] } | null } | null } | null } | null
  errors?: readonly { message: string }[]
}

/** The spec's sub-issues, in order, from GitHub's response, or a throw saying why there are none. */
export function subIssuesOf(response: SubIssuesResponse): SubIssue[] {
  if (response.errors?.length) {
    throw new Error(`GitHub refused the query for the spec's sub-issues: ${response.errors.map(({ message }) => message).join('; ')}`)
  }
  const nodes = response.data?.repository?.issue?.subIssues?.nodes
  if (!nodes) throw new Error("GitHub's response holds no sub-issues for the spec")
  return nodes
}

/** The factory's comment, after its mark, saying the ticket merged into the spec's branch: the factory's, or by hand. */
const mergedInto =
  (spec: number, mark: string) =>
  ({ body, authorAssociation, author }: Comment): boolean =>
    (isActionsBot(author) || isTrusted(authorAssociation)) && new RegExp(`^merged into spec/${spec}\\b`, 'i').test(factoryWords(body, mark) ?? '')

const labelled =
  (label: string) =>
  ({ labels }: SubIssue): boolean =>
    labels.nodes.some(({ name }) => name === label)
const forAHuman = labelled('ready-for-human')

const list = (numbers: readonly number[]): string => numbers.map((number) => `#${number}`).join(', ')

/** The config's values the frontier reads: the factory's mark, the parked label, and the trigger label it names. */
export type FrontierConfig = Pick<FactoryConfig, 'mark' | 'parkedLabel' | 'triggerLabel'>

/** The spec's next step, given its number, its sub-issues in order, how many runs chained before this one, and the config. */
export function nextStep(spec: number, subIssues: readonly SubIssue[], hop: number, config: FrontierConfig): Next {
  if (subIssues.length === 0) return { action: 'stop', why: 'the spec has no tickets (sub-issues)' }
  const parked = labelled(config.parkedLabel)
  const isDone = (ticket: SubIssue): boolean => ticket.state === 'CLOSED' || ticket.comments.nodes.some(mergedInto(spec, config.mark))
  const done = new Set(subIssues.filter(isDone).map(({ number }) => number))
  const left = subIssues.filter(({ number }) => !done.has(number))
  if (left.length === 0) return { action: 'open-pr' }
  const blockers = ({ blockedBy }: SubIssue): number[] =>
    blockedBy.nodes.filter(({ number, state }) => state === 'OPEN' && !done.has(number)).map(({ number }) => number)
  const [first, ...rest] = left.filter((each) => !parked(each) && !forAHuman(each) && blockers(each).length === 0).map(({ number }) => number)
  const cap = subIssues.length
  if (first !== undefined && hop >= cap) {
    const why = `its runs have chained ${cap} times, once for each of its ${cap} tickets: label the spec ${config.triggerLabel} to build on`
    return { action: 'stop', why }
  }
  if (first !== undefined) return { action: 'build', tickets: [first, ...rest] }
  const why = left.map((each) =>
    parked(each)
      ? `#${each.number} is parked`
      : forAHuman(each)
        ? `#${each.number} is for a human to build`
        : `#${each.number} is blocked by ${list(blockers(each))}`,
  )
  return { action: 'stop', why: `no ticket can be built: ${why.join('; ')}` }
}

/** What the gate admitted: a ticket outside any spec, built on a branch named for the run, or a spec and its next step. */
export type GateChoice = { kind: 'ticket'; ticket: number; runId: string } | { kind: 'spec'; spec: number; next: Next }

/**
 * The gate's step outputs, one `name=value` line each: `go`, `ticket`, `branch`, `spec` (a spec's only) and `tickets`,
 * a JSON list of every ticket it could build now, the first being `ticket`, for a build; `propose` for a spec whose
 * tickets are all in; `say` for one that stops, on one line, so a line break in it sets no other output.
 */
export function gateOutputs(pick: GateChoice): string {
  const build = (ticket: number, branch: string, spec: number | null, tickets: readonly number[]): string =>
    [`go=true`, `ticket=${ticket}`, `branch=${branch}`, ...(spec === null ? [] : [`spec=${spec}`]), `tickets=${JSON.stringify(tickets)}`]
      .map((line) => `${line}\n`)
      .join('')
  if (pick.kind === 'ticket') return build(pick.ticket, `agent/${pick.ticket}-${pick.runId}`, null, [pick.ticket])
  const { spec, next } = pick
  if (next.action === 'build') return build(next.tickets[0], `spec/${spec}`, spec, next.tickets)
  if (next.action === 'open-pr') return 'propose=true\n'
  return `say=${next.why.replace(/[\r\n]+/g, ' ')}\n`
}

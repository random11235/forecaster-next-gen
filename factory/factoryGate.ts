// What .github/workflows/factory.yml's gate makes of the issue a run names, once whoever started it is known to have
// write access: build it as a spec (whose next ticket factory/factoryFrontier.ts picks) or as a ticket outside any
// spec, skip it with a log line, or refuse it with a comment saying why. factory/factoryAdmit.ts hands it what
// `gh api graphql` gave for the issue and `gh pr list` for the repo's open PRs.
//
// A run starts on the trigger label, or on a workflow_dispatch naming the issue (#364): triage's, as a label added with
// GITHUB_TOKEN starts no workflow but a dispatch does, or a spec's next run, which `publish` chains (#338). Either is
// checked as a label is: a closed issue and a ticket with an open PR are skipped, and a spec's ticket, labelled on its
// own, is refused, with a comment pointing at its spec, as a log line told nobody (#489's tickets were labelled so).
// A dispatch builds only an issue that carries the trigger label, and is refused, with a comment, one that doesn't. A
// chained run, one hop or more along, is the exception: `tell` takes the label off a spec as its chain starts, so a
// chained run needs none, and builds only a spec.
//
// An issue the app's Feedback form opened carries the feedback label, and is refused, with a comment, until triage's
// brief is on it: a customer's report reaches a build only once triage has checked it, and sent on to a human one too
// big for a ticket. Triage's own dispatch comes after its brief, so it builds. Taking the feedback label off builds it
// as it stands.
//
// A ticket outside any spec the factory couldn't publish is refused here, with a comment, before an agent spends a run
// on it (#668): `publish` pushes no change under .github/, as a workflow it changed would run with the repo's secrets.
// One whose body, or whose newest brief from triage, names a path under .github/ is taken to change it: triage sends
// such a ticket to a human, but a label added by hand skips triage. So is one whose last park was for commits that
// change .github/, as a rebuild would end the same way (#478 was built and parked three times). Only the last park
// counts, so a ticket parked since for another reason is built again. A spec is never refused so: the frontier picks
// its tickets, and leaves a parked one out.

import type { FactoryConfig } from './factoryConfig.ts'
import { type Author, factoryWords, isActionsBot } from './factoryTrust.ts'

/** The issue a run names, as GitHub's GraphQL API gives it. */
export type GateIssue = {
  number: number
  title: string
  /** What the issue says, which may name the files it changes. */
  body: string
  state: 'OPEN' | 'CLOSED'
  parent: { number: number } | null
  subIssuesSummary: { total: number }
  labels: { nodes: readonly { name: string }[] }
  /** `includeClosedPrs: false` leaves closed PRs out but keeps merged ones, so each says its state. */
  closedByPullRequestsReferences: { nodes: readonly { number: number; state: 'OPEN' | 'CLOSED' | 'MERGED' }[] }
  /** Its newest comments, oldest first, where triage's brief and the factory's park comments are. */
  comments: { nodes: readonly { body: string; author: Author | null }[] }
}

/** What `gh api graphql` gave for the issue: the data, or GitHub's errors. */
export type IssueResponse = {
  data?: { repository?: { issue?: GateIssue | null } | null } | null
  errors?: readonly { message: string }[]
}

/** One of the repo's open PRs, as `gh pr list --json number,headRefName` gives it. */
export type OpenPull = { number: number; headRefName: string }

export type Trigger = { event: 'labeled' } | { event: 'workflow_dispatch'; hop: number }

/** A ticket carries its title, which its PR takes: a dispatch's event holds no issue to read it from. */
export type Admission = { kind: 'spec' } | { kind: 'ticket'; title: string } | { kind: 'skip'; notice: string } | { kind: 'refuse'; say: string }

/** The open PRs for the issue: those that would close it, and the factory's from its branch, `agent/<n>-<run id>`. */
const openPullsFor = (each: GateIssue, pulls: readonly OpenPull[]): number[] => {
  const built = pulls.filter(({ headRefName }) => headRefName.startsWith(`agent/${each.number}-`)).map(({ number }) => number)
  const linked = each.closedByPullRequestsReferences.nodes.filter(({ state }) => state === 'OPEN').map(({ number }) => number)
  return [...new Set([...linked, ...built])].sort((a, b) => a - b)
}

/** Whether triage's brief is on the issue: a comment opening with the brief mark that github-actions wrote. */
const briefed = (each: GateIssue, briefMark: string): boolean =>
  each.comments.nodes.some(({ body, author }) => isActionsBot(author) && body.trimStart().startsWith(briefMark))

/** The path under .github/ the text names first, if any: `.github/` alone names none. A sentence's full stop isn't part of it. */
const githubPath = (text: string): string | undefined => /\.github\/[\w-][\w./-]*/.exec(text)?.[0].replace(/\.+$/, '')

/** Where the ticket's text names a path under .github/: its body, or else the newest brief triage wrote for it. */
const namedGithubPath = (each: GateIssue, briefMark: string): { where: string; path: string } | undefined => {
  const inBody = githubPath(each.body)
  if (inBody) return { where: 'body', path: inBody }
  const brief = each.comments.nodes.filter(({ body, author }) => isActionsBot(author) && body.trimStart().startsWith(briefMark)).at(-1)
  const inBrief = brief && githubPath(brief.body)
  return inBrief ? { where: 'brief from triage', path: inBrief } : undefined
}

/**
 * How factory.yml's park job opens its comment, after the factory's mark, and the reason it gives for commits that
 * change .github/: factory/test/factoryGate.test.ts fails if the workflow words either differently.
 */
const PARKED = 'The factory parked this ticket: '
const REFUSED_PUSH = "the agent's commits change files under .github/, which the factory doesn't push"

/** Whether the ticket's last park, a comment of the factory's that github-actions wrote, was for commits that change .github/. */
const lastParkedForGithub = (each: GateIssue, mark: string): boolean => {
  const parks = each.comments.nodes.flatMap(({ body, author }) => {
    const words = isActionsBot(author) ? factoryWords(body, mark) : undefined
    return words?.startsWith(PARKED) ? [words.slice(PARKED.length)] : []
  })
  return parks.at(-1)?.startsWith(REFUSED_PUSH) ?? false
}

type GateConfig = Pick<FactoryConfig, 'triggerLabel' | 'triageLabel' | 'feedbackLabel' | 'mark' | 'briefMark'>

/** What the gate makes of the issue a run names: build it as a spec or a ticket, skip it, or refuse it, saying why. */
export function admit(response: IssueResponse, pulls: readonly OpenPull[], trigger: Trigger, config: GateConfig): Admission {
  if (response.errors?.length) {
    throw new Error(`GitHub refused the query for the issue: ${response.errors.map(({ message }) => message).join('; ')}`)
  }
  const each = response.data?.repository?.issue
  if (!each) throw new Error("GitHub's response holds no issue")
  const n = `#${each.number}`
  const label = config.triggerLabel
  if (each.state !== 'OPEN') return { kind: 'skip', notice: `${n} is closed: nothing to build.` }
  if (each.parent) {
    const spec = `#${each.parent.number}`
    return {
      kind: 'refuse',
      say: `${n} is a ticket of the spec ${spec}, which the factory builds in order: label the spec, ${spec}, ${label} to build its next ticket`,
    }
  }
  const isSpec = each.subIssuesSummary.total > 0
  const chained = trigger.event === 'workflow_dispatch' && trigger.hop > 0
  if (chained && !isSpec) {
    return { kind: 'skip', notice: `${n} isn't a spec: a chained run, one hop or more along, only builds a spec's next ticket.` }
  }
  const open = isSpec ? [] : openPullsFor(each, pulls)
  if (open.length > 0) {
    return { kind: 'skip', notice: `${n} already has an open PR (${open.map((pr) => `#${pr}`).join(' ')}): the factory doesn't open a second.` }
  }
  if (trigger.event === 'workflow_dispatch' && !chained && !each.labels.nodes.some(({ name }) => name === label)) {
    return { kind: 'refuse', say: `a dispatch builds only an issue labelled ${label}, and ${n} isn't: label it ${label} to build it` }
  }
  const feedback = config.feedbackLabel
  if (!isSpec && each.labels.nodes.some(({ name }) => name === feedback) && !briefed(each, config.briefMark)) {
    return {
      kind: 'refuse',
      say: `${n} is Feedback that triage hasn't briefed: label it ${config.triageLabel} to triage it, or take ${feedback} off and label it ${label} to build it as it stands`,
    }
  }
  if (isSpec) return { kind: 'spec' }
  const named = namedGithubPath(each, config.briefMark)
  if (named) {
    return {
      kind: 'refuse',
      say: `${n}'s ${named.where} names ${named.path}, and the factory doesn't push a change under .github/: build it locally. If it changes no file there, reword its ${named.where} and label it ${label} again`,
    }
  }
  if (lastParkedForGithub(each, config.mark)) {
    return {
      kind: 'refuse',
      say: `${n} was last parked because its commits change files under .github/, which the factory doesn't push, and a rebuild would be refused the same way: build it locally`,
    }
  }
  return { kind: 'ticket', title: each.title }
}

/**
 * The admission as the gate's step outputs: `kind` to build, and a ticket's `title`; `say` for `tell`'s comment; and
 * nothing to skip. A title's line breaks become spaces, so an issue's author can't set another output.
 */
export function admissionOutputs(admission: Admission): string {
  if (admission.kind === 'skip') return ''
  if (admission.kind === 'refuse') return `say=${admission.say}\n`
  return admission.kind === 'ticket' ? `kind=ticket\ntitle=${admission.title.replace(/[\r\n]+/g, ' ')}\n` : 'kind=spec\n'
}

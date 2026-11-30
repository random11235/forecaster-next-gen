// What .github/workflows/factory.yml's gate makes of the issue a run names, once whoever started it is known to have
// write access: build it as a spec (whose next ticket factory/factoryFrontier.ts picks) or as a ticket outside any
// spec, skip it with a log line, or refuse it with a comment saying why. factory/factoryAdmit.ts hands it what
// `gh api graphql` gave for the issue and `gh pr list` for the repo's open PRs.
//
// A run starts on the trigger label, or on a workflow_dispatch naming the issue (#364): triage's, as a label added with
// GITHUB_TOKEN starts no workflow but a dispatch does, or a spec's next run, which `publish` chains (#338). Either is
// checked as a label is: a closed issue, a spec's ticket, labelled on its own, and a ticket with an open PR are skipped.
// A dispatch builds only an issue that carries the trigger label, and is refused, with a comment, one that doesn't. A
// chained run, one hop or more along, is the exception: `tell` takes the label off a spec as its chain starts, so a
// chained run needs none, and builds only a spec.

import type { FactoryConfig } from './factoryConfig.ts'

/** The issue a run names, as GitHub's GraphQL API gives it. */
export type GateIssue = {
  number: number
  title: string
  state: 'OPEN' | 'CLOSED'
  parent: { number: number } | null
  subIssuesSummary: { total: number }
  labels: { nodes: readonly { name: string }[] }
  closedByPullRequestsReferences: { nodes: readonly { number: number }[] }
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
  const linked = each.closedByPullRequestsReferences.nodes.map(({ number }) => number)
  return [...new Set([...linked, ...built])].sort((a, b) => a - b)
}

/** What the gate makes of the issue a run names: build it as a spec or a ticket, skip it, or refuse it, saying why. */
export function admit(response: IssueResponse, pulls: readonly OpenPull[], trigger: Trigger, config: Pick<FactoryConfig, 'triggerLabel'>): Admission {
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
    return { kind: 'skip', notice: `${n} is a ticket of ${spec}: label the spec, ${spec}, ${label} to build its next ticket.` }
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
  return isSpec ? { kind: 'spec' } : { kind: 'ticket', title: each.title }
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

import { describe, expect, test } from 'vitest'
import { admissionOutputs, admit as gateAdmit, type GateIssue, type OpenPull, type Trigger } from '../factoryGate.ts'
import { DEFAULTS } from './workflowConfig.ts'

const LABEL = DEFAULTS.triggerLabel

const issue = (more: Partial<GateIssue> = {}): GateIssue => ({
  number: 12,
  title: 'Export the forecast',
  state: 'OPEN',
  parent: null,
  subIssuesSummary: { total: 0 },
  labels: { nodes: [{ name: LABEL }] },
  closedByPullRequestsReferences: { nodes: [] },
  ...more,
})

const LABELLED: Trigger = { event: 'labeled' }
const DISPATCHED: Trigger = { event: 'workflow_dispatch', hop: 0 }

/** What the gate makes of the issue, as `gh api graphql` gives it, with the workflow's default trigger label. */
const admit = (each: GateIssue, trigger: Trigger, pulls: readonly OpenPull[] = []) =>
  gateAdmit({ data: { repository: { issue: each } } }, pulls, trigger, DEFAULTS)

describe('what the gate makes of a labelled issue', () => {
  test('builds an open ticket outside any spec, with no open PR, as a ticket, with the title its PR takes', () => {
    expect(admit(issue(), LABELLED)).toEqual({ kind: 'ticket', title: 'Export the forecast' })
  })

  test('takes an open issue with sub-issues as a spec, even with an open PR', () => {
    expect(admit(issue({ subIssuesSummary: { total: 3 } }), LABELLED, [{ number: 40, headRefName: 'agent/12-1' }])).toEqual({ kind: 'spec' })
  })

  test('skips a closed issue', () => {
    expect(admit(issue({ state: 'CLOSED' }), LABELLED)).toEqual({ kind: 'skip', notice: '#12 is closed: nothing to build.' })
  })

  test("skips a spec's ticket, pointing at its spec", () => {
    expect(admit(issue({ parent: { number: 9 } }), LABELLED)).toEqual({
      kind: 'skip',
      notice: `#12 is a ticket of #9: label the spec, #9, ${LABEL} to build its next ticket.`,
    })
  })

  test("skips a ticket with an open PR that closes it, or from the factory's branch for it, naming each once", () => {
    const linked = issue({ closedByPullRequestsReferences: { nodes: [{ number: 41 }, { number: 40 }] } })
    const pulls = [
      { number: 40, headRefName: 'agent/12-77' },
      { number: 42, headRefName: 'agent/12-78' },
      { number: 43, headRefName: 'agent/123-1' },
    ]

    expect(admit(linked, LABELLED, pulls)).toEqual({
      kind: 'skip',
      notice: "#12 already has an open PR (#40 #41 #42): the factory doesn't open a second.",
    })
  })
})

describe("the gate's reading of GitHub's answer", () => {
  test("throws GitHub's errors rather than build on a guess", () => {
    expect(() => gateAdmit({ errors: [{ message: 'Could not resolve' }] }, [], LABELLED, DEFAULTS)).toThrow(
      'GitHub refused the query for the issue: Could not resolve',
    )
  })

  test('throws when the response holds no issue', () => {
    expect(() => gateAdmit({ data: { repository: { issue: null } } }, [], DISPATCHED, DEFAULTS)).toThrow("GitHub's response holds no issue")
  })

  test.each([
    ['a spec as its kind', { kind: 'spec' } as const, 'kind=spec\n'],
    ['a ticket as its kind and title', { kind: 'ticket', title: 'Export the forecast' } as const, 'kind=ticket\ntitle=Export the forecast\n'],
    ['nothing for a skip', { kind: 'skip', notice: '#12 is closed: nothing to build.' } as const, ''],
    ['a refusal as what `tell` says', { kind: 'refuse', say: 'why' } as const, 'say=why\n'],
  ])('writes %s to the step outputs', (_, admission, outputs) => {
    expect(admissionOutputs(admission)).toBe(outputs)
  })

  test("writes a title holding a line break on one line, so it can't set another output", () => {
    expect(admissionOutputs({ kind: 'ticket', title: 'Export\nkind=spec' })).toBe('kind=ticket\ntitle=Export kind=spec\n')
  })
})

describe('what the gate makes of a dispatched issue', () => {
  test.each([
    ['a ticket', issue(), { kind: 'ticket', title: 'Export the forecast' }],
    ['a spec', issue({ subIssuesSummary: { total: 2 } }), { kind: 'spec' }],
  ])('builds %s labelled with the trigger label as a label would', (_, each, admission) => {
    expect(admit(each, DISPATCHED)).toEqual(admission)
  })

  test("refuses a ticket or a spec without the trigger label, saying why, for `tell`'s comment", () => {
    const say = `a dispatch builds only an issue labelled ${LABEL}, and #12 isn't: label it ${LABEL} to build it`

    expect(admit(issue({ labels: { nodes: [{ name: 'bug' }] } }), DISPATCHED)).toEqual({ kind: 'refuse', say })
    expect(admit(issue({ labels: { nodes: [] }, subIssuesSummary: { total: 2 } }), DISPATCHED)).toEqual({ kind: 'refuse', say })
  })

  test("skips a closed issue, a spec's ticket and one with an open PR as a label would, labelled or not", () => {
    const unlabelled = { labels: { nodes: [] } }
    const cases = [
      issue({ state: 'CLOSED' }),
      issue({ parent: { number: 9 }, ...unlabelled }),
      issue({ closedByPullRequestsReferences: { nodes: [{ number: 40 }] }, ...unlabelled }),
    ]

    for (const each of cases) expect(admit(each, DISPATCHED)).toEqual(admit(each, LABELLED))
  })

  // `tell` takes the trigger label off a spec as its chain starts, so the runs `publish` chains after it find none
  test('builds a spec without the trigger label in a chained run, one hop or more along', () => {
    expect(admit(issue({ labels: { nodes: [] }, subIssuesSummary: { total: 2 } }), { event: 'workflow_dispatch', hop: 1 })).toEqual({ kind: 'spec' })
  })

  test("skips a ticket in a chained run, as a chain only builds a spec's tickets", () => {
    expect(admit(issue(), { event: 'workflow_dispatch', hop: 1 })).toEqual({
      kind: 'skip',
      notice: "#12 isn't a spec: a chained run, one hop or more along, only builds a spec's next ticket.",
    })
  })
})

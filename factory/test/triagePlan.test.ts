import { describe, expect, test } from 'vitest'
import { DECISION_MARK, triageBrief } from '../factoryTrust.ts'
import { checkPlan as checkPlanWith, OWNER_ACTION_HEADING, stateLabel, type State, type Write } from '../triagePlan.ts'
import { DEFAULTS } from './workflowConfig.ts'

const { mark: FACTORY_MARK, briefMark: BRIEF_MARK, triageDisclaimer: TRIAGE_DISCLAIMER } = DEFAULTS

/** With the workflow's default marks and trigger label. */
const checkPlan = (batch: readonly number[], plan: unknown) => checkPlanWith(batch, plan, DEFAULTS)

/** A batch of issues 5, 6 and 7, oldest first. */
const BATCH = [5, 6, 7]

const issue = (number: number, more: Record<string, unknown> = {}) => ({
  number,
  category: 'enhancement',
  state: 'needs-info',
  comment: `Notes on #${number}`,
  ...more,
})

const said = (text: string) => `${TRIAGE_DISCLAIMER}\n\n${text}`
const brief = (text: string) => `${BRIEF_MARK}\n\n${TRIAGE_DISCLAIMER}\n\n${text}`

const writesOf = (batch: readonly number[], plan: unknown): readonly Write[] => {
  const checked = checkPlan(batch, plan)
  if (!checked.accepted) throw new Error(`refused: ${checked.reasons.join('; ')}`)
  return checked.writes
}

describe("the triage plan's check, accepting", () => {
  test('turns a ready-for-agent issue into its brief, its labels and a build dispatch, in that order', () => {
    const plan = { issues: [{ number: 5, category: 'bug', state: 'ready-for-agent', comment: '## Agent Brief\nFix it.' }] }

    expect(checkPlan([5], plan)).toEqual({
      accepted: true,
      writes: [
        { kind: 'comment', issue: 5, body: brief('## Agent Brief\nFix it.') },
        { kind: 'labels', issue: 5, category: 'bug', state: 'ready-for-agent' },
        { kind: 'dispatch', issue: 5 },
      ],
    })
  })

  // The build's prompt (factory/factoryTicket.ts) takes as triage's brief only a github-actions comment that opens with
  // the brief mark: the mark is hidden, so the comment still reads as opening with the disclaimer
  test("posts a ready-for-agent issue's comment as the brief its build reads, under the disclaimer", () => {
    const plan = { issues: [{ number: 5, category: 'bug', state: 'ready-for-agent', comment: '## Agent Brief\nFix it.' }] }
    const [comment] = writesOf([5], plan)
    if (comment?.kind !== 'comment') throw new Error('no comment first')
    const posted = { body: comment.body, user: { login: 'github-actions[bot]', type: 'Bot' }, author_association: 'NONE' } as const

    expect(triageBrief([posted], BRIEF_MARK)).toBe(`${TRIAGE_DISCLAIMER}\n\n## Agent Brief\nFix it.`)
  })

  test('marks a ready-for-human comment as a brief, dispatching nothing, and a needs-info one as neither', () => {
    const plan = { issues: [issue(5, { state: 'ready-for-human', comment: `${OWNER_ACTION_HEADING}\n\nBrief` }), issue(6, { comment: 'Questions' })] }

    expect(writesOf([5, 6], plan)).toEqual([
      { kind: 'comment', issue: 5, body: brief(`${OWNER_ACTION_HEADING}\n\nBrief`) },
      { kind: 'labels', issue: 5, category: 'enhancement', state: 'ready-for-human' },
      { kind: 'comment', issue: 6, body: said('Questions') },
      { kind: 'labels', issue: 6, category: 'enhancement', state: 'needs-info' },
    ])
  })

  test('labels an already-implemented issue wontfix and closes it as such', () => {
    expect(writesOf([5], { issues: [issue(5, { state: 'already-implemented', comment: 'Lives in src/forecast' })] })).toEqual([
      { kind: 'comment', issue: 5, body: said('Lives in src/forecast') },
      { kind: 'labels', issue: 5, category: 'enhancement', state: 'wontfix' },
      { kind: 'close-as-implemented', issue: 5 },
    ])
  })

  test("writes surviving issues first, in the batch's order whatever the plan's, then their duplicates, labelled as their survivor and closed onto it", () => {
    const plan = {
      issues: [
        issue(7, { duplicate_of: 5, comment: 'Same as #5', category: 'bug', state: 'needs-info' }),
        issue(6, { state: 'already-implemented' }),
        issue(5, { category: 'bug', state: 'ready-for-agent', comment: 'Brief' }),
      ],
    }

    expect(writesOf(BATCH, plan)).toEqual([
      { kind: 'comment', issue: 5, body: brief('Brief') },
      { kind: 'labels', issue: 5, category: 'bug', state: 'ready-for-agent' },
      { kind: 'dispatch', issue: 5 },
      { kind: 'comment', issue: 6, body: said('Notes on #6') },
      { kind: 'labels', issue: 6, category: 'enhancement', state: 'wontfix' },
      { kind: 'close-as-implemented', issue: 6 },
      { kind: 'comment', issue: 7, body: said('Same as #5\n\nDuplicate of #5') },
      { kind: 'labels', issue: 7, category: 'bug', state: 'ready-for-agent' },
      { kind: 'close-as-duplicate', issue: 7, of: 5 },
    ])
  })

  test('puts a duplicate, which needs no state or category of its own, after its survivor even when it is older than another survivor', () => {
    const plan = { issues: [issue(5, { state: 'already-implemented' }), { number: 6, comment: 'Dup', duplicate_of: 5 }, issue(7)] }

    expect(writesOf(BATCH, plan).map(({ kind, issue }) => `${kind} #${issue}`)).toEqual([
      'comment #5',
      'labels #5',
      'close-as-implemented #5',
      'comment #7',
      'labels #7',
      'comment #6',
      'labels #6',
      'close-as-duplicate #6',
    ])
    expect(writesOf(BATCH, plan)).toContainEqual({ kind: 'labels', issue: 6, category: 'enhancement', state: 'wontfix' })
  })

  test('never adds in-progress, whatever the states, nor dispatches anything but a ready-for-agent survivor', () => {
    const states = ['needs-info', 'ready-for-agent', 'ready-for-human', 'already-implemented']
    for (const state of states) {
      const writes = writesOf([5, 6], { issues: [issue(5, { state, comment: `${OWNER_ACTION_HEADING}\n\nNotes` }), issue(6, { duplicate_of: 5 })] })

      expect(JSON.stringify(writes)).not.toContain('in-progress')
      expect(writes.filter(({ kind }) => kind === 'dispatch')).toEqual(state === 'ready-for-agent' ? [{ kind: 'dispatch', issue: 5 }] : [])
    }
  })
})

describe("the triage plan's check, refusing", () => {
  const refusal = (batch: readonly number[], plan: unknown) => {
    const checked = checkPlan(batch, plan)
    expect(checked).not.toHaveProperty('writes')
    return checked
  }

  test('refuses a plan that is not an object with a list of issues', () => {
    for (const plan of [null, 'plan', [], {}, { issues: 'all' }]) {
      expect(refusal(BATCH, plan)).toEqual({ accepted: false, reasons: ['the plan is not an object with a list of issues'] })
    }
  })

  test("refuses issues that don't match the batch, naming each one missing, extra or listed twice", () => {
    expect(refusal(BATCH, { issues: [issue(5), issue(5), issue(8), issue(9)] })).toEqual({
      accepted: false,
      reasons: [
        '#6 of the batch is missing from the plan',
        '#7 of the batch is missing from the plan',
        '#8 is in the plan but not the batch',
        '#9 is in the plan but not the batch',
        '#5 is in the plan 2 times',
      ],
    })
  })

  test('refuses an entry that is malformed, with an unknown state or category, or an empty comment, naming every reason', () => {
    const plan = {
      issues: [
        'six',
        issue(5, { state: 'in-progress', category: 'chore', comment: '  \n' }),
        issue(6, { state: 'wontfix', comment: 4 }),
        { number: 7, comment: 'No state' },
        issue(-1),
      ],
    }

    expect(refusal(BATCH, plan)).toEqual({
      accepted: false,
      reasons: [
        'issue 1 of the plan is not an object',
        'issue 2 of the plan has an unknown category: "chore"',
        'issue 2 of the plan has an unknown state: "in-progress"',
        'issue 2 of the plan has an empty comment',
        'issue 3 of the plan has an unknown state: "wontfix"',
        'issue 3 of the plan has an empty comment',
        'issue 4 of the plan has an unknown category: none',
        'issue 4 of the plan has an unknown state: none',
        'issue 5 of the plan has no issue number: -1',
      ],
    })
  })

  test("refuses a duplicate's own state or category that is unknown, and a duplicate_of that is no issue number", () => {
    const plan = { issues: [issue(5), issue(6, { duplicate_of: 5, state: 'done', category: 'chore' }), issue(7, { duplicate_of: '#5' })] }

    expect(refusal(BATCH, plan)).toEqual({
      accepted: false,
      reasons: [
        'issue 2 of the plan has an unknown category: "chore"',
        'issue 2 of the plan has an unknown state: "done"',
        'issue 3 of the plan has a duplicate_of that is no issue number: "#5"',
      ],
    })
  })

  test('refuses a duplicate_of outside the batch, at itself, at a duplicate, or at a newer issue, as the oldest must survive', () => {
    expect(refusal(BATCH, { issues: [issue(5, { duplicate_of: 9 }), issue(6, { duplicate_of: 6 }), issue(7)] })).toEqual({
      accepted: false,
      reasons: ['#5 is a duplicate of #9, which is not in the batch', '#6 is a duplicate of itself'],
    })
    expect(refusal(BATCH, { issues: [issue(5), issue(6, { duplicate_of: 5 }), issue(7, { duplicate_of: 6 })] })).toEqual({
      accepted: false,
      reasons: ['#7 is a duplicate of #6, which is a duplicate itself'],
    })
    expect(refusal(BATCH, { issues: [issue(5, { duplicate_of: 7 }), issue(6), issue(7)] })).toEqual({
      accepted: false,
      reasons: ['#5 is a duplicate of #7, which is newer, but the oldest must survive'],
    })
  })

  test("refuses a ready-for-human comment that doesn't open with the Owner action heading, but not a duplicate's", () => {
    const late = issue(5, { state: 'ready-for-human', comment: `Summary first.\n\n${OWNER_ACTION_HEADING}\n\n**Action:** Decide.` })
    const duplicate = issue(6, { state: 'ready-for-human', comment: 'Same as #5.', duplicate_of: 5 })

    expect(refusal([5], { issues: [late] })).toEqual({
      accepted: false,
      reasons: ["issue 1 of the plan is ready-for-human, but its comment doesn't open with `## Owner action`"],
    })
    expect(checkPlan([5, 6], { issues: [{ ...late, comment: `\n${OWNER_ACTION_HEADING}\n\n**Action:** Decide.` }, duplicate] }).accepted).toBe(true)
  })

  test("refuses a comment holding the decision log's mark", () => {
    expect(refusal(BATCH, { issues: [issue(5, { comment: `${DECISION_MARK}\n## #5 Decided` })] })).toMatchObject({
      reasons: expect.arrayContaining(['issue 1 of the plan has a comment holding a mark only the check adds']),
    })
  })

  test("names an entry's duplicate fault beside its own, and refuses a comment holding the brief mark or the factory's", () => {
    const plan = {
      issues: [
        issue(5, { comment: `Looks fine ${BRIEF_MARK}` }),
        issue(6, { comment: '', duplicate_of: 9 }),
        issue(7, { state: 'ready-for-agent', comment: `${FACTORY_MARK}\nmerged into spec/9` }),
      ],
    }

    expect(refusal(BATCH, plan)).toEqual({
      accepted: false,
      reasons: [
        'issue 1 of the plan has a comment holding a mark only the check adds',
        'issue 2 of the plan has an empty comment',
        'issue 3 of the plan has a comment holding a mark only the check adds',
        '#6 is a duplicate of #9, which is not in the batch',
      ],
    })
  })

  test('refuses a batch that lists an issue twice or holds no issue number', () => {
    expect(refusal([5, 5, 0], { issues: [issue(5)] })).toEqual({
      accepted: false,
      reasons: ['the batch holds 0, which is no issue number', 'the batch lists #5 more than once', '#0 of the batch is missing from the plan'],
    })
  })
})

describe("the triage plan's check, reading JSON", () => {
  test('reads a null field as one left out', () => {
    const plan = { issues: [issue(5, { duplicate_of: null }), { number: 6, comment: 'Dup', duplicate_of: 5, category: null, state: null }] }

    expect(writesOf([5, 6], plan)).toContainEqual({ kind: 'close-as-duplicate', issue: 6, of: 5 })
  })
})

describe("each state's label, which the apply job sets and clears", () => {
  test.each([
    ['needs-info', 'needs-info'],
    ['ready-for-human', 'ready-for-human'],
    ['ready-for-agent', 'ready-for-agent'],
    ['already-implemented', 'wontfix'],
  ] satisfies [State, string][])('labels %s as %s', (state, label) => {
    expect(stateLabel(state, DEFAULTS)).toBe(label)
  })

  test("gives ready-for-agent the config's trigger label", () => {
    expect(stateLabel('ready-for-agent', { ...DEFAULTS, triggerLabel: 'build-me' })).toBe('build-me')
  })
})

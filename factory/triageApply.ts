// What triage's apply job does for an accepted plan's writes (factory/triagePlan.ts), run by .github/workflows/factory.yml
// through factory/triageRun.ts: the steps in order, each one gh call, and `done` once an issue's last write is made, so
// the park job knows which issues to park if a step fails. A `ready-for-agent` issue's last write is its build's
// dispatch (#366), after its labels, so the build's gate finds the trigger label and its prompt the brief.

import type { FactoryConfig } from './factoryConfig.ts'
import { CATEGORIES, STATES, type Write } from './triagePlan.ts'

/** One write to GitHub, or `done`: the issue's writes are all made. */
export type ApplyStep =
  | { kind: 'comment'; issue: number; body: string }
  | { kind: 'labels'; issue: number; add: string[]; remove: string[] }
  | { kind: 'close'; issue: number }
  | { kind: 'dispatch'; issue: number }
  | { kind: 'done'; issue: number }

type ApplyConfig = Pick<FactoryConfig, 'triggerLabel' | 'triageLabel' | 'parkedLabel'>

/** Every label triage sets or clears: the categories, the states' labels, and the triage and parked labels. */
const triageLabels = (config: ApplyConfig): string[] => [
  ...CATEGORIES,
  ...STATES.map((state) => (state === 'already-implemented' ? 'wontfix' : state === 'ready-for-agent' ? config.triggerLabel : state)),
  config.triageLabel,
  config.parkedLabel,
]

/** The steps for the writes, in their order, with `done` after each issue's last one. */
export function applySteps(writes: readonly Write[], config: ApplyConfig): ApplyStep[] {
  const steps: ApplyStep[] = []
  writes.forEach((write, at) => {
    if (write.kind === 'comment') steps.push(write)
    else if (write.kind === 'labels') {
      const add = [write.category, write.state]
      steps.push({ kind: 'labels', issue: write.issue, add, remove: triageLabels(config).filter((label) => !add.includes(label)) })
    } else if (write.kind === 'dispatch') steps.push(write)
    else steps.push({ kind: 'close', issue: write.issue })
    if (writes[at + 1]?.issue !== write.issue) steps.push({ kind: 'done', issue: write.issue })
  })
  return steps
}

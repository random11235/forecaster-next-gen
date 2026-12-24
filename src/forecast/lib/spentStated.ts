import type { CostAtPercent, MeteredSpent } from './costShown.js'

/**
 * A metered setup's spent so far as the Milestone forecast states it (#510): at the level the other setups are compared
 * at (85%), with the finished tickets it is from; none where the costing gives none at that level. The screen and the
 * export's figure set both read it here, so they can't differ.
 */
export function spentStated({ spent, others }: { spent?: MeteredSpent; others: { percent: number } }): { at: CostAtPercent; spent: MeteredSpent } | undefined {
  const at = spent?.costs.find(({ percent }) => percent === others.percent)
  return spent && at && { at, spent }
}

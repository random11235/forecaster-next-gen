import type { Effort, Harness } from '../costStorage.js'

/** Each harness a setup can be built with: its name, and its own effort levels, lowest first. */
export const HARNESSES: Record<Harness, { name: string; efforts: readonly Effort[] }> = {
  claudeCode: { name: 'Claude Code', efforts: ['low', 'medium', 'high', 'xhigh', 'max'] },
  codex: { name: 'Codex', efforts: ['minimal', 'low', 'medium', 'high', 'xhigh'] },
}

export const isHarness = (value: string): value is Harness => Object.hasOwn(HARNESSES, value)

/** `value` as one of `harness`'s effort levels, or undefined if it isn't one. */
export const effortOf = (harness: Harness, value: string): Effort | undefined => HARNESSES[harness].efforts.find((effort) => effort === value)

/** A list said as words: `a, b or c`. */
export const either = (items: readonly string[]): string => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} or ${items.at(-1)}`)

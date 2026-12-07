import type { Effort, Harness } from '../costStorage.js'

/**
 * Each harness a setup can be built with: its name, its own effort levels, lowest first, and the provider its usage
 * records name its models by, as models.dev names it, when served by the model's maker (Claude Code's `firstParty`).
 */
export const HARNESSES: Record<Harness, { name: string; efforts: readonly Effort[]; provider: string }> = {
  claudeCode: { name: 'Claude Code', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], provider: 'anthropic' },
  codex: { name: 'Codex', efforts: ['minimal', 'low', 'medium', 'high', 'xhigh'], provider: 'openai' },
}

/** The providers the harnesses' records name their models by, in the harnesses' order. */
const HARNESS_PROVIDERS: readonly string[] = Object.values(HARNESSES).map((harness) => harness.provider)

/**
 * The providers on models.dev that make the models they serve, as against the resellers and gateways listing the same
 * models (kilo, openrouter, vercel and the rest): the picker lists them after the harnesses' own and before the rest.
 */
const MAKERS: readonly string[] = ['alibaba', 'anthropic', 'cohere', 'deepseek', 'google', 'meta', 'minimax', 'mistral', 'moonshotai', 'openai', 'xai', 'zai']

/**
 * Where a provider comes in the model picker: the providers the harnesses' records name first, in the harnesses'
 * order, as a setup must name its model as they do for its records to match; then the models' makers; then the rest.
 */
export function providerRank(provider: string): number {
  const harness = HARNESS_PROVIDERS.indexOf(provider)
  if (harness >= 0) return harness
  return HARNESS_PROVIDERS.length + (MAKERS.includes(provider) ? 0 : 1)
}

export const isHarness = (value: string): value is Harness => Object.hasOwn(HARNESSES, value)

/** `value` as one of `harness`'s effort levels, or undefined if it isn't one. */
export const effortOf = (harness: Harness, value: string): Effort | undefined => HARNESSES[harness].efforts.find((effort) => effort === value)

/** A list of two or more said as words: `a, b or c`. Its callers' lists, the harnesses and a harness's efforts, are each two or more. */
export const either = (items: readonly string[]): string => `${items.slice(0, -1).join(', ')} or ${items.at(-1)}`

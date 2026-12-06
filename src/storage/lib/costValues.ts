import type { Effort, Harness, PricingPlan, TokenKind, UsageSource } from '../../cost/costStorage.js'

// The values of cost/'s stored unions, behind costStore.ts and usageRecordsStore.ts: each listed once, from its type,
// so a value read back that this version doesn't know is refused, and a value added to a type must be added here.

/** Every value of a stored union, so a value read back that this version doesn't know is refused. */
const valuesOf = <T extends string>(values: Record<T, true>): T[] => Object.keys(values) as T[]
export const HARNESSES = valuesOf<Harness>({ claudeCode: true, codex: true })
export const EFFORTS = valuesOf<Effort>({ minimal: true, low: true, medium: true, high: true, xhigh: true, max: true })
export const PLANS = valuesOf<PricingPlan>({ metered: true, subscription: true })
export const USAGE_SOURCES = valuesOf<UsageSource>({ typed: true, measured: true })

/** Each kind of token, by the column prefix the SQLite file keeps it under. */
export const COLUMNS: Record<TokenKind, string> = { input: 'input', output: 'output', cacheWrite: 'cache_write', cacheRead: 'cache_read' }
export const KINDS = Object.keys(COLUMNS) as TokenKind[]

/** A column's text, or none for NULL. */
export const textOrNone = (value: unknown): string | undefined => (value === null || value === undefined ? undefined : String(value))

import type { TokenKind, TypedTokenRange } from '../../forecast/costingPort.js'
import type { ModelPrices, StoredTokenRange } from '../costStorage.js'

/** The kinds of token in the order the screen lists them, each by the name its refusals say. */
export const TOKEN_KINDS: Record<TokenKind, string> = { input: 'Input', output: 'Output', cacheWrite: 'Cache write', cacheRead: 'Cache read' }

/** The token kinds, in `TOKEN_KINDS`' order. */
export const KINDS = Object.keys(TOKEN_KINDS) as TokenKind[]

/** `make` for each kind of token. */
export const byKind = <T>(make: (kind: TokenKind) => T): Record<TokenKind, T> =>
  // Object.fromEntries can't know its keys are each kind once, so the cast says so
  Object.fromEntries(KINDS.map((kind) => [kind, make(kind)])) as Record<TokenKind, T>

/** What a typed value came to: blank (undefined), its number, or why it was refused. */
type Read = { ok: true; value: number | undefined } | { ok: false; error: string }

/** A field as typed, blank, or a number that `fits`. */
function readField(typed: string, fits: (value: number) => boolean, error: string): Read {
  const trimmed = typed.trim()
  if (trimmed === '') return { ok: true, value: undefined }
  const value = Number(trimmed)
  return fits(value) ? { ok: true, value } : { ok: false, error }
}

const wholeTokens = (value: number): boolean => Number.isSafeInteger(value) && value >= 0

/** Usage per ticket as typed, each range blank, half typed or whole; or why it was refused, the first kind's reason. */
export function readUsage(typed: Record<TokenKind, TypedTokenRange>): { ok: true; usage: Record<TokenKind, StoredTokenRange> } | { ok: false; error: string } {
  const usage = byKind<StoredTokenRange>(() => ({ low: undefined, high: undefined }))
  for (const kind of KINDS) {
    const name = TOKEN_KINDS[kind]
    const low = readField(typed[kind].low, wholeTokens, `${name}’s low must be a whole number of tokens, 0 or more.`)
    if (!low.ok) return low
    const high = readField(typed[kind].high, wholeTokens, `${name}’s high must be a whole number of tokens, 0 or more.`)
    if (!high.ok) return high
    if (low.value !== undefined && high.value !== undefined && low.value > high.value) return { ok: false, error: `${name}’s low is above its high.` }
    usage[kind] = { low: low.value, high: high.value }
  }
  return { ok: true, usage }
}

/** A model's prices as typed, each blank or a number 0 or more; or why they were refused, the first kind's reason. */
export function readPrices(typed: Record<TokenKind, string>): { ok: true; prices: ModelPrices } | { ok: false; error: string } {
  const prices = byKind<number | undefined>(() => undefined)
  for (const kind of KINDS) {
    const price = readField(
      typed[kind],
      (value) => Number.isFinite(value) && value >= 0,
      `${TOKEN_KINDS[kind]}’s price must be a number of dollars, 0 or more.`,
    )
    if (!price.ok) return price
    prices[kind] = price.value
  }
  return { ok: true, prices }
}

/** A stored number as its field shows it: blank where none. */
export const shown = (value: number | undefined): string => (value === undefined ? '' : String(value))

/** Whether every range has both ends typed. */
export const usageWhole = (usage: Record<TokenKind, StoredTokenRange>): usage is Record<TokenKind, { low: number; high: number }> =>
  KINDS.every((kind) => usage[kind].low !== undefined && usage[kind].high !== undefined)

/** Whether every kind has its price. */
export const pricesWhole = (prices: ModelPrices): prices is Record<TokenKind, number> => KINDS.every((kind) => prices[kind] !== undefined)

// What the usage formats (usageRecord.ts) check a field by: each read strictly, never defaulted.

export const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Text with something other than space in it. */
export const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''

/** A whole number of tokens, 0 or more. */
export const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/

/** A UTC instant, such as 2026-12-06T09:00:00Z, naming a real moment: a date that doesn't exist, 30 February, reads back as another day. */
export function isInstant(value: unknown): value is string {
  if (typeof value !== 'string' || !INSTANT.test(value)) return false
  const time = Date.parse(value)
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 19) === value.slice(0, 19)
}

/** `value` parsed as JSON, or undefined if it isn't JSON. */
export function parsedJson(value: string): { json: unknown } | undefined {
  try {
    return { json: JSON.parse(value) as unknown }
  } catch {
    return undefined
  }
}

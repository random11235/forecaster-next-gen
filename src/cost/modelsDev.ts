// The models.dev price source (docs/design/cost.md): its catalogue, `api.json`, fetched with the fetch it is given, the
// server's in the local server build and the page's in the web build. It sends nothing of the team's.
import type { CatalogueModel, CatalogueRead, PriceSource, TokenKind } from './lib/prices.js'

/** Where models.dev publishes its catalogue. */
export const MODELS_DEV_URL = 'https://models.dev/api.json'

/** Each kind of token as models.dev names its price. */
const PRICE_FIELDS: Record<TokenKind, string> = { input: 'input', output: 'output', cacheWrite: 'cache_write', cacheRead: 'cache_read' }

/** models.dev's catalogue, read with `fetch`: every provider's models and their prices, or why it couldn't be read. */
export function modelsDevPrices(fetch: typeof globalThis.fetch): PriceSource {
  return {
    async read() {
      let body: unknown
      try {
        const response = await fetch(MODELS_DEV_URL)
        if (!response.ok) return { ok: false, reason: `models.dev answered ${response.status}` }
        body = await response.json()
      } catch (error) {
        return { ok: false, reason: `models.dev couldn't be reached: ${String(error)}` }
      }
      return catalogueOf(body)
    },
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** A day as models.dev writes a release date. */
const DAY = /^\d{4}-\d{2}-\d{2}$/

/**
 * The models `body` lists, by provider; a model with no id or name is left out, a price that isn't a number 0 or more
 * is missing, and so is a release date that isn't a day.
 */
function catalogueOf(body: unknown): CatalogueRead {
  if (!isRecord(body)) return { ok: false, reason: 'models.dev answered with no catalogue' }
  const models = Object.entries(body).flatMap(([provider, listed]) => {
    const providerModels = isRecord(listed) && isRecord(listed.models) ? Object.values(listed.models) : []
    return providerModels.flatMap((model): CatalogueModel[] => {
      if (!isRecord(model) || typeof model.id !== 'string' || typeof model.name !== 'string') return []
      const releasedOn = typeof model.release_date === 'string' && DAY.test(model.release_date) ? model.release_date : undefined
      return [{ provider, id: model.id, name: model.name, prices: pricesOf(model.cost), ...(releasedOn && { releasedOn }) }]
    })
  })
  return { ok: true, models }
}

function pricesOf(cost: unknown): Record<TokenKind, number | undefined> {
  const price = (field: string): number | undefined => {
    const value = isRecord(cost) ? cost[field] : undefined
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
  }
  // Object.fromEntries can't know its keys are each kind once, so the cast says so
  return Object.fromEntries(Object.entries(PRICE_FIELDS).map(([kind, field]) => [kind, price(field)])) as Record<TokenKind, number | undefined>
}

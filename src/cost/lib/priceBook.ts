import type { CatalogueChoice, CostWarning, PriceFetchShown, PriceShown, PricesShown } from '../../forecast/costingPort.js'
import type { CostStorage, ModelPrices, ModelRef, StoredModelPrices, TokenKind } from '../costStorage.js'
import type { CatalogueModel, PriceSource } from './prices.js'
import { providerRank } from './harnesses.js'
import type { CostSettings } from './settings.js'
import { byKind } from './typed.js'

// Prices (docs/design/cost.md, "Prices"): models.dev's catalogue, fetched through the price source and held in memory
// only, and the prices of the models the team's metered setups use, saved with when they were fetched. A typed price
// outlasts every fetch; a fetched one is stale some days after its last successful fetch; a model models.dev stops
// listing keeps its last prices, flagged.

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

/** The catalogue as last fetched, and when. */
interface Catalogue {
  models: readonly CatalogueModel[]
  fetchedAt: string
}

export interface PriceBook {
  /** The models the catalogue lists, in the picker's order (`pickerOrder`); none until one is fetched. */
  catalogue(): CatalogueChoice[]
  /** Fetches the catalogue for the team, waiting for it; a fetch already under way is waited for instead. */
  fetch(teamId: string): Promise<void>
  /** For the Agent setups view, which needs the catalogue: fetches, waiting, when one is due or none is held and the team hasn't tried yet. */
  fetchForPicker(teamId: string): Promise<void>
  /** For the forecast, which never waits: starts a fetch, when one is due and the team has a metered setup. */
  startIfDue(teamId: string): void
  /** Saves the held catalogue's prices for every model the team's metered setups use. */
  record(teamId: string): void
  /** Saves the model's prices as typed, each kind blank following models.dev; a kind typed anew is as of now. */
  type(teamId: string, model: ModelRef, typed: ModelPrices): void
  /** The model's `kind` follows models.dev again, its typed price dropped. */
  follow(teamId: string, model: ModelRef, kind: TokenKind): void
  /** The model's prices in use: each kind typed, or else as fetched. */
  inUse(teamId: string, model: ModelRef): ModelPrices
  /** The model's prices as the Agent setups screen shows them. */
  shown(teamId: string, model: ModelRef): PricesShown
  /** The last fetch, as the Agent setups screen shows it; none before the first. */
  lastFetch(teamId: string): PriceFetchShown | undefined
  /** What the forecast warns of about the prices of `models`: stale, no longer listed, and a failed fetch while any is stale. */
  warnings(teamId: string, models: readonly ModelRef[]): CostWarning[]
}

/**
 * The model picker's order: by provider (`providerRank`, then its id), and within one the newest released first, so a
 * harness's own provider's newest models top the list; those with no release day after, each by name.
 */
const pickerOrder = (a: CatalogueModel, b: CatalogueModel): number =>
  providerRank(a.provider) - providerRank(b.provider) ||
  a.provider.localeCompare(b.provider) ||
  (b.releasedOn ?? '').localeCompare(a.releasedOn ?? '') ||
  a.name.localeCompare(b.name)

const sameModel = (a: ModelRef, b: ModelRef): boolean => a.provider === b.provider && a.id === b.id

export function openPriceBook(storage: CostStorage, source: PriceSource, now: () => string, settings: CostSettings): PriceBook {
  let held: Catalogue | undefined
  const underWay = new Map<string, Promise<void>>()
  const tried = new Set<string>()

  const ago = (instant: string): number => Date.parse(now()) - Date.parse(instant)
  const due = (teamId: string): boolean => {
    const last = storage.priceFetch(teamId)
    return last === undefined || ago(last.attemptedAt) > settings.priceFetchHours * HOUR
  }
  const meteredModels = (teamId: string): ModelRef[] =>
    storage
      .agentSetups(teamId)
      .filter(({ plan }) => plan === 'metered')
      .map(({ model }) => model)
      .filter((model, index, models) => models.findIndex((other) => sameModel(other, model)) === index)

  function record(teamId: string): void {
    if (!held) return
    const { models, fetchedAt } = held
    for (const model of meteredModels(teamId)) {
      const listed = models.find((each) => sameModel(each, model))
      const kept = storage.modelPrices(teamId, model)
      // never back to an older catalogue than the one the prices were last fetched from
      if (kept.fetchedAt !== undefined && kept.fetchedAt > fetchedAt) continue
      if (listed)
        storage.saveModelPrices(teamId, model, {
          prices: byKind((kind) => ({ ...kept.prices[kind], fetched: listed.prices[kind] })),
          fetchedAt,
          delisted: false,
        })
      // a model fetched before, which a later catalogue no longer lists, keeps its last prices, flagged
      else if (kept.fetchedAt !== undefined && kept.fetchedAt < fetchedAt && !kept.delisted) storage.saveModelPrices(teamId, model, { ...kept, delisted: true })
    }
  }

  async function fetchNow(teamId: string): Promise<void> {
    tried.add(teamId)
    const attemptedAt = now()
    const read = await source.read().catch((error: unknown) => ({ ok: false as const, reason: String(error) }))
    const last = storage.priceFetch(teamId)
    if (!read.ok) {
      storage.savePriceFetch(teamId, { attemptedAt, succeededAt: last?.succeededAt, failure: read.reason })
      return
    }
    held = { models: read.models, fetchedAt: attemptedAt }
    storage.savePriceFetch(teamId, { attemptedAt, succeededAt: attemptedAt, failure: undefined })
    record(teamId)
  }

  function fetch(teamId: string): Promise<void> {
    const going = underWay.get(teamId)
    if (going) return going
    const started = fetchNow(teamId).finally(() => underWay.delete(teamId))
    underWay.set(teamId, started)
    return started
  }

  const stale = (kept: StoredModelPrices): boolean => kept.fetchedAt !== undefined && ago(kept.fetchedAt) >= settings.priceStaleDays * DAY

  function shown(teamId: string, model: ModelRef): PricesShown {
    const kept = storage.modelPrices(teamId, model)
    const kinds = byKind((kind): PriceShown => {
      const { typed, typedAt, fetched } = kept.prices[kind]
      if (typed !== undefined)
        return {
          dollars: typed,
          source: 'typed',
          ...(typedAt !== undefined && { typedAt }),
          ...(fetched !== undefined && { fetched }),
          readsDifferently: fetched !== undefined && fetched !== typed,
          stale: false,
        }
      if (fetched !== undefined) return { dollars: fetched, source: 'modelsDev', fetched, readsDifferently: false, stale: stale(kept) }
      return { source: 'none', readsDifferently: false, stale: false }
    })
    return { kinds, ...(kept.fetchedAt !== undefined && { fetchedAt: kept.fetchedAt }), ...(kept.delisted && { delisted: true as const }) }
  }

  return {
    catalogue: () => [...(held?.models ?? [])].sort(pickerOrder).map(({ provider, id, name }) => ({ provider, id, name })),
    fetch,
    async fetchForPicker(teamId) {
      if (due(teamId) || (!held && !tried.has(teamId))) await fetch(teamId)
      else await underWay.get(teamId)
    },
    startIfDue(teamId) {
      // the forecast never waits, nor fails: a fetch that throws, as storage might, is tried again when next due
      if (due(teamId) && meteredModels(teamId).length > 0) fetch(teamId).catch(() => {})
    },
    record,
    type(teamId, model, typed) {
      const kept = storage.modelPrices(teamId, model)
      const at = now()
      const prices = byKind((kind) => {
        const was = kept.prices[kind]
        const price = typed[kind]
        if (price === was.typed) return was
        return { ...was, typed: price, typedAt: price === undefined ? undefined : at }
      })
      storage.saveModelPrices(teamId, model, { ...kept, prices })
    },
    follow(teamId, model, kind) {
      const kept = storage.modelPrices(teamId, model)
      storage.saveModelPrices(teamId, model, { ...kept, prices: { ...kept.prices, [kind]: { ...kept.prices[kind], typed: undefined, typedAt: undefined } } })
    },
    inUse(teamId, model) {
      const { prices } = storage.modelPrices(teamId, model)
      return byKind((kind) => prices[kind].typed ?? prices[kind].fetched)
    },
    shown,
    lastFetch(teamId) {
      const last = storage.priceFetch(teamId)
      if (!last) return undefined
      return {
        attemptedAt: last.attemptedAt,
        ...(last.succeededAt !== undefined && { succeededAt: last.succeededAt }),
        ...(last.failure !== undefined && { failure: last.failure }),
      }
    },
    warnings(teamId, models) {
      const warnings: CostWarning[] = []
      let anyStale = false
      for (const model of models.filter((model, index) => models.findIndex((other) => sameModel(other, model)) === index)) {
        const kept = storage.modelPrices(teamId, model)
        const prices = shown(teamId, model)
        const followed = Object.values(prices.kinds).some(({ source }) => source === 'modelsDev')
        if (!followed || kept.fetchedAt === undefined) continue
        const isStale = Object.values(prices.kinds).some(({ stale }) => stale)
        anyStale ||= isStale
        // a model no longer listed is warned of once, as that: its prices are as old as its last listing
        if (prices.delisted) warnings.push({ kind: 'delisted', model: model.id, asOf: kept.fetchedAt })
        else if (isStale) warnings.push({ kind: 'stale', model: model.id, asOf: kept.fetchedAt })
      }
      const failure = storage.priceFetch(teamId)?.failure
      if (anyStale && failure !== undefined) warnings.push({ kind: 'fetchFailed', reason: failure })
      return warnings
    },
  }
}

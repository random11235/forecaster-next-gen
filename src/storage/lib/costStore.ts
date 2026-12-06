import type { DatabaseSync } from 'node:sqlite'
import type {
  CostStorage,
  Effort,
  Harness,
  ModelRef,
  PricingPlan,
  StoredAgentSetup,
  StoredModelPrices,
  StoredPrice,
  StoredPriceFetch,
  StoredSubscription,
  StoredTokenRange,
  TokenKind,
} from '../../cost/costStorage.js'
import { isListOf, isNumber, isObject, isOneOf, isRecordOf, isString, optional, type ShapeCheck } from './storedJson.js'
import { isWebUsageRecords, sqliteUsageRecords, webUsageRecords, type WebUsageRecords } from './usageRecordsStore.js'
import { held, readKey, writeKey, type KeyValueStore } from './webStore.js'

/*
 * What cost/ keeps (`CostStorage`), behind sqliteStorage.ts and webStorage.ts: the team's agent setups, the one it costs
 * with, its models' prices, typed and fetched, its last fetch of them, and its usage records as last read (usageRecordsStore.ts). Each storage opens it only when asked (`costStore()`), so a build or launch without cost never does.
 */

/** Every value of a stored union, so a value read back that this version doesn't know is refused. */
const valuesOf = <T extends string>(values: Record<T, true>): T[] => Object.keys(values) as T[]
const HARNESSES = valuesOf<Harness>({ claudeCode: true, codex: true })
const EFFORTS = valuesOf<Effort>({ minimal: true, low: true, medium: true, high: true, xhigh: true, max: true })
const PLANS = valuesOf<PricingPlan>({ metered: true, subscription: true })

/** Each kind of token, by the column prefix the SQLite file keeps it under. */
const COLUMNS: Record<TokenKind, string> = { input: 'input', output: 'output', cacheWrite: 'cache_write', cacheRead: 'cache_read' }
const KINDS = Object.keys(COLUMNS) as TokenKind[]

const byKind = <T>(make: (kind: TokenKind) => T): Record<TokenKind, T> =>
  // Object.fromEntries can't know its keys are each kind once, so the cast says so
  Object.fromEntries(KINDS.map((kind) => [kind, make(kind)])) as Record<TokenKind, T>

/** A value read from `column` as one of `known`, or refused, naming the column. */
function known<T>(values: readonly T[], value: unknown, column: string): T {
  const found = values.find((each) => each === value)
  if (found === undefined) throw new Error(`${column} holds ${String(value)}, which this version of the Forecaster can't read.`)
  return found
}

const numberOrNone = (value: unknown): number | undefined => (value === null || value === undefined ? undefined : Number(value))
const textOrNone = (value: unknown): string | undefined => (value === null || value === undefined ? undefined : String(value))

/** A model with no price typed or fetched. */
const NO_PRICES: StoredModelPrices = {
  prices: byKind(() => ({ typed: undefined, typedAt: undefined, fetched: undefined })),
  fetchedAt: undefined,
  delisted: false,
}

/** `open`, called once, on the first call of the function it gives: each storage opens its one cost store only when asked. */
export function openedOnce(open: () => CostStorage): () => CostStorage {
  let opened: CostStorage | undefined
  return () => (opened ??= open())
}

/** A setup's usage as the SQLite file keeps it: each kind's low and high, NULL until typed. */
const endsOf = (usage: StoredAgentSetup['usage']): (number | null)[] => KINDS.flatMap((kind) => [usage[kind].low ?? null, usage[kind].high ?? null])

/** A setup's subscription as the SQLite file keeps it: seats, fee and its as-of date, NULL until typed. */
const subscriptionOf = ({ subscription: { seats, fee, feeAsOf } }: Omit<StoredAgentSetup, 'id'>): (number | string | null)[] => [
  seats ?? null,
  fee ?? null,
  feeAsOf ?? null,
]

/** The cost store in the SQLite file `db`: `agent_setups`, `model_prices`, `price_fetches`, `costed_setups` and `usage_record_reads` (step 23). */
export function sqliteCostStore(db: DatabaseSync): CostStorage {
  const usageColumns = KINDS.flatMap((kind) => [`${COLUMNS[kind]}_low`, `${COLUMNS[kind]}_high`])
  const priceColumns = KINDS.flatMap((kind) => [`${COLUMNS[kind]}_typed`, `${COLUMNS[kind]}_typed_at`, `${COLUMNS[kind]}_fetched`]).concat(
    'fetched_at',
    'delisted',
  )
  const insertSetup = db.prepare(`
    INSERT INTO agent_setups (team_id, id, harness, provider, model, effort, plan, ${usageColumns.join(', ')}, seats, fee, fee_as_of)
    VALUES (${Array(10 + usageColumns.length)
      .fill('?')
      .join(', ')})`)
  const selectSetups = db.prepare('SELECT * FROM agent_setups WHERE team_id = ? ORDER BY id')
  const nextNumber = db.prepare(`
    INSERT INTO agent_setup_numbers (team_id, last_id) VALUES (?, 1)
    ON CONFLICT (team_id) DO UPDATE SET last_id = last_id + 1 RETURNING last_id`)
  const updateSetup = db.prepare(`
    UPDATE agent_setups SET harness = ?, provider = ?, model = ?, effort = ?, plan = ?, ${usageColumns.map((column) => `${column} = ?`).join(', ')},
      seats = ?, fee = ?, fee_as_of = ?
    WHERE team_id = ? AND id = ?`)
  const deleteSetup = db.prepare('DELETE FROM agent_setups WHERE team_id = ? AND id = ?')
  const upsertPrices = db.prepare(`
    INSERT INTO model_prices (team_id, provider, model, ${priceColumns.join(', ')}) VALUES (?, ?, ?, ${priceColumns.map(() => '?').join(', ')})
    ON CONFLICT (team_id, provider, model) DO UPDATE SET ${priceColumns.map((column) => `${column} = excluded.${column}`).join(', ')}`)
  const selectPrices = db.prepare('SELECT * FROM model_prices WHERE team_id = ? AND provider = ? AND model = ?')
  const selectFetch = db.prepare('SELECT * FROM price_fetches WHERE team_id = ?')
  const upsertFetch = db.prepare(`
    INSERT INTO price_fetches (team_id, attempted_at, succeeded_at, failure) VALUES (?, ?, ?, ?)
    ON CONFLICT (team_id) DO UPDATE SET attempted_at = excluded.attempted_at, succeeded_at = excluded.succeeded_at, failure = excluded.failure`)
  const selectCosted = db.prepare('SELECT setup_id FROM costed_setups WHERE team_id = ?')
  const upsertCosted = db.prepare(
    'INSERT INTO costed_setups (team_id, setup_id) VALUES (?, ?) ON CONFLICT (team_id) DO UPDATE SET setup_id = excluded.setup_id',
  )
  const deleteCosted = db.prepare('DELETE FROM costed_setups WHERE team_id = ?')

  return {
    ...sqliteUsageRecords(db),
    agentSetups(teamId) {
      return selectSetups.all(teamId).map((row) => {
        const harness = known(HARNESSES, row.harness, 'agent_setups.harness')
        return {
          id: Number(row.id),
          harness,
          model: { provider: String(row.provider), id: String(row.model) },
          effort: known(EFFORTS, row.effort, 'agent_setups.effort'),
          plan: known(PLANS, row.plan, 'agent_setups.plan'),
          usage: byKind((kind) => ({ low: numberOrNone(row[`${COLUMNS[kind]}_low`]), high: numberOrNone(row[`${COLUMNS[kind]}_high`]) })),
          subscription: {
            seats: numberOrNone(row.seats),
            fee: numberOrNone(row.fee),
            feeAsOf: row.fee_as_of === null || row.fee_as_of === undefined ? undefined : String(row.fee_as_of),
          },
        }
      })
    },
    addAgentSetup(teamId, setup) {
      const id = Number(nextNumber.get(teamId)?.last_id)
      insertSetup.run(
        teamId,
        id,
        setup.harness,
        setup.model.provider,
        setup.model.id,
        setup.effort,
        setup.plan,
        ...endsOf(setup.usage),
        ...subscriptionOf(setup),
      )
      return { id, ...setup }
    },
    saveAgentSetup(teamId, setup) {
      const { id, harness, model, effort, plan, usage } = setup
      updateSetup.run(harness, model.provider, model.id, effort, plan, ...endsOf(usage), ...subscriptionOf(setup), teamId, id)
    },
    removeAgentSetup(teamId, id) {
      deleteSetup.run(teamId, id)
    },
    modelPrices(teamId, model) {
      const row = selectPrices.get(teamId, model.provider, model.id)
      if (!row) return structuredClone(NO_PRICES)
      return {
        prices: byKind((kind) => ({
          typed: numberOrNone(row[`${COLUMNS[kind]}_typed`]),
          typedAt: textOrNone(row[`${COLUMNS[kind]}_typed_at`]),
          fetched: numberOrNone(row[`${COLUMNS[kind]}_fetched`]),
        })),
        fetchedAt: textOrNone(row.fetched_at),
        delisted: Number(row.delisted) === 1,
      }
    },
    saveModelPrices(teamId, model, { prices, fetchedAt, delisted }) {
      const values = KINDS.flatMap((kind) => [prices[kind].typed ?? null, prices[kind].typedAt ?? null, prices[kind].fetched ?? null])
      upsertPrices.run(teamId, model.provider, model.id, ...values, fetchedAt ?? null, delisted ? 1 : 0)
    },
    priceFetch(teamId) {
      const row = selectFetch.get(teamId)
      if (!row) return undefined
      return { attemptedAt: String(row.attempted_at), succeededAt: textOrNone(row.succeeded_at), failure: textOrNone(row.failure) }
    },
    savePriceFetch(teamId, { attemptedAt, succeededAt, failure }) {
      upsertFetch.run(teamId, attemptedAt, succeededAt ?? null, failure ?? null)
    },
    costedSetup(teamId) {
      return numberOrNone(selectCosted.get(teamId)?.setup_id)
    },
    saveCostedSetup(teamId, id) {
      if (id === undefined) deleteCosted.run(teamId)
      else upsertCosted.run(teamId, id)
    },
  }
}

/** Where the web build keeps cost in the browser's storage, apart from the rest, as the ledger is. */
const KEY = 'forecaster-cost'

/** Each team's setups and its models' prices, by team ID; JSON drops a range's end, a subscription's field or a price not typed. */
interface StoredCost {
  agentSetups: Record<string, StoredAgentSetup[]>
  /** The last number each team gave a setup, so none is given twice. */
  lastSetupIds: Record<string, number>
  modelPrices: Record<string, (ModelRef & { prices: Record<TokenKind, Partial<StoredPrice>>; fetchedAt?: string; delisted?: boolean })[]>
  /** Each team's last fetch of prices; JSON drops a field not set. */
  priceFetches?: Record<string, Partial<StoredPriceFetch> & { attemptedAt: string }>
  /** The setup each team costs its forecast with; none for a team that costs with none. */
  costedSetups?: Record<string, number>
  /** Each team's usage records as last read; none for a team that hasn't read any. */
  usageRecords?: Record<string, WebUsageRecords>
}

const isModelRef = (value: unknown): value is ModelRef => isObject(value) && isString(value.provider) && isString(value.id)
const isRange = (value: unknown): value is Partial<StoredTokenRange> => isObject(value) && optional(isNumber)(value.low) && optional(isNumber)(value.high)
const isSubscription = (value: unknown): value is Partial<StoredSubscription> =>
  isObject(value) && optional(isNumber)(value.seats) && optional(isNumber)(value.fee) && optional(isString)(value.feeAsOf)
const isAgentSetup = (value: unknown): value is StoredAgentSetup =>
  isObject(value) &&
  isNumber(value.id) &&
  isOneOf(HARNESSES)(value.harness) &&
  isModelRef(value.model) &&
  isOneOf(EFFORTS)(value.effort) &&
  isOneOf(PLANS)(value.plan) &&
  isObject(value.usage) &&
  isSubscription(value.subscription) &&
  KINDS.every((kind) => isRange((value.usage as Record<string, unknown>)[kind]))
const isPrice = (value: unknown): value is Partial<StoredPrice> =>
  isObject(value) && optional(isNumber)(value.typed) && optional(isString)(value.typedAt) && optional(isNumber)(value.fetched)
const isModelPrices = (value: unknown): value is StoredCost['modelPrices'][string][number] =>
  isObject(value) &&
  isModelRef(value) &&
  optional(isString)(value.fetchedAt) &&
  optional((each: unknown) => typeof each === 'boolean')(value.delisted) &&
  isObject(value.prices) &&
  KINDS.every((kind) => isPrice((value.prices as Record<string, unknown>)[kind]))
const isPriceFetch = (value: unknown): value is NonNullable<StoredCost['priceFetches']>[string] =>
  isObject(value) && isString(value.attemptedAt) && optional(isString)(value.succeededAt) && optional(isString)(value.failure)
const isStoredCost: ShapeCheck<Partial<StoredCost>> = (value): value is Partial<StoredCost> =>
  isObject(value) &&
  optional(isRecordOf(isListOf(isAgentSetup)))(value.agentSetups) &&
  optional(isRecordOf(isNumber))(value.lastSetupIds) &&
  optional(isRecordOf(isListOf(isModelPrices)))(value.modelPrices) &&
  optional(isRecordOf(isNumber))(value.costedSetups) &&
  optional(isRecordOf(isPriceFetch))(value.priceFetches) &&
  optional(isRecordOf(isWebUsageRecords))(value.usageRecords)

/**
 * The cost store in the browser's `store`, as the rest of the web build's storage keeps its own: read once as it opens,
 * written back whole on each save, refusing every call on data this version can't read.
 */
export function webCostStore(store: KeyValueStore | undefined): CostStorage {
  const kept = readKey<StoredCost>(store, KEY, isStoredCost, { empty: { agentSetups: {}, lastSetupIds: {}, modelPrices: {} } })
  const stored = (): StoredCost => held(kept)
  const write = (): void => writeKey(store, KEY, JSON.stringify(stored()))
  const sameModel = (model: ModelRef) => (each: ModelRef) => each.provider === model.provider && each.id === model.id

  return {
    ...webUsageRecords(() => (stored().usageRecords ??= {}), write),
    agentSetups(teamId) {
      // JSON drops a range's end not typed, so it reads back undefined
      return (stored().agentSetups[teamId] ?? []).map((setup) => ({
        ...structuredClone(setup),
        usage: byKind((kind) => ({ low: setup.usage[kind].low ?? undefined, high: setup.usage[kind].high ?? undefined })),
        subscription: {
          seats: setup.subscription.seats ?? undefined,
          fee: setup.subscription.fee ?? undefined,
          feeAsOf: setup.subscription.feeAsOf ?? undefined,
        },
      }))
    },
    addAgentSetup(teamId, setup) {
      const data = stored()
      const added = { id: (data.lastSetupIds[teamId] ?? 0) + 1, ...structuredClone(setup) }
      data.lastSetupIds[teamId] = added.id
      data.agentSetups[teamId] = [...(data.agentSetups[teamId] ?? []), added]
      write()
      return structuredClone(added)
    },
    saveAgentSetup(teamId, setup) {
      const setups = stored().agentSetups[teamId] ?? []
      stored().agentSetups[teamId] = setups.map((each) => (each.id === setup.id ? structuredClone(setup) : each))
      write()
    },
    removeAgentSetup(teamId, id) {
      stored().agentSetups[teamId] = (stored().agentSetups[teamId] ?? []).filter((setup) => setup.id !== id)
      write()
    },
    modelPrices(teamId, model) {
      const kept = (stored().modelPrices[teamId] ?? []).find(sameModel(model))
      if (!kept) return structuredClone(NO_PRICES)
      return {
        prices: byKind((kind) => ({
          typed: kept.prices[kind].typed ?? undefined,
          typedAt: kept.prices[kind].typedAt ?? undefined,
          fetched: kept.prices[kind].fetched ?? undefined,
        })),
        fetchedAt: kept.fetchedAt ?? undefined,
        delisted: kept.delisted === true,
      }
    },
    saveModelPrices(teamId, model, { prices, fetchedAt, delisted }) {
      const others = (stored().modelPrices[teamId] ?? []).filter((each) => !sameModel(model)(each))
      const kept = {
        provider: model.provider,
        id: model.id,
        prices: structuredClone(prices),
        ...(fetchedAt !== undefined && { fetchedAt }),
        ...(delisted && { delisted }),
      }
      stored().modelPrices[teamId] = [...others, kept]
      write()
    },
    priceFetch(teamId) {
      const kept = stored().priceFetches?.[teamId]
      if (!kept) return undefined
      return { attemptedAt: kept.attemptedAt, succeededAt: kept.succeededAt ?? undefined, failure: kept.failure ?? undefined }
    },
    savePriceFetch(teamId, fetch) {
      stored().priceFetches = { ...stored().priceFetches, [teamId]: { ...fetch } }
      write()
    },
    costedSetup(teamId) {
      return stored().costedSetups?.[teamId]
    },
    saveCostedSetup(teamId, id) {
      const { [teamId]: _, ...others } = stored().costedSetups ?? {}
      stored().costedSetups = id === undefined ? others : { ...others, [teamId]: id }
      write()
    },
  }
}

import type {
  AddSetupForm,
  AgentSetupForm,
  AgentSetupsOpening,
  AgentSetupsView,
  CostContext,
  CostEdit,
  CostSubmitted,
  SetupNeed,
} from '../../forecast/costingPort.js'
import type { CostStorage, ModelPrices, ModelRef, StoredAgentSetup } from '../costStorage.js'
import { effortOf, either, HARNESSES, isHarness } from './harnesses.js'
import type { PriceBook } from './priceBook.js'
import { planSaid, readPlan, subscriptionForm, wholeSubscription } from './plans.js'
import { byKind, pricesWhole, readPrices, readUsage, shown, TOKEN_KINDS, usageWhole } from './typed.js'
import { readRecords, recordsShown } from './usageRecords.js'
import { measuredInUse, measuredShown, measuredTickets, type TicketTokens } from './measuredUsage.js'
import type { CostSettings } from './settings.js'

/** The most agent setups a team can have. */
export const MAX_SETUPS = 20

/** What a view shows again, as typed, when a change was refused. */
type ShownAgain =
  | { adding: AddSetupForm }
  | { form: Pick<AgentSetupForm, 'id' | 'refused'> & Partial<Pick<AgentSetupForm, 'usage' | 'usageSource' | 'prices' | 'plan' | 'subscription'>> }

/** Where the Agent setups screen's setups, prices and records are kept, the clock, the UTC instant now, records are read by, and cost/'s settings. */
export interface Kept {
  storage: CostStorage
  book: PriceBook
  now: () => string
  settings: CostSettings
}

/** The setup's measured tickets, as the records last read give them: the newest finished, up to the most used. */
export const measuredOf = ({ storage, settings }: Kept, teamId: string, setup: StoredAgentSetup): TicketTokens[] =>
  measuredTickets(storage.usageRecords(teamId), setup, settings.measuredUsage.tickets)

/** The Agent setups screen: the team's setups, the one `opening` asks for open, or the first; or Add a setup's form. */
export function agentSetupsView(kept: Kept, context: CostContext, opening: AgentSetupsOpening = {}, again?: ShownAgain): AgentSetupsView {
  const { storage, book, settings } = kept
  const { teamId } = context
  const setups = storage.agentSetups(teamId)
  // the records read once, each setup's measured tickets drawn from them as asked for
  const usageRecords = storage.usageRecords(teamId)
  const measured = (setup: StoredAgentSetup) => measuredTickets(usageRecords, setup, settings.measuredUsage.tickets)
  const inUse = (setup: StoredAgentSetup) => measuredInUse(setup, measured(setup), settings)
  const harnesses = Object.entries(HARNESSES).map(([harness, { name, efforts }]) => ({ harness, name, efforts }))
  const addingAgain = again && 'adding' in again ? again.adding : undefined
  const picked = addingAgain || opening.adding ? undefined : (setups.find(({ id }) => id === opening.setup) ?? setups[0])
  const needs = (setup: StoredAgentSetup): SetupNeed[] => needsOf(setup, book.inUse(teamId, setup.model), inUse(setup) !== undefined)
  const costed = storage.costedSetup(teamId)
  const rows = setups.map((setup) => ({
    id: setup.id,
    name: nameOf(setup),
    plan: planSaid(setup),
    usageTyped: usageWhole(setup.usage),
    usageSource: inUse(setup) ? ('measured' as const) : ('typed' as const),
    picked: setup === picked,
    costed: setup.id === costed,
    needs: needs(setup),
  }))
  const lastFetch = book.lastFetch(teamId)
  const records = recordsShown(storage, context, setups)
  const view: AgentSetupsView = {
    setups: rows,
    harnesses,
    catalogue: book.catalogue(),
    ...(lastFetch && { priceFetch: lastFetch }),
    ...(records && { records }),
  }
  if (!picked) return { ...view, adding: addingAgain ?? { harness: '', effort: '', provider: '', model: '' } }
  const { prices } = storage.modelPrices(teamId, picked.model)
  const form: AgentSetupForm = {
    id: picked.id,
    name: nameOf(picked),
    harness: HARNESSES[picked.harness].name,
    model: picked.model,
    effort: picked.effort,
    plan: picked.plan,
    subscription: subscriptionForm(picked),
    usage: byKind((kind) => ({ low: shown(picked.usage[kind].low), high: shown(picked.usage[kind].high) })),
    usageSource: picked.usageSource,
    // the browser build reads no tracker, so offers no Measured
    ...(context.readMarked && { measured: measuredShown(picked, measured(picked), settings) }),
    prices: byKind((kind) => shown(prices[kind].typed)),
    pricesShown: book.shown(teamId, picked.model),
    sharingPrices: setups.filter((other) => other !== picked && sameModel(other.model, picked.model)).map(nameOf),
    costed: picked.id === costed,
    needs: needs(picked),
  }
  const formAgain = again && 'form' in again && again.form.id === picked.id ? again.form : undefined
  return { ...view, form: { ...form, ...formAgain } }
}

/** A change on the Agent setups screen, saved, the held catalogue's prices saved for any model it brings in; or refused with the screen as typed. */
export async function submitCostEdit(kept: Kept, context: CostContext, edit: CostEdit): Promise<CostSubmitted> {
  const submitted = await saved(kept, context, edit)
  if (submitted.saved) kept.book.record(context.teamId)
  return submitted
}

async function saved(kept: Kept, context: CostContext, edit: CostEdit): Promise<CostSubmitted> {
  const { storage, book } = kept
  const { teamId } = context
  // shown again at the setup refused, or adding
  const refused = (again: ShownAgain): CostSubmitted => {
    const opening = 'form' in again ? { setup: again.form.id } : { adding: true }
    return { saved: false, view: agentSetupsView(kept, context, opening, again) }
  }
  const setups = storage.agentSetups(teamId)
  switch (edit.kind) {
    case 'addSetup': {
      const added = addedSetup(setups, edit, book.catalogue())
      if (!added.ok)
        return refused({
          adding: {
            harness: edit.harness,
            effort: edit.effort,
            provider: edit.provider,
            model: edit.model,
            ...(edit.pick !== undefined && { pick: edit.pick }),
            ...(edit.plan !== undefined && { plan: edit.plan }),
            error: added.error,
          },
        })
      return { saved: true, opening: { setup: storage.addAgentSetup(teamId, added.setup).id } }
    }
    case 'setUsage': {
      const setup = setups.find(({ id }) => id === edit.setup)
      if (!setup) return { saved: true, opening: {} }
      const read = readUsage(edit.usage)
      if (!read.ok) return refused({ form: { id: setup.id, usage: edit.usage, refused: { section: 'usage', error: read.error } } })
      storage.saveAgentSetup(teamId, { ...setup, usage: read.usage })
      return { saved: true, opening: { setup: setup.id } }
    }
    case 'setUsageSource': {
      const setup = setups.find(({ id }) => id === edit.setup)
      if (!setup) return { saved: true, opening: {} }
      const source = edit.source
      if (source !== 'typed' && source !== 'measured')
        return refused({ form: { id: setup.id, refused: { section: 'usage', error: 'Pick where usage comes from: typed or measured.' } } })
      if (source === 'measured') {
        const { offeredFrom } = kept.settings.measuredUsage
        const tickets = context.readMarked ? measuredOf(kept, teamId, setup).length : 0
        if (!context.readMarked || tickets < offeredFrom)
          return refused({
            form: {
              id: setup.id,
              refused: {
                section: 'usage',
                error: `Measured is offered once ${offeredFrom} of the setup’s tickets are measured: ${tickets} of ${offeredFrom} are.`,
              },
            },
          })
      }
      storage.saveAgentSetup(teamId, { ...setup, usageSource: source })
      return { saved: true, opening: { setup: setup.id } }
    }
    case 'setPrices': {
      const setup = setups.find(({ id }) => id === edit.setup)
      if (!setup) return { saved: true, opening: {} }
      const read = readPrices(edit.prices)
      if (!read.ok) return refused({ form: { id: setup.id, prices: edit.prices, refused: { section: 'prices', error: read.error } } })
      book.type(teamId, setup.model, read.prices)
      return { saved: true, opening: { setup: setup.id } }
    }
    case 'followModelsDev': {
      const setup = setups.find(({ id }) => id === edit.setup)
      if (!setup || !(edit.tokenKind in TOKEN_KINDS)) return { saved: true, opening: setup ? { setup: setup.id } : {} }
      book.follow(teamId, setup.model, edit.tokenKind)
      return { saved: true, opening: { setup: setup.id } }
    }
    case 'fetchPrices':
      await book.fetch(teamId)
      return { saved: true, opening: openingAt(setups, edit.setup) }
    case 'readRecords':
      await readRecords(storage, context, kept.now())
      return { saved: true, opening: openingAt(setups, edit.setup) }
    case 'setPlan': {
      const setup = setups.find(({ id }) => id === edit.setup)
      if (!setup) return { saved: true, opening: {} }
      const again = (error: string) => {
        const { planPage: _, ...form } = subscriptionForm(setup)
        // the plan as typed; a plan that isn't one shows the plan saved
        const typedPlan = edit.plan === 'metered' || edit.plan === 'subscription' ? edit.plan : setup.plan
        const subscription = typedPlan === 'subscription' ? { ...form, seats: edit.seats, fee: edit.fee, feeAsOf: edit.feeAsOf } : form
        return refused({
          form: { id: setup.id, plan: typedPlan, subscription: { ...subscriptionForm(setup), ...subscription }, refused: { section: 'plan', error } },
        })
      }
      const read = readPlan(edit, setup, context.today)
      if (!read.ok) return again(read.error)
      const changed: StoredAgentSetup = { ...setup, plan: read.plan, subscription: read.subscription }
      const repeated = repeatOf(setups, changed)
      if (repeated) return again(`${nameOf(repeated)} on ${planOf(repeated)} is already a setup.`)
      storage.saveAgentSetup(teamId, changed)
      return { saved: true, opening: { setup: setup.id } }
    }
    case 'removeSetup':
      storage.removeAgentSetup(teamId, edit.setup)
      // removing the costed setup leaves none costed: the forecast never switches to another quietly
      if (storage.costedSetup(teamId) === edit.setup) storage.saveCostedSetup(teamId, undefined)
      return { saved: true, opening: {} }
    case 'costWith': {
      if (!setups.some(({ id }) => id === edit.setup)) return { saved: true, opening: {} }
      storage.saveCostedSetup(teamId, edit.setup)
      return { saved: true, opening: { setup: edit.setup } }
    }
    case 'stopCosting':
      if (storage.costedSetup(teamId) === edit.setup) storage.saveCostedSetup(teamId, undefined)
      return { saved: true, opening: { setup: edit.setup } }
  }
}

/** The screen opened at `setup`, after an edit of no one setup's own: at it while the team has it, else as it opens. */
const openingAt = (setups: readonly StoredAgentSetup[], setup: number | undefined): AgentSetupsOpening =>
  setup !== undefined && setups.some(({ id }) => id === setup) ? { setup } : {}

/** The setup Add a setup's form adds, which storage numbers; or why it can't. */
function addedSetup(
  setups: readonly StoredAgentSetup[],
  typed: Extract<CostEdit, { kind: 'addSetup' }>,
  catalogue: readonly ModelRef[],
): { ok: true; setup: Omit<StoredAgentSetup, 'id'> } | { ok: false; error: string } {
  if (setups.length >= MAX_SETUPS) return { ok: false, error: `The team has ${MAX_SETUPS} agent setups, the most it can have: remove one to add another.` }
  const harness = typed.harness
  if (!isHarness(harness)) return { ok: false, error: `Pick the harness: ${either(Object.values(HARNESSES).map(({ name }) => name))}.` }
  const effort = effortOf(harness, typed.effort)
  const { name, efforts } = HARNESSES[harness]
  if (!effort) return { ok: false, error: `${name}’s effort is one of ${either(efforts)}.` }
  // a pick the catalogue doesn't list, as typed in the picker's field, is no pick
  const picked = pickedModel(typed.pick)
  const listed = picked && catalogue.some((model) => sameModel(model, picked)) ? picked : undefined
  const model = listed ?? { provider: typed.provider.trim(), id: typed.model.trim() }
  if (model.provider === '' || model.id === '') {
    // part of a name, typed in the picker to find the model, but none of the models it found picked
    const typedInPicker = (typed.pick ?? '').trim() !== ''
    const error = typedInPicker
      ? 'Pick the model from the list its name finds, or add it by its provider and id.'
      : 'Type the model’s provider and id, such as anthropic and claude-opus-5-5.'
    return { ok: false, error }
  }
  const plan = typed.plan === undefined || typed.plan === '' ? 'metered' : typed.plan
  if (plan !== 'metered' && plan !== 'subscription') return { ok: false, error: 'Pick the plan: metered or subscription.' }
  const blank = { low: undefined, high: undefined }
  const setup: Omit<StoredAgentSetup, 'id'> = {
    harness,
    model,
    effort,
    plan,
    usage: { input: blank, output: blank, cacheWrite: blank, cacheRead: blank },
    usageSource: 'typed',
    subscription: { seats: undefined, fee: undefined, feeAsOf: undefined },
  }
  const repeated = repeatOf(setups, setup)
  if (repeated) return { ok: false, error: `${nameOf(repeated)} on ${planOf(repeated)} is already a setup.` }
  return { ok: true, setup }
}

/** The model picked from the catalogue, as the picker posts it, `provider/id`: the provider's id holds no slash, a model's may. */
function pickedModel(pick: string | undefined): ModelRef | undefined {
  const slash = pick?.indexOf('/') ?? -1
  if (pick === undefined || slash <= 0 || slash === pick.length - 1) return undefined
  return { provider: pick.slice(0, slash), id: pick.slice(slash + 1) }
}

/** Another of `setups` on the same harness, model, effort and plan as `setup`: two setups may differ only in their plan. */
const repeatOf = (setups: readonly StoredAgentSetup[], setup: Omit<StoredAgentSetup, 'id'> & { id?: number }): StoredAgentSetup | undefined =>
  setups.find(
    (other) =>
      other.id !== setup.id &&
      other.harness === setup.harness &&
      other.effort === setup.effort &&
      other.plan === setup.plan &&
      sameModel(other.model, setup.model),
  )

/** A plan, as a refusal names it. */
const planOf = ({ plan }: StoredAgentSetup): string => (plan === 'metered' ? 'the metered plan' : 'a subscription')

/**
 * What a setup needs before it can be costed: metered, usage per ticket, measured (`measured`) or all four typed ranges
 * whole, and its model's four prices; a subscription, its seats and fee.
 */
export const needsOf = (setup: StoredAgentSetup, prices: ModelPrices, measured: boolean): SetupNeed[] =>
  setup.plan === 'subscription'
    ? wholeSubscription(setup.subscription)
      ? []
      : ['seatsAndFee']
    : [...(measured || usageWhole(setup.usage) ? [] : (['usage'] as const)), ...(pricesWhole(prices) ? [] : (['prices'] as const))]

/** A setup's name: harness · model · effort. */
export const nameOf = ({ harness, model, effort }: Omit<StoredAgentSetup, 'id'>): string => `${HARNESSES[harness].name} · ${model.id} · ${effort}`

export const sameModel = (a: ModelRef, b: ModelRef): boolean => a.provider === b.provider && a.id === b.id

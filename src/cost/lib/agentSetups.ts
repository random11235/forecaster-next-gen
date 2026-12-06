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
import { byKind, pricesWhole, readPrices, readUsage, shown, usageWhole } from './typed.js'

/** The most agent setups a team can have. */
export const MAX_SETUPS = 20

/** What a view shows again, as typed, when a change was refused. */
type ShownAgain = { adding: AddSetupForm } | { form: Pick<AgentSetupForm, 'id' | 'refused'> & Partial<Pick<AgentSetupForm, 'usage' | 'prices'>> }

/** The Agent setups screen: the team's setups, the one `opening` asks for open, or the first; or Add a setup's form. */
export function agentSetupsView(storage: CostStorage, { teamId }: CostContext, opening: AgentSetupsOpening = {}, again?: ShownAgain): AgentSetupsView {
  const setups = storage.agentSetups(teamId)
  const harnesses = Object.entries(HARNESSES).map(([harness, { name, efforts }]) => ({ harness, name, efforts }))
  const addingAgain = again && 'adding' in again ? again.adding : undefined
  const picked = addingAgain || opening.adding ? undefined : (setups.find(({ id }) => id === opening.setup) ?? setups[0])
  const needs = (setup: StoredAgentSetup): SetupNeed[] => needsOf(setup, storage.modelPrices(teamId, setup.model))
  const costed = storage.costedSetup(teamId)
  const rows = setups.map((setup) => ({
    id: setup.id,
    name: nameOf(setup),
    plan: setup.plan,
    picked: setup === picked,
    costed: setup.id === costed,
    needs: needs(setup),
  }))
  const view: AgentSetupsView = { setups: rows, harnesses }
  if (!picked) return { ...view, adding: addingAgain ?? { harness: '', effort: '', provider: '', model: '' } }
  const prices = storage.modelPrices(teamId, picked.model)
  const form: AgentSetupForm = {
    id: picked.id,
    name: nameOf(picked),
    harness: HARNESSES[picked.harness].name,
    model: picked.model,
    effort: picked.effort,
    plan: picked.plan,
    usage: byKind((kind) => ({ low: shown(picked.usage[kind].low), high: shown(picked.usage[kind].high) })),
    prices: byKind((kind) => shown(prices[kind])),
    sharingPrices: setups.filter((other) => other !== picked && sameModel(other.model, picked.model)).map(nameOf),
    costed: picked.id === costed,
    needs: needs(picked),
  }
  const formAgain = again && 'form' in again && again.form.id === picked.id ? again.form : undefined
  return { ...view, form: { ...form, ...formAgain } }
}

/** A change on the Agent setups screen, saved, or refused with the screen as typed. */
export function submitCostEdit(storage: CostStorage, context: CostContext, edit: CostEdit): CostSubmitted {
  const { teamId } = context
  // shown again at the setup refused, or adding
  const refused = (again: ShownAgain): CostSubmitted => {
    const opening = 'form' in again ? { setup: again.form.id } : { adding: true }
    return { saved: false, view: agentSetupsView(storage, context, opening, again) }
  }
  const setups = storage.agentSetups(teamId)
  switch (edit.kind) {
    case 'addSetup': {
      const added = addedSetup(setups, edit)
      if (!added.ok) return refused({ adding: { harness: edit.harness, effort: edit.effort, provider: edit.provider, model: edit.model, error: added.error } })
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
    case 'setPrices': {
      const setup = setups.find(({ id }) => id === edit.setup)
      if (!setup) return { saved: true, opening: {} }
      const read = readPrices(edit.prices)
      if (!read.ok) return refused({ form: { id: setup.id, prices: edit.prices, refused: { section: 'prices', error: read.error } } })
      storage.saveModelPrices(teamId, setup.model, read.prices)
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

/** The setup Add a setup's form adds, which storage numbers; or why it can't. */
function addedSetup(
  setups: readonly StoredAgentSetup[],
  typed: Extract<CostEdit, { kind: 'addSetup' }>,
): { ok: true; setup: Omit<StoredAgentSetup, 'id'> } | { ok: false; error: string } {
  if (setups.length >= MAX_SETUPS) return { ok: false, error: `The team has ${MAX_SETUPS} agent setups, the most it can have: remove one to add another.` }
  const harness = typed.harness
  if (!isHarness(harness)) return { ok: false, error: `Pick the harness: ${either(Object.values(HARNESSES).map(({ name }) => name))}.` }
  const effort = effortOf(harness, typed.effort)
  const { name, efforts } = HARNESSES[harness]
  if (!effort) return { ok: false, error: `${name}’s effort is one of ${either(efforts)}.` }
  const model = { provider: typed.provider.trim(), id: typed.model.trim() }
  if (model.provider === '' || model.id === '') return { ok: false, error: 'Type the model’s provider and id, such as anthropic and claude-opus-5-5.' }
  const blank = { low: undefined, high: undefined }
  const setup: Omit<StoredAgentSetup, 'id'> = {
    harness,
    model,
    effort,
    plan: 'metered',
    usage: { input: blank, output: blank, cacheWrite: blank, cacheRead: blank },
  }
  const repeated = setups.find((other) => other.harness === harness && other.effort === effort && other.plan === setup.plan && sameModel(other.model, model))
  if (repeated) return { ok: false, error: `${nameOf(repeated)} is already a setup.` }
  return { ok: true, setup }
}

/** What a setup needs before it can be costed: all four usage ranges whole, and its model's four prices. */
export const needsOf = (setup: StoredAgentSetup, prices: ModelPrices): SetupNeed[] => [
  ...(usageWhole(setup.usage) ? [] : (['usage'] as const)),
  ...(pricesWhole(prices) ? [] : (['prices'] as const)),
]

/** A setup's name: harness · model · effort. */
export const nameOf = ({ harness, model, effort }: Omit<StoredAgentSetup, 'id'>): string => `${HARNESSES[harness].name} · ${model.id} · ${effort}`

export const sameModel = (a: ModelRef, b: ModelRef): boolean => a.provider === b.provider && a.id === b.id

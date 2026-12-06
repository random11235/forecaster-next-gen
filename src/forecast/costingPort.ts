// The port the rest of the app reaches costing through (Seam D, docs/design/cost.md): types only, in forecast/'s terms,
// so forecast/ never imports cost/. cost/'s `Costing` implements it, and app/'s wiring alone builds one and hands it to
// `openForecasting`. A build or a launch without cost hands none, and the handle offers no cost at all.

/** What each call of the costing is made with, which the team's handle adds: the team, and today, the EM's date. */
export interface CostContext {
  /** The team whose setups and prices are meant. */
  teamId: string
  /** Today, as `YYYY-MM-DD`, in the EM's time zone. */
  today: string
}

/** The four kinds of token a model bills, each at its own price. */
export type TokenKind = 'input' | 'output' | 'cacheWrite' | 'cacheRead'

/** What a setup needs before it can be costed: usage per ticket, all four ranges; or, metered, its model's four prices. */
export type SetupNeed = 'usage' | 'prices'

/** How the Agent setups screen opens: at the form of the setup `setup`, the first unless given; or adding one (`adding`). */
export interface AgentSetupsOpening {
  setup?: number
  adding?: boolean
}

/** One of the team's agent setups, as the list names it: harness · model · effort, its plan, and what it needs. */
export interface AgentSetupRow {
  id: number
  name: string
  /** The pricing plan, as the list says it: `metered`. */
  plan: string
  /** Whether its form is the one shown. */
  picked: boolean
  needs: readonly SetupNeed[]
}

/** A harness the EM can pick, by its value and name, with its own effort levels. */
export interface HarnessChoice {
  harness: string
  name: string
  efforts: readonly string[]
}

/** A usage range as its fields show it: as saved, or as typed when refused; blank where nothing is typed. */
export interface TypedTokenRange {
  low: string
  high: string
}

/** The picked setup's form, its fields as saved, or as typed where a change to them was refused, saying why. */
export interface AgentSetupForm {
  id: number
  name: string
  harness: string
  model: { provider: string; id: string }
  effort: string
  plan: string
  /** Usage per ticket, a range per kind of token. */
  usage: Record<TokenKind, TypedTokenRange>
  /** The model's price per million tokens of each kind, in US dollars, shared by every setup on the model. */
  prices: Record<TokenKind, string>
  /** The other setups on the same model, which share its prices, by name. */
  sharingPrices: readonly string[]
  needs: readonly SetupNeed[]
  refused?: { section: 'usage' | 'prices'; error: string }
}

/** Add a setup's form, as typed when refused, saying why. */
export interface AddSetupForm {
  harness: string
  effort: string
  provider: string
  model: string
  error?: string
}

/**
 * The Agent setups screen, whole: the team's setups, the picked one's form, and Add a setup's form while adding, or
 * with no setups yet.
 */
export interface AgentSetupsView {
  setups: readonly AgentSetupRow[]
  form?: AgentSetupForm
  adding?: AddSetupForm
  harnesses: readonly HarnessChoice[]
}

/**
 * A change on the Agent setups screen, as typed: a setup added by its harness, effort and model (provider and id); its
 * usage per ticket, its four ranges; its model's four prices; or the setup removed.
 */
export type CostEdit =
  | { kind: 'addSetup'; harness: string; effort: string; provider: string; model: string }
  | { kind: 'setUsage'; setup: number; usage: Record<TokenKind, TypedTokenRange> }
  | { kind: 'setPrices'; setup: number; prices: Record<TokenKind, string> }
  | { kind: 'removeSetup'; setup: number }

/** A cost edit saved, and how the Agent setups screen opens next; or refused, with that screen to show again, as typed. */
export type CostSubmitted = { saved: true; opening: AgentSetupsOpening } | { saved: false; view: AgentSetupsView }

/** What the team's handle asks of a costing: each a call passed on to it, with the context added. */
export interface CostingPort {
  /** The Agent setups screen, as `opening` asks. */
  agentSetupsView(context: CostContext, opening?: AgentSetupsOpening): Promise<AgentSetupsView>
  /** A change on the Agent setups screen, saved as it is made, or refused. */
  submit(context: CostContext, edit: CostEdit): Promise<CostSubmitted>
}

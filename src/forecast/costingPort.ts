// The port the rest of the app reaches costing through (Seam D, docs/design/cost.md): types only, in forecast/'s terms,
// so forecast/ never imports cost/. cost/'s `Costing` implements it, and app/'s wiring alone builds one and hands it to
// `openForecasting`. A build or a launch without cost hands none, and the handle offers no cost at all.

/** What each call of the costing is made with, which the team's handle adds: today, the EM's date. */
export interface CostContext {
  /** Today, as `YYYY-MM-DD`, in the EM's time zone. */
  today: string
}

/** One of the team's agent setups, as the Agent setups screen lists it: harness · model · effort. */
export interface AgentSetupRow {
  name: string
}

/** The Agent setups screen, whole: the team's setups, none until the EM adds one. */
export interface AgentSetupsView {
  setups: readonly AgentSetupRow[]
}

/** What the team's handle asks of a costing: each a call passed on to it, with the context added. */
export interface CostingPort {
  /** The Agent setups screen. */
  agentSetupsView(context: CostContext): Promise<AgentSetupsView>
}

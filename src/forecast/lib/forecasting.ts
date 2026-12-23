import type { ChoiceKind } from '../../model/choice.js'
import type { ForecastLog } from '../../ledger/ledger.js'
import type { AgentSetupsOpening, AgentSetupsView, CostEdit, CostingPort, RecordingUsageView } from '../costingPort.js'
import { openCandidates, type CandidateOpening } from './candidates.js'
import { rerunForecast, type Rerun } from './forecastLedger.js'
import { howItWorksView, type HowItWorksView } from './howItWorksView.js'
import { inputsScreen, STEP_QUERIES, type InputsOpening, type InputsScreen, type QuerySetupStep } from './inputsScreenView.js'
import { milestoneForecastView, type CapacityShown, type MilestoneForecastView } from './milestoneForecastView.js'
import type { ChoiceList } from './queryStep.js'
import { searchedChoiceList } from './searchedChoiceList.js'
import { submit, type Edit, type Outcome, type SubmitOpening } from './submit.js'
import { connected, openTeamCalls, type ForecastingOptions, type TeamCall } from './teamCall.js'
import { costContext } from './usageRecordsRead.js'
import type { FigureHistory, FigureSet, FiguresShown } from '../figureSet.js'
import { figureHistory } from './figureHistory.js'
import { figureSet, figureSetOf } from './figureSet.js'

export type { Clock, ForecastingOptions } from './teamCall.js'
export type { CapacityShown } from './milestoneForecastView.js'
export type { InputsOpening, InputsScreen, QuerySetupStep } from './inputsScreenView.js'
export type { Edit, Outcome, Place, SubmitOpening } from './submit.js'

/**
 * Seam B: the team's handle, each screen's view, whole, and one submit for every form, on today, the clock's date in
 * the EM's time zone. The steps and their submits need what the local server build connects with (`connects`):
 * without it, the views have none, and a submit of one is refused by throwing, as the browser build never sends one.
 */
export interface Forecasting {
  /** Whether it connects a tracker: the local server build, which alone has the setup steps. */
  readonly connects: boolean
  /** Whether it costs: a costing was handed in, as either build does unless built or launched without cost. */
  readonly costs: boolean
  milestoneForecastView(shown?: CapacityShown): Promise<MilestoneForecastView>
  howItWorksView(): Promise<HowItWorksView>
  /** The Inputs screen, whole, as its URL asks; only the query step shown is built. */
  inputsScreen(opening?: InputsOpening): Promise<InputsScreen>
  /** A form saved, and where next; refused, with the whole screen to show again; or asking to confirm a clear. */
  submit(edit: Edit, opening?: SubmitOpening): Promise<Outcome>
  /** One kind of the query step `step`'s choices, searched in the tracker for `find`, as the step's script asks. */
  searchedChoiceList(kind: ChoiceKind, find: string, step: QuerySetupStep): Promise<ChoiceList | undefined>
  openCandidates(): Promise<CandidateOpening>
  /** The Agent setups screen, the costing's own, as `opening` asks, passed on with the team and today; without a costing, refused by throwing. */
  agentSetupsView(opening?: AgentSetupsOpening): Promise<AgentSetupsView>
  /** The Recording usage page, the costing's own, passed on; without a costing, refused by throwing. */
  recordingUsageView(): Promise<RecordingUsageView>
  /** A logged forecast re-run from its case alone, to check it gives the result the EM was shown; or why it isn't. */
  rerunForecast(log: ForecastLog): Promise<Rerun>
  /** The figure set the export gives out, from the forecast the Milestone forecast view is built from; none without a forecast. */
  figureSet(): Promise<FigureSet | undefined>
  /**
   * The forecast ledger's history the export gives out: a figure set per logged forecast this version reads, oldest
   * first, and how many it left out. It reads the ledger as it stands, logging nothing: call it after `figureSet`, which
   * logs the forecast shown, for the history to hold it.
   */
  figureHistory(): Promise<FigureHistory>
}

/**
 * Seam B: the team's handle, adding the default team on first launch, when nothing is stored yet. Each call on the
 * team reads the clock once, and asks the tracker for the milestone choices once, and a submit's reply redirecting
 * hands them on to the screen it redirects to (`openTeamCalls`); `rerunForecast`,
 * which re-runs a logged case alone, reads neither the clock nor the team.
 */
export function openForecasting(options: ForecastingOptions): Forecasting {
  const call = openTeamCalls(options)
  return {
    connects: options.connecting !== undefined,
    costs: options.costing !== undefined,
    milestoneForecastView: async ({ capacityOpen = false } = {}) => {
      const team = call()
      const view = await milestoneForecastView(team, { capacityOpen })
      if (options.figuresShown) handOver(options.figuresShown, team, view)
      return view
    },
    howItWorksView: async () => howItWorksView(call().settings),
    inputsScreen: (opening = {}) => inputsScreen(call(), opening),
    submit: async (edit, opening = {}) => {
      const team = call()
      const outcome = edit.form === 'cost' ? await costSubmitted(options.costing, team, edit.edit, opening) : await submit(team, edit, opening)
      // a reply naming the place to go next redirects there: the choices listed here serve the screen it shows
      if ('next' in outcome) team.handOn()
      return outcome
    },
    searchedChoiceList: async (kind, find, step) => {
      const { reading, teamId } = call()
      return reading && searchedChoiceList(reading, teamId, kind, find, STEP_QUERIES[step])
    },
    openCandidates: async () => {
      const team = call()
      return openCandidates(connected(team), team.storage, team.teamId, team.at)
    },
    rerunForecast: async (log) => rerunForecast(log, options.costing),
    figureSet: async () => figureSet(call()),
    figureHistory: async () => figureHistory(call()),
    agentSetupsView: async (opening) => costing(options.costing).agentSetupsView(costContext(call()), opening),
    recordingUsageView: async () => costing(options.costing).recordingUsageView(costContext(call())),
  }
}

/**
 * The figure set of the forecast shown handed to `port` (#634), on every showing, an unchanged forecast included: the
 * ledger skips logging a forecast identical to the last, so sending on a log would send nothing then, and a failed send
 * would never go again. Not waited on, and a port that throws leaves the forecast as it was. None without a forecast.
 */
function handOver(port: FiguresShown, team: TeamCall, view: MilestoneForecastView): void {
  const set = figureSetOf(team, view)
  if (!set) return
  try {
    port.shown(set)
  } catch {
    // the forecast is shown whatever became of handing over its figures: the export notes its own failures
  }
}

/**
 * The costing each cost call is passed on to: one without it, which no screen of a build without cost sends, throws, as
 * a setup step's submit does in the browser build.
 */
function costing(handed: CostingPort | undefined): CostingPort {
  if (!handed) throw new Error('This build or launch costs nothing.')
  return handed
}

/**
 * A cost edit passed on to the costing: saved, the Agent setups screen next, as the costing opens it, or, saved in
 * place, that screen to show; refused, that screen again, as typed.
 */
async function costSubmitted(handed: CostingPort | undefined, team: TeamCall, edit: CostEdit, { inPlace = false }: SubmitOpening): Promise<Outcome> {
  const context = costContext(team)
  const submitted = await costing(handed).submit(context, edit)
  if (!submitted.saved) return { kind: 'refusedOnAgentSetups', view: submitted.view }
  if (inPlace) return { kind: 'savedOnAgentSetups', view: await costing(handed).agentSetupsView(context, submitted.opening) }
  return { kind: 'saved', next: { kind: 'agentSetups', opening: submitted.opening } }
}

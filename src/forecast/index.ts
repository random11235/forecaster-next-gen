// The forecast module's one entry point: the team's handle (`openForecasting`), what goes in through it, each view and
// edit the screens show and post, the limits the screens' fields are given, and the words the screens share: each kind
// of choice's name (`KIND_NAMES`) and a date as day and month (`dayMonth`). Everything else is private, in lib/.

export { openForecasting, type Forecasting } from './lib/forecasting.js'
export type {
  CapacityShown,
  Clock,
  Edit,
  ForecastingOptions,
  InputsOpening,
  InputsScreen,
  Outcome,
  Place,
  QuerySetupStep,
  SubmitOpening,
} from './lib/forecasting.js'
export { signInConnecting, type Connecting, type ConnectionEdit, type ConnectStep } from './lib/connection.js'
export type { CountsCleared } from './lib/countsCleared.js'
// The figure set the export gives out, and the port each showing of the Milestone forecast hands it to (#634).
export type { Figure, FigureSet, FiguresShown } from './figureSet.js'
export { DEFAULT_SETTINGS, type ForecastSettings } from './lib/settings.js'
export { APP_VERSION } from './lib/appVersion.js'
export { spentStated } from './lib/spentStated.js'
// The port a costing implements (Seam D), and the Agent setups screen it gives.
export type {
  AddSetupForm,
  AgentSetupForm,
  AgentSetupRow,
  AgentSetupsOpening,
  CostAtPercent,
  CostedSetup,
  CostForecast,
  CostForecastInput,
  CostRerun,
  CostShown,
  CostTrial,
  KindShare,
  LoggedCosts,
  MeteredBreakdown,
  PlanChoice,
  SubscriptionBreakdown,
  SubscriptionForm,
  OtherSetupCost,
  AgentSetupsView,
  CostContext,
  CostEdit,
  CostingPort,
  CostSubmitted,
  HarnessChoice,
  SetupNeed,
  TokenKind,
  TypedTokenRange,
  CatalogueChoice,
  CostWarning,
  PriceFetchShown,
  PriceShown,
  PricesShown,
  RecordingUsageView,
  MarkedTicket,
  MarkedTicketsRead,
  RecordsShown,
  TicketLink,
  MeasuredUsageShown,
  UnmatchedSetup,
  UsageSource,
} from './costingPort.js'
// What a logged forecast re-run comes to (the handle's `rerunForecast`).
export type { Rerun } from './lib/forecastLedger.js'

// The limits each field is given: the screens' inputs say them, and the forms are refused past them.
export { MAX_CADENCE_DAYS } from './lib/cadence.js'
export { MAX_TICKETS_PER_PERIOD, MAX_TICKETS_REMAINING } from './lib/milestoneInputs.js'
export { MAX_GROWTH } from './lib/growth.js'
export { MAX_CAPACITY_PERCENT } from './lib/capacity.js'

// The setup's steps and the two queries they edit, and how few candidates are read without asking.
export { SETUP_STEPS, type SetupStep } from './lib/setupSteps.js'
export { FEW_CANDIDATES } from './lib/candidates.js'

// The views and edits the screens show and post.
export type { PeriodName } from './lib/cadence.js'
export type { Candidate, CandidateGroupKind, CandidateOpening, CandidateRead, Candidates } from './lib/candidates.js'
export type { CapacityEdit, CapacityEntryView, CapacityForm, CapacityView, Shift } from './lib/capacity.js'
export type { ComparableWorkPace, PickPace } from './lib/comparableWorkPace.js'
export type { OwnCount, PairedPeriod } from './lib/pairedPeriods.js'
export type { GrowthView, TypedRange } from './lib/growth.js'
export type { HowItWorksView } from './lib/howItWorksView.js'
export type { InputsEdit, InputsForm, InputsView, NextScreen, TypedForms } from './lib/inputs.js'
export type { InputNote, MilestoneInput } from './lib/milestoneAssessment.js'
export type { ComparedDate, FinishBar, FinishGraph, ForecastDate, LastFinish, LaterFinishes, MilestoneForecastView } from './lib/milestoneForecastView.js'
export type { MilestoneInputsView, ReadsDifferently, TicketsSourceView, TrackerPaceView } from './lib/milestoneInputs.js'
export type { PaceActionEdit, PacePatternView, PatternAction } from './lib/pacePattern.js'
export type { PaceSaid } from './lib/pace.js'
export type { PaceTrend, PairedPace } from './lib/paceTrend.js'
export type { PaceVersus } from './lib/paceVersusOwn.js'
export type { ChoiceList, QueryEditing, QueryStep, StepQueryEdit } from './lib/queryStep.js'
export type { PaceCheck, SetupCheck, SetupEdit, SetupSteps, TicketsCheck } from './lib/setup.js'
export type { PickCounts, SetupSummary, SummaryFlag, SummaryPick, SummaryRow } from './lib/setupSummary.js'
export type { QueryName } from './lib/stepQuery.js'
export type { SkipEdit } from './lib/skippedPeriods.js'
export type { Tracker } from './lib/trackers.js'

// A day as the views' lines say it (`12 Oct`), so the screens say the dates they draw the same way.
export { dayMonth } from './lib/calendarDate.js'

// Each kind of choice as the screens name it: beside a chip, a choice or a candidate, and heading its list.
export { KIND_NAMES, type KindName } from './lib/choiceLists.js'

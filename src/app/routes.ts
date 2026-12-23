import { choiceKindOf } from '../model/choice.js'
import type { AgentSetupsView, CountsCleared, Edit, Forecasting, InputsOpening, InputsScreen, NextScreen, Outcome, Place } from '../forecast/index.js'
import { CONNECT_FORMS } from './connectSection.js'
import {
  AGENT_SETUP_FORMS,
  agentSetupsOpening,
  agentSetupsPath,
  agentSetupsShown,
  RECORDING_FORMS,
  RECORDING_USAGE_PATH,
  renderAgentSetupsScreen,
  renderRecordingUsageScreen,
  POSTING_PATH,
  REMOVE_DIALOG,
  STATUS_PATH,
  TURN_ON_DIALOG,
  type TokenRefused,
} from './agentSetupsScreen.js'
import type { RecordingState, RecordingSwitch } from './recordingSwitch.js'
import { AGENT_SETUPS_PATH, EXPORT_PATH, type Sidebar } from './html.js'
import type { Exporting } from './exporting.js'
import { renderHowItWorksScreen } from './howItWorksScreen.js'
import { renderPrivacyScreen } from './privacyScreen.js'
import { INPUTS_FORMS, PACE_TRACKER_PATH, renderInputsScreen, SKIP_FORMS } from './inputsScreen.js'
import { CAPACITY_OPEN, CAPACITY_OPEN_PATH, FORECAST_FORMS, renderMilestoneForecastScreen } from './milestoneForecastScreen.js'
import {
  choiceListHtml,
  COMPARABLE_WORK_STEP,
  CONFIRMING_BACK,
  KIND_FIELD,
  OPEN_FIELD,
  STEP_FORMS,
  STEP_SECTION,
  STEP_SECTIONS,
  type StepSection,
} from './queryStepSection.js'
import { SETUP_FORMS, SETUP_PATHS, SETUP_STEP_PATHS, STEP_FIELD } from './setupSection.js'
import { PRIVACY_PATH, type SignIn } from './signInSection.js'
import { CANDIDATES_PATH, candidatesHtml, choicesAsked, keepOpening, OPENING_FIELD, openingKept } from './candidatesSection.js'
import type { Reply, Request } from './appContext.js'

/**
 * The Milestone forecast screen at `/`, the Inputs screen at `/inputs`, How it works at `/how-it-works` and the privacy
 * page at `/privacy`, and the forms they post; not found for everything else. The setup steps' requests are answered
 * only where the handle connects a tracker (the local server build), and Agent setups at `/agent-setups`, with its
 * Recording usage page, only where it costs, its sidebar linking Agent setups on every screen. Each request makes one
 * call of the handle. Where the page is served with a backend (the Worker's, #543), `signIn` says whether the EM is signed in with GitHub, which
 * the Inputs screen shows. Where the app can change Claude Code's settings (the local server build), `recording` turns
 * recording on and off from the Recording usage page. Where the build exports (`exporting`: the local server build and
 * the hosted page, not the shared HTML file), the Export page at `/export`, and, where it sends (the local server build), its forms.
 */
export async function route(request: Request, forecasting: Forecasting, signIn?: SignIn, recording?: RecordingSwitch, exporting?: Exporting): Promise<Reply> {
  const { pathname, searchParams } = new URL(request.path, 'http://app')
  const opening = openingOf(searchParams)
  const sidebar: Sidebar = { agentSetups: forecasting.costs, ...(exporting && { exports: true }) }
  const shown: Shown = { sidebar, ...(signIn && { signIn }) }
  if (request.method === 'GET' && pathname === '/') {
    return { kind: 'html', status: 200, html: renderMilestoneForecastScreen(await forecasting.milestoneForecastView(opening), sidebar) }
  }
  if (request.method === 'GET' && pathname === EXPORT_PATH && exporting) return { kind: 'html', status: 200, html: await exporting.page(forecasting, sidebar) }
  if (request.method === 'POST' && pathname.startsWith(`${EXPORT_PATH}/`) && exporting) {
    const reply = await exporting.post(pathname, request.form ?? new URLSearchParams(), forecasting, sidebar)
    if (reply) return reply
  }
  if (request.method === 'GET' && pathname === PRIVACY_PATH) return { kind: 'html', status: 200, html: renderPrivacyScreen(sidebar) }
  if (request.method === 'GET' && pathname === '/how-it-works') {
    return { kind: 'html', status: 200, html: renderHowItWorksScreen(await forecasting.howItWorksView(), sidebar) }
  }
  if (request.method === 'GET' && pathname === AGENT_SETUPS_PATH && forecasting.costs) {
    return { kind: 'html', status: 200, html: await agentSetups(await forecasting.agentSetupsView(agentSetupsOpening(searchParams)), recording) }
  }
  if (pathname.startsWith(RECORDING_USAGE_PATH) && forecasting.costs) {
    const reply = await recordingUsageReply(
      { method: request.method, form: request.form ?? new URLSearchParams(), ...(request.address !== undefined && { address: request.address }) },
      pathname,
      searchParams,
      forecasting,
      recording,
    )
    if (reply) return reply
  }
  if (request.method === 'GET' && pathname === SCREEN_PATHS.inputs) return inputsReply(request, 200, await forecasting.inputsScreen(opening), shown)
  if (request.method === 'GET' && forecasting.connects) {
    const searchedFor = STEP_SECTIONS.find((section) => section.searchedChoicesPath === pathname)
    if (searchedFor) return searchedChoices(forecasting, searchParams, searchedFor)
    if (pathname === CANDIDATES_PATH) return candidatesAsked(forecasting, searchParams)
  }
  const posted = request.method === 'POST' ? postedForm(pathname, request.form ?? new URLSearchParams(), forecasting) : undefined
  if (!posted) return { kind: 'notFound' }
  const outcome = await forecasting.submit(posted, { ...opening, inPlace: request.saveInPlace === true })
  // a connection made, changed or removed changes the tickets the recording hook may name
  await recording?.teamsChanged()
  if (outcome.kind === 'savedOnAgentSetups' || outcome.kind === 'refusedOnAgentSetups') {
    const status = outcome.kind === 'savedOnAgentSetups' ? 200 : 400
    return { kind: 'html', status, html: await agentSetups(outcome.view, recording), path: agentSetupsPath(agentSetupsShown(outcome.view)) }
  }
  return outcomeReply(request, outcome, { capacityOpen: opening.capacityOpen === true, shown })
}

/** The Agent setups screen, saying whether recording is on; where that can't be read, it still shows. */
async function agentSetups(view: AgentSetupsView, recording: RecordingSwitch | undefined): Promise<string> {
  return renderAgentSetupsScreen(view, await recording?.status().catch(() => undefined))
}

/**
 * The Recording usage page, its Turn on recording dialog open where the URL asks; or its forms, posted. A GET only ever
 * shows the page: only the page's own POST turns recording on, posts or removes a usage comment
 * (architecture-security.md); Remove's GET only asks. Each then goes back to the page, focused where its outcome shows;
 * saving a recording token also posts what waits. A settings file or folder it couldn't write, or a token refused,
 * answers with the page saying why. None for any other request.
 */
async function recordingUsageReply(
  { method, form, address }: Pick<Request, 'method' | 'address'> & { form: URLSearchParams },
  pathname: string,
  searchParams: URLSearchParams,
  forecasting: Forecasting,
  recording: RecordingSwitch | undefined,
): Promise<Reply | undefined> {
  const page = async (
    state: RecordingState | undefined,
    dialogOpen: boolean,
    { tokenRefused, removing, focused }: { tokenRefused?: TokenRefused; removing?: string; focused?: 'status' | 'posting' } = {},
  ): Promise<string> => {
    // the dialog counts the past sessions turning recording on would record, as it opens
    const past = dialogOpen && state?.kind === 'off' ? await recording?.pastSessions() : undefined
    // a folder the app can't write is said in place of what is waiting in it
    const posting = state?.kind === 'unusable' ? undefined : await recording?.posting()
    const disconnected = state?.kind === 'unusable' ? undefined : await recording?.disconnected()
    const jira = recording?.jiraConnected() ?? false
    const ciStep = await recording?.ciStep()
    return renderRecordingUsageScreen({
      view: await forecasting.recordingUsageView(),
      ...(state && { recording: state }),
      ...(past && { past }),
      dialogOpen,
      ...(focused && { focused }),
      ...(posting && { posting }),
      ...(disconnected && { disconnected }),
      jira,
      ...(tokenRefused && { tokenRefused }),
      ...(removing !== undefined && { removing }),
      ...(ciStep && { ciStep }),
      ...(address !== undefined && { address }),
    })
  }
  if (method === 'GET' && pathname === RECORDING_USAGE_PATH) {
    const removing = searchParams.get(REMOVE_DIALOG) ?? undefined
    const asked = `${pathname}?${searchParams.toString()}`
    const focused = asked === STATUS_PATH ? 'status' : asked === POSTING_PATH ? 'posting' : undefined
    return {
      kind: 'html',
      status: 200,
      html: await page(await recording?.state(), searchParams.get(TURN_ON_DIALOG.name) === TURN_ON_DIALOG.value, {
        ...(removing !== undefined && { removing }),
        ...(focused && { focused }),
      }),
    }
  }
  if (method !== 'POST' || !recording) return undefined
  if (pathname === RECORDING_FORMS.token) {
    const team = form.get('team') ?? ''
    const saved = await recording.saveToken({ team, token: form.get('token') ?? '' })
    if (saved.status !== 'saved')
      return {
        kind: 'html',
        status: 400,
        html: await page(await recording.state(), false, { tokenRefused: { team, why: saved.why } }),
        path: RECORDING_USAGE_PATH,
      }
    // what waited for the token posts with it; one that fails leaves it waiting, as the page then says
    await recording.postNow().catch(() => undefined)
  } else if (pathname === RECORDING_FORMS.stop) {
    const state = await recording.stop()
    if (state.notStopped !== undefined) return { kind: 'html', status: 400, html: await page(state, false), path: RECORDING_USAGE_PATH }
    return { kind: 'redirect', location: STATUS_PATH }
  } else if (pathname === RECORDING_FORMS.dismiss) {
    await recording.dismiss()
    return { kind: 'redirect', location: STATUS_PATH }
  } else if (pathname === RECORDING_FORMS.postNow) await recording.postNow()
  else if (pathname === RECORDING_FORMS.postAgain) await recording.postAgain(form.get('runId') ?? '')
  else if (pathname === RECORDING_FORMS.remove) await recording.remove(form.get('runId') ?? '')
  else if (pathname === RECORDING_FORMS.turnOn) {
    const state = await recording.turnOn()
    if (state.kind === 'unreadable' || state.kind === 'unusable')
      return { kind: 'html', status: 400, html: await page(state, true), path: RECORDING_USAGE_PATH }
    return { kind: 'redirect', location: STATUS_PATH }
  } else return undefined
  return { kind: 'redirect', location: POSTING_PATH }
}

/** What every screen is shown with: the sidebar, and on the Inputs screen whether the EM is signed in, where it can be. */
interface Shown {
  sidebar: Sidebar
  signIn?: SignIn
}

/** How the Inputs screen, or the Milestone forecast screen, opens, as its URL asks. */
function openingOf(searchParams: URLSearchParams): InputsOpening {
  const editing = STEP_SECTIONS.find(({ editing }) => searchParams.get(editing.name) === editing.value)
  const find = STEP_SECTIONS.flatMap(({ setupStep, findField }) => {
    const typed = searchParams.get(findField)
    return typed === null ? [] : [[setupStep, typed] as const]
  })
  return {
    step: searchParams.get(STEP_FIELD),
    ...(editing && { editing: editing.setupStep }),
    confirmingBack: searchParams.get(CONFIRMING_BACK.name) === CONFIRMING_BACK.value,
    opened: searchParams.getAll(OPEN_FIELD),
    find: Object.fromEntries(find),
    // the Capacity section's open state travels in the URL, and its forms carry it
    capacityOpen: searchParams.get(CAPACITY_OPEN.name) === CAPACITY_OPEN.value,
    ...countsClearedOf(searchParams),
  }
}

/** The typed counts a new cadence cleared, as the URL the save went to names them: how many, and the cadence they were typed at. */
const COUNTS_CLEARED = { counts: 'cleared', typedAtDays: 'typedAt' } as const

function countsClearedOf(searchParams: URLSearchParams): Pick<InputsOpening, 'countsCleared'> {
  const counts = wholeAbove0(searchParams.get(COUNTS_CLEARED.counts))
  const typedAtDays = wholeAbove0(searchParams.get(COUNTS_CLEARED.typedAtDays))
  return counts && typedAtDays ? { countsCleared: { counts, typedAtDays } } : {}
}

/** A URL's value as a whole number, 1 or more; none for anything else. */
function wholeAbove0(value: string | null): number | undefined {
  return value !== null && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : undefined
}

/** The Inputs screen, saying the typed counts a new cadence cleared, at its cadence. */
function countsClearedPath({ counts, typedAtDays }: CountsCleared): string {
  return `${SCREEN_PATHS.inputs}?${new URLSearchParams({ [COUNTS_CLEARED.counts]: String(counts), [COUNTS_CLEARED.typedAtDays]: String(typedAtDays) })}#cadence`
}

/**
 * The form posted at `pathname`, read from `form`: the Inputs screen's and the Milestone forecast screen's, and, where
 * the handle `connects`, the setup steps' (the query steps', the Connect step's, skipping periods, setup's own and
 * Read again); where it `costs`, the Agent setups screen's. None for any other request, or a form as no page of the app sends it.
 */
function postedForm(pathname: string, form: URLSearchParams, { connects, costs }: Pick<Forecasting, 'connects' | 'costs'>): Edit | undefined {
  const readInputs = INPUTS_FORMS.get(pathname) ?? FORECAST_FORMS.get(pathname)
  if (readInputs) return { form: 'inputs', edit: readInputs(form) }
  const readCost = costs ? AGENT_SETUP_FORMS.get(pathname) : undefined
  if (readCost) return { form: 'cost', edit: readCost(form) }
  if (!connects) return undefined
  const stepForm = STEP_FORMS.get(pathname)
  if (stepForm) {
    const edit = stepForm.read(form)
    return edit && { form: 'stepQuery', step: stepForm.section.setupStep, edit }
  }
  const readConnect = CONNECT_FORMS.get(pathname)
  if (readConnect) return { form: 'connection', edit: readConnect(form) }
  const readSkip = SKIP_FORMS.get(pathname)
  if (readSkip) return { form: 'skip', edit: readSkip(form) }
  const readSetupEdit = SETUP_FORMS.get(pathname)
  if (readSetupEdit) {
    const edit = readSetupEdit(form)
    return edit && { form: 'setup', edit }
  }
  if (pathname === SETUP_PATHS.readAgain) return { form: 'readAgain' }
  return undefined
}

/**
 * What a submit comes to, answered: a redirect to the place it goes next, saved or, for setup's own forms, refused
 * there; or to the step asking to confirm going back to finding clears its query; saved in place, the Inputs screen;
 * or the screen to show again, refused. The Agent setups screen is `route`'s own.
 */
function outcomeReply(
  request: Request,
  outcome: Exclude<Outcome, { kind: 'savedOnAgentSetups' | 'refusedOnAgentSetups' }>,
  { capacityOpen, shown }: { capacityOpen: boolean; shown: Shown },
): Reply {
  const { sidebar } = shown
  switch (outcome.kind) {
    case 'saved':
    case 'refusedThere':
    case 'confirmClear':
      return { kind: 'redirect', location: placePath(outcome.next, capacityOpen) }
    case 'savedInPlace':
      return inputsReply(request, 200, outcome.view, shown)
    case 'refused':
      return inputsReply(request, 400, outcome.view, shown)
    case 'refusedOnForecast': {
      const path = capacityOpen ? CAPACITY_OPEN_PATH : SCREEN_PATHS.forecast
      return { kind: 'html', status: 400, html: renderMilestoneForecastScreen(outcome.view, sidebar), path }
    }
  }
}

/** The Inputs screen, served at `/inputs` with `status`; its candidates' opening kept for the page's script to read more in. */
function inputsReply(request: Request, status: number, screen: InputsScreen, { sidebar, signIn }: Shown): Reply {
  const html = renderInputsScreen(screen, keepOpening, sidebar, signIn)
  return { kind: 'html', status, html, ...(request.method === 'POST' && { path: SCREEN_PATHS.inputs }) }
}

/** The candidates the Comparable work step's script asks for, in the opening it names: the candidates block alone. */
async function candidatesAsked(forecasting: Forecasting, searchParams: URLSearchParams): Promise<Reply> {
  const choices = choicesAsked(searchParams, choiceKindOf)
  if (!choices) return { kind: 'notFound' }
  const opening = await openingKept(searchParams.get(OPENING_FIELD) ?? '', () => forecasting.openCandidates())
  const candidates = await opening.read(choices)
  return { kind: 'html', status: 200, html: candidatesHtml(candidates, searchParams.get(OPENING_FIELD) ?? '', COMPARABLE_WORK_STEP) }
}

/** One kind's choices searched in the tracker, as a query step's script asks for them: that kind's list alone. */
async function searchedChoices(forecasting: Forecasting, searchParams: URLSearchParams, section: StepSection): Promise<Reply> {
  const kind = choiceKindOf(searchParams.get(KIND_FIELD) ?? '')
  const list = kind && (await forecasting.searchedChoiceList(kind, searchParams.get(section.findField) ?? '', section.setupStep))
  return list ? { kind: 'html', status: 200, html: choiceListHtml(list, section) } : { kind: 'notFound' }
}

/**
 * Where a place is served: the screen, the Milestone forecast screen with its Capacity section open when the form
 * posted came from there; the setup step it names, at its section; a query step's, with its query open for editing,
 * or asking to confirm going back to finding clears it; the tracker's pace; or the Agent setups screen, as it opens.
 */
function placePath(place: Place, capacityOpen: boolean): string {
  switch (place.kind) {
    case 'screen':
      if (place.countsCleared) return countsClearedPath(place.countsCleared)
      return place.screen === 'forecast' && capacityOpen ? CAPACITY_OPEN_PATH : SCREEN_PATHS[place.screen]
    case 'step':
      return SETUP_STEP_PATHS[place.step]
    case 'editing':
      return STEP_SECTION[place.step].urls.editing
    case 'confirmingBack':
      return STEP_SECTION[place.step].urls.confirmingBack
    case 'paceTracker':
      return PACE_TRACKER_PATH
    case 'agentSetups':
      return agentSetupsPath(place.opening)
  }
}

/** Where each screen is served. */
const SCREEN_PATHS: Record<NextScreen, string> = { forecast: '/', inputs: '/inputs' }

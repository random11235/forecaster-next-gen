import {
  MAX_CADENCE_DAYS,
  MAX_GROWTH,
  type GrowthView,
  type InputsEdit,
  type CandidateOpening,
  type InputsScreen,
  type QueryStep,
  type SkipEdit,
  type TypedForms,
  type TypedRange,
} from '../forecast/index.js'
import { AMBIGUITIES, type Ambiguity } from '../model/ambiguity.js'
import { CONNECT_HINT, connectSection } from './connectSection.js'
import { CHECK_SCRIPT, CHECK_STEP, checkStepHtml, setupSkippedHtml, setupStepHtml, setupSummaryHtml } from './setupSection.js'
import { sharedFileHtml, signInHtml, type SignIn } from './signInSection.js'
import { escapeHtml, htmlPage, type Sidebar } from './html.js'
import { INPUTS_SCRIPT } from './inputsScript.js'
import { candidatesHtml, candidatesScript } from './candidatesSection.js'
import { COMPARABLE_WORK_STEP, MILESTONE_STEP, queryStepScript, queryStepSection, type StepSection } from './queryStepSection.js'
import { inputSection, radios, type FormError, type Section } from './lib/inputSection.js'
import { milestoneSection } from './lib/milestoneSection.js'
import { paceSection } from './lib/paceSection.js'

export { INPUT_LABELS } from './lib/inputSection.js'

/** Reads a submitted form's fields, by the field names this screen gives them; the rules they must meet are checked when it is saved. */
type FormReader = (body: URLSearchParams) => InputsEdit

/** Each form this screen posts, by its action's path, and how its fields are read. */
export const INPUTS_FORMS: ReadonlyMap<string, FormReader> = new Map<string, FormReader>([
  [
    '/inputs/milestone',
    (body) => ({
      kind: 'setMilestone',
      name: body.get('name') ?? '',
      startDate: body.get('startDate')?.trim() ?? '',
      // no field while tickets remaining follows the tracker
      ticketsRemaining: body.get('ticketsRemaining')?.trim(),
    }),
  ],
  ['/inputs/tickets-source', (body) => ({ kind: 'setTicketsSource', ticketsSource: body.get('ticketsSource') ?? '' })],
  // a chip opened: its reading is seen, and its dot clears (see `inputsScript.ts`)
  ['/inputs/reading-opened', (body) => ({ kind: 'openReading', reading: body.get('reading') ?? '' })],
  ['/inputs/cadence', (body) => ({ kind: 'setCadence', cadenceDays: body.get('cadenceDays')?.trim() ?? '' })],
  ['/inputs/pace', (body) => ({ kind: 'setPaceRange', low: body.get('low')?.trim() ?? '', high: body.get('high')?.trim() ?? '' })],
  ['/inputs/pace-mode', (body) => ({ kind: 'setPaceMode', paceMode: body.get('paceMode') ?? '' })],
  ['/inputs/pace-counts', (body) => ({ kind: 'setPaceCounts', counts: body.get('counts')?.trim() ?? '' })],
  // the tracker's weeks as blocks, opened and typed into: the typed counts, oldest first
  [
    '/inputs/pace-weeks',
    (body) => ({
      kind: 'setPaceCounts',
      counts: body
        .getAll('week')
        .map((week) => week.trim())
        .join(' '),
    }),
  ],
  ['/inputs/pace-counts/add', (body) => ({ kind: 'addPaceCount', count: body.get('count')?.trim() ?? '' })],
  ['/inputs/pace-counts/remove-last', () => ({ kind: 'removeLastPaceCount' })],
  ['/inputs/ambiguity', (body) => ({ kind: 'setAmbiguity', level: body.get('ambiguity') ?? '' })],
  [
    '/inputs/growth',
    (body) => {
      const typed = (level: Ambiguity): TypedRange => ({ low: body.get(`${level}-low`) ?? '', high: body.get(`${level}-high`) ?? '' })
      return { kind: 'setAmbiguityRanges', low: typed('low'), medium: typed('medium'), high: typed('high') }
    },
  ],
])

/** Where the tracker's pace is shown, which skipping its periods goes back to. */
export const PACE_TRACKER_PATH = '/inputs#pace-tracker'

/** The tracker's periods skipped, or counted again, each by the date it starts on, by its form's path: in the local server build. */
export const SKIP_FORMS: ReadonlyMap<string, (body: URLSearchParams) => SkipEdit> = new Map<string, (body: URLSearchParams) => SkipEdit>([
  ['/inputs/pace-skip', (body) => ({ kind: 'skip', periods: body.getAll('period') })],
  ['/inputs/pace-count-again', (body) => ({ kind: 'countAgain', periods: body.getAll('period') })],
])

/**
 * The Inputs screen: in the local server build, first its setup: the setup step the EM is on, the Connect step, the
 * query step the view shows (the Milestone step or the Comparable work step), or Check; or, once setup is closed, its
 * summary; in the browser build, the Connect step's Sign in with GitHub where the page has a backend (`signIn`, #543),
 * or else, in the shared file, its link to the hosted page (#544). Then the milestone, its pace and the team's growth.
 */
export function renderInputsScreen(view: InputsScreen, keep: KeepOpening, sidebar: Sidebar, signIn?: SignIn): string {
  const { inputs: screen, setup, step } = view
  const { milestone, forms } = screen
  const picker = step && shownStep(step, keep)
  const error: FormError = (form) => (screen.refusal?.form === form ? screen.refusal.error : undefined)
  const sections = [
    ...setupStepSection(view, picker, signIn),
    milestoneSection(screen, error),
    cadenceSection(forms.cadence, error('cadence'), screen.countsCleared),
    paceSection(screen, error, milestone.period),
    ambiguitySection(milestone.ambiguity, screen.growth, error('ambiguity')),
    growthSection(forms.growth, screen.growth.names, error('growth')),
  ]
  const header = {
    // the line's space is kept before there is a milestone, so saving its last field doesn't drop the page (#650)
    context: milestone.name === '' ? '' : escapeHtml(milestone.name),
    heading: 'Inputs',
    lede: 'What drives the forecast: the milestone, the team’s pace, and how work grows.',
  }
  const script = inputsScript(setup?.kind === 'steps' && setup.step === 'check', picker?.scripts)
  // no setup is the web build's: signing in where it has a backend (#543), otherwise the shared file's link to the hosted page (#544)
  const noSetup = (): string => (signIn ? signInHtml(signIn) : sharedFileHtml())
  const closed = setup?.kind === 'summary' ? setupSummaryHtml(setup) : setup?.kind === 'skipped' ? setupSkippedHtml() : setup === undefined ? noSetup() : ''
  return htmlPage('/inputs', header, closed + sections.map((section, index) => section(index + 1)).join('\n'), { sidebar, script })
}

/**
 * Keeps the Comparable work step's candidates' opening (`ComparableWorkStep.candidates`, #205), for the page's script to
 * read more in, and gives the id it is kept under: `keepOpening`, which writes it to the openings kept. It is called
 * once for each render whose view has candidates, whether or not the screen then shows the step; calling it only when
 * the step is shown would keep fewer openings, and so drop the oldest later.
 */
export type KeepOpening = (opening: CandidateOpening) => string

/** A step picking or writing one of the team's queries, as the screen shows it: its section, its picker with the candidates it shows, and the picker's scripts. */
interface Picker {
  section: StepSection
  html: string
  scripts: readonly string[]
}

/** The pickers' scripts, by what the step shows: Milestone's, or Comparable work's without candidates or with. */
const PICKER_SCRIPTS = {
  milestone: [queryStepScript(MILESTONE_STEP)],
  comparableWork: [queryStepScript(COMPARABLE_WORK_STEP)],
  candidates: [queryStepScript(COMPARABLE_WORK_STEP), candidatesScript(COMPARABLE_WORK_STEP)],
} as const

/** The screen's script: the inputs', then Check's if on Check, then the picker's. */
function inputsScript(check: boolean, pickerScripts: readonly string[] = []): string {
  // each script is a call, so one following another would be taken to call its result: `;` ends each (#275)
  return [INPUTS_SCRIPT, ...(check ? [CHECK_SCRIPT] : []), ...pickerScripts].join(';')
}

/** Every script the screen can render, for the web build's CSP to hash (#541). */
export const INPUTS_SCREEN_SCRIPTS: readonly string[] = [false, true].flatMap((check) =>
  [undefined, ...Object.values(PICKER_SCRIPTS)].map((pickerScripts) => inputsScript(check, pickerScripts)),
)

function shownStep(view: QueryStep, keep: KeepOpening): Picker {
  if (view.kind === 'milestoneStep') return { section: MILESTONE_STEP, html: queryStepSection(view, MILESTONE_STEP), scripts: PICKER_SCRIPTS.milestone }
  const section = COMPARABLE_WORK_STEP
  const { candidates } = view
  const shown = candidates ? candidatesHtml(candidates.shown, keep(candidates.opening), section) : ''
  return { section, html: queryStepSection(view, section) + shown, scripts: candidates ? PICKER_SCRIPTS.candidates : PICKER_SCRIPTS.comparableWork }
}

/** The setup step the EM is on, as its section, with the steps' list and Back and Next; none once setup is closed, or in the browser build. */
function setupStepSection({ setup, connection }: Pick<InputsScreen, 'setup' | 'connection'>, picker: Picker | undefined, signIn?: SignIn): Section[] {
  if (setup?.kind !== 'steps') return []
  // each step's controls read the connection's tracker, or the one the Connect step's form names
  const reads = connection && connection.trackerNames[connection.form.tracker]
  const step = (label: string, hint: string, body: string, id: string): Section[] => [
    inputSection(label, label, hint, setupStepHtml(setup, body), { postsOnSubmit: true, id, reads }),
  ]
  switch (setup.step) {
    case 'connect': {
      return connection === undefined ? [] : step('Connect', CONNECT_HINT, connectSection(connection, signIn), 'connect')
    }
    case 'check':
      return step(CHECK_STEP.title, CHECK_STEP.hint, checkStepHtml(setup.check), CHECK_STEP.id)
    case 'milestone':
    case 'comparableWork': {
      if (picker?.section.setupStep !== setup.step) return []
      const { section, html } = picker
      return step(section.title, section.hint, html, section.id)
    }
  }
}

/** The Cadence section: its length in days, and the notice that a new one cleared the typed counts, when it just did. */
function cadenceSection(form: TypedForms['cadence'], error: string | undefined, countsCleared: string | undefined): Section {
  const cleared = countsCleared ? `\n          <p class="note" role="status">${escapeHtml(countsCleared)}</p>` : ''
  return inputSection(
    'Cadence',
    'Cadence',
    'The length of period sampled: could be a sprint length or other.',
    `        <form method="post" action="/inputs/cadence#cadence">
          <div class="pace">
            <label>Cadence length <input type="number" name="cadenceDays" min="1" max="${MAX_CADENCE_DAYS}" step="1" value="${escapeHtml(form.cadenceDays)}" required></label>
            <span class="unit">days</span>
          </div>
          <div class="actions"><button type="submit">Save cadence</button></div>
        </form>${cleared}`,
    { refusal: error },
  )
}

function ambiguitySection(chosen: Ambiguity, { ranges, names }: GrowthView, error: string | undefined): Section {
  const level = (level: Ambiguity): string => `${names[level]} <span class="range">${ranges[level].low}–${ranges[level].high}×</span>`
  return inputSection(
    'Ambiguity',
    'Ambiguity',
    'How well the work is understood. Less understood work may grow more.',
    `        <form method="post" action="/inputs/ambiguity#ambiguity">
${radios('ambiguity', 'Ambiguity of the milestone', AMBIGUITIES, chosen, level)}
          <div class="actions"><button type="submit" class="primary">Save and forecast</button></div>
        </form>`,
    { refusal: error },
  )
}

function growthSection(form: TypedForms['growth'], names: GrowthView['names'], error: string | undefined): Section {
  const rows = AMBIGUITIES.map((level) => {
    const field = (end: 'low' | 'high'): string =>
      `<input type="number" name="${level}-${end}" min="0" max="${MAX_GROWTH}" step="any" value="${escapeHtml(form[level][end])}" aria-label="${names[level]} ambiguity, ${end} end" required>`
    return `              <tr>
                <td>${names[level]}</td>
                <td>${field('low')} <span class="to">to</span> ${field('high')} <span class="unit">× the tickets remaining</span></td>
              </tr>`
  }).join('\n')
  return inputSection(
    'Growth',
    'Growth',
    'How much the work may grow, by ambiguity. Each simulation multiplies tickets remaining by a random value in the milestone’s range. Wider ranges spread the dates.',
    `        <form method="post" action="/inputs/growth#growth">
          <table class="growth">
            <thead>
              <tr><th>Ambiguity</th><th>Grows by</th></tr>
            </thead>
            <tbody>
${rows}
            </tbody>
          </table>
          <div class="actions"><button type="submit">Save ranges</button></div>
        </form>`,
    { refusal: error },
  )
}

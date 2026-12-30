import type { InputNote, InputsForm, MilestoneInput } from '../../forecast/index.js'
import { escapeHtml } from '../html.js'
import { READS } from './reading.js'

// Behind inputsScreen.ts: a section of the Inputs screen, and the parts its sections share: the label each input goes
// by, its notes and errors, radio buttons, the mark of a read that was part of what its query matched, and where a
// form posts.

/** Each input of the milestone by its label on this screen, which notes about it are named by everywhere. */
export const INPUT_LABELS: Record<MilestoneInput, string> = {
  name: 'Name',
  startDate: 'Start date',
  ticketsRemaining: 'Tickets remaining',
  pace: 'Pace',
  typedCounts: 'Typed counts',
}

/** A section of the Inputs screen, given its number on the screen. */
export type Section = (number: number) => string

/**
 * A numbered section: its name and hint in the label column, `body` beside them. One that `postsOnSubmit` posts only when
 * its button is pressed; the others save each input as it changes (see `inputsScript.ts`). One whose controls read the
 * tracker names it (`reads`): the section is where the reading state shows (`reading.ts`), its line in the label column.
 * One that saves as it changes has a message place (spec #641): one status region in the label column, there and its
 * space kept while it says nothing, which says why one of the section's forms was refused (`refusal`), and where the
 * script says "Saved" or "Not saved", so none of them moves the page, and a screen reader announces each.
 */
export function inputSection(
  label: string,
  name: string,
  hint: string,
  body: string,
  {
    postsOnSubmit = false,
    id = label.toLowerCase(),
    reads,
    refusal,
  }: { postsOnSubmit?: boolean; id?: string; reads?: string | undefined; refusal?: string | undefined } = {},
): Section {
  const area = reads === undefined ? '' : ` ${READS.area}="${escapeHtml(reads)}"`
  const place = postsOnSubmit ? '' : `\n        ${messagePlace(id, refusal)}`
  return (number) => `    <section class="input${postsOnSubmit ? ' submits' : ''}" id="${id}" aria-label="${label}"${area}>
      <div class="label"${reads === undefined ? '' : ` ${READS.line}`}>
        <span class="number">${String(number).padStart(2, '0')}</span>
        <h2>${name}</h2>
        <p>${hint}</p>${place}
      </div>
      <div class="body">
${body}
      </div>
    </section>`
}

/** The notes about one input, shown beside it. */
export function notesFor(input: MilestoneInput, notes: readonly InputNote[]): string {
  return notes
    .filter((note) => note.input === input)
    .map((note) => `\n            <p class="warning">⚠ ${escapeHtml(note.message)}</p>`)
    .join('')
}

/** Why the form was refused, when the refusal was the form's; nothing when it wasn't. */
export type FormError = (form: InputsForm) => string | undefined

/** Why one of `forms`, a section's, was refused; nothing when none was. */
export const refusalOf = (error: FormError, ...forms: readonly InputsForm[]): string | undefined => forms.map(error).find((refusal) => refusal !== undefined)

/** The class of a section's message place (`inputSection`), which the Inputs screen's script finds it by. */
export const MESSAGE_PLACE = 'message'

/**
 * The message place of the section `id`, saying why its form was refused, or nothing. Its id, the section's and
 * `-message`, is what the script ties a refused form's fields to, as their description (#647).
 */
function messagePlace(id: string, refusal: string | undefined): string {
  return `<p class="${MESSAGE_PLACE}${refusal ? ' error' : ''}" id="${id}-message" role="status">${escapeHtml(refusal ?? '')}</p>`
}

/** A refusal's error, said where the form is; nothing without one. */
export function errorLine(error: string | undefined): string {
  return error ? `\n          <p class="error" role="alert">${escapeHtml(error)}</p>` : ''
}

/**
 * One of `options` to choose, as radio buttons named `name` with the chosen one checked; `label` is each one's HTML.
 * They post the form they are in, or the one whose id is `form`.
 */
export function radios<T extends string>(
  name: string,
  ariaLabel: string,
  options: readonly T[],
  chosen: T,
  label: (option: T) => string,
  { form }: { form?: string } = {},
): string {
  const owner = form === undefined ? '' : ` form="${form}"`
  const buttons = options.map(
    (option) =>
      `            <label><input type="radio" name="${name}" value="${option}"${option === chosen ? ' checked' : ''}${owner} required> ${label(option)}</label>`,
  )
  return `          <fieldset class="levels" aria-label="${ariaLabel}">
${buttons.join('\n')}
          </fieldset>`
}

/** A value's mark when the tracker's read it is from was part of what its query matched; nothing when whole. */
export function incompleteMark(incomplete: boolean): string {
  return incomplete ? ' <span class="incomplete">incomplete</span>' : ''
}

/** Where a section's form posts: to `path`, the answer opening at the section `anchor`. */
export interface FormTarget {
  path: string
  anchor: string
}

/** The action of a form posting to `target`. */
export const formAction = ({ path, anchor }: FormTarget): string => `${path}#${anchor}`

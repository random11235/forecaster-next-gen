/**
 * The Inputs screen's script: it saves each input as the EM changes it, so the screen needs no save buttons (#100).
 *
 * When a field of a form changes (a radio on click; a text, number or date field on leaving it, or on Enter), it posts that
 * form to the route its button posts to, asking to save in place. A save answers with the Inputs screen, whose
 * sections replace these, as a save can change what other sections say (a cadence makes pace per sprint); a "Saved"
 * note shows beside the section saved. A refusal answers with the screen to show again, and only the refused section
 * is replaced, showing why and keeping what was typed. Focus and scroll position stay where they were.
 *
 * A section marked `submits` (the Connect step, whose submit asks the tracker) is left alone: its form posts only when
 * its button is pressed, and a save elsewhere doesn't replace it, so what is typed in it stays.
 *
 * A save that reads the tracker, by what `app/` marks its fields (`READS.when`), shows the reading state on its
 * section meanwhile (`reading.ts`), whose piece this script puts on the page for the screen's scripts, with the
 * reading state on the screen's full submits and links (`readingOnSubmit.ts`).
 *
 * Without it the screen works as before: the buttons are in the markup, and this hides them.
 */
import { BUSY, READING_GLOBAL, READING_SCRIPT, READS } from './lib/reading.js'
import { READING_ON_SUBMIT_SCRIPT } from './lib/readingOnSubmit.js'

/** The header the script sends with each save, asking for the Inputs screen back rather than a redirect. */
export const SAVE_IN_PLACE = { header: 'forecaster-save', value: 'in-place' } as const

/**
 * Marks a field whose typed text was put back when its section, or the whole screen (`webMain.ts`), was shown again.
 * The text goes back before the field is focused, so a browser fires no change on leaving it; the script saves a marked
 * field on leaving it instead. Text that the save in flight sent for the field isn't put back, so it isn't saved twice:
 * an Add count would add two.
 */
export const KEPT_MARK = 'data-kept'

export const INPUTS_SCRIPT = `${READING_SCRIPT};${READING_ON_SUBMIT_SCRIPT};
(() => {
  document.documentElement.classList.add('saves-as-changed')
  const main = document.querySelector('main')
  const lastSaved = new WeakMap()
  let saving = Promise.resolve()

  const bodyOf = (form) => new URLSearchParams(new FormData(form)).toString()
  const sectionOf = (element) => element.closest('section.input:not(.submits)')
  const reading = window.${READING_GLOBAL}

  /**
   * Whether saving \`form\` reads the tracker, by what its fields say (READS.when), from what was saved last, \`before\`;
   * none known, as after a save that failed, from what the section was shown with.
   */
  const readsOnSave = (form, before) =>
    [...form.elements].some((field) => {
      const when = field.getAttribute('${READS.when}')
      const was = before.has(field.name) ? before.get(field.name) : field.defaultValue
      if (when === 'changed') return was !== field.value
      return when === 'earlier' && !!was && field.value !== '' && field.value < was
    })

  /** Where the focus is, as something to find again in a section that replaces this one. */
  function focusNow() {
    const active = document.activeElement
    if (!active || !active.name || !active.form) return undefined
    return {
      action: active.form.getAttribute('action'),
      name: active.name,
      value: active.type === 'radio' ? active.value : undefined,
      typed: active.type === 'radio' ? undefined : active.value,
      selection: typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : undefined,
    }
  }

  function refocus(focus, replaced, sent) {
    if (!focus) return
    const form = [...document.forms].find((form) => form.getAttribute('action') === focus.action)
    const field = form && [...form.elements].find((field) => field.name === focus.name && (focus.value === undefined || field.value === focus.value))
    if (!field || !replaced.some((section) => section.contains(field))) return
    const sentHere = focus.action === sent.action && new URLSearchParams(sent.body).get(focus.name) === focus.typed
    if (focus.typed !== undefined && focus.typed !== field.value && !sentHere) {
      field.value = focus.typed
      field.setAttribute('${KEPT_MARK}', '')
    }
    field.focus({ preventScroll: true })
    if (focus.selection) {
      try { field.setSelectionRange(focus.selection[0], focus.selection[1]) } catch {}
    }
  }

  /** Swaps in \`ids\`' sections from the reply to \`sent\`, the save, keeping the focus and scroll position. */
  function swap(reply, ids, sent) {
    const focus = focusNow()
    const scroll = window.scrollY
    const replaced = []
    for (const id of ids) {
      const now = document.getElementById(id)
      const next = reply.getElementById(id)
      if (!now || !next) continue
      const adopted = document.importNode(next, true)
      now.replaceWith(adopted)
      replaced.push(adopted)
    }
    const header = reply.querySelector('main > header')
    if (header) main.querySelector(':scope > header').replaceWith(document.importNode(header, true))
    for (const form of document.forms) lastSaved.set(form, bodyOf(form))
    refocus(focus, replaced, sent)
    window.scrollTo(window.scrollX, scroll)
    return replaced
  }

  function note(section, text, className) {
    const label = section && section.querySelector('.label')
    if (!label) return
    const shown = document.createElement('p')
    shown.className = className
    shown.setAttribute('role', 'status')
    shown.textContent = text
    label.append(shown)
  }

  async function save(form) {
    const body = bodyOf(form)
    const before = lastSaved.get(form)
    if (before === body) return
    lastSaved.set(form, body)
    const id = sectionOf(form).id
    const sent = { action: form.getAttribute('action'), body }
    const read = readsOnSave(form, new URLSearchParams(before || '')) ? reading.readAt(form) : undefined
    const answered = () => (read && read !== '${BUSY}' ? read.end() : undefined)
    try {
      const response = await fetch(form.getAttribute('action').split('#')[0], {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', '${SAVE_IN_PLACE.header}': '${SAVE_IN_PLACE.value}' },
        body,
      })
      const reply = new DOMParser().parseFromString(await response.text(), 'text/html')
      await answered()
      if (response.ok) {
        swap(reply, ['setup-summary', ...[...reply.querySelectorAll('section.input:not(.submits)')].map((section) => section.id)], sent)
        note(document.getElementById(id), 'Saved', 'saved')
      } else {
        swap(reply, [id], sent)
        lastSaved.delete(form)
      }
    } catch {
      await answered()
      lastSaved.delete(form)
      note(document.getElementById(id), 'Not saved: the Forecaster is not answering. Is it still running?', 'error')
    }
  }

  /** Saves run one after another, so each reply is swapped in the order its change was made. */
  const queue = (form) => (saving = saving.then(() => save(form)))

  for (const form of document.forms) lastSaved.set(form, bodyOf(form))
  // A date field fires change as each of its parts is typed, once the date is whole: typing 16 into the day changes
  // it on the 1. Saving then would swap in a new field, so the 6 would start the day again. It saves on leaving it, or
  // on Enter, as a text field does. A field marked kept (KEPT_MARK) saves on leaving it too.
  const typingDate = (field) => field.type === 'date' && field === document.activeElement
  main.addEventListener('change', (event) => {
    const form = event.target.form
    if (form && sectionOf(form) && !typingDate(event.target)) queue(form)
  })
  main.addEventListener('focusout', (event) => {
    const form = event.target.form
    if ((event.target.type === 'date' || event.target.hasAttribute('${KEPT_MARK}')) && form && sectionOf(form)) {
      event.target.removeAttribute('${KEPT_MARK}')
      queue(form)
    }
  })
  // a chip opened on a read not opened before: says so, clearing its dot, with no reply to show
  main.addEventListener('toggle', (event) => {
    const chip = event.target
    if (!(chip instanceof HTMLDetailsElement) || !chip.open || !chip.dataset.opens) return
    const form = document.getElementById(chip.dataset.opens)
    delete chip.dataset.opens
    chip.querySelector('.dot')?.remove()
    if (!form) return
    fetch(form.getAttribute('action').split('#')[0], {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', '${SAVE_IN_PLACE.header}': '${SAVE_IN_PLACE.value}' },
      body: bodyOf(form),
    }).catch(() => {})
  }, true)
  // a chip's Follow posts its own form, which has nothing typed to compare with what was last saved
  main.addEventListener('click', (event) => {
    const follow = event.target.closest && event.target.closest('details.reads-differently button[form]')
    if (follow) lastSaved.delete(document.getElementById(follow.getAttribute('form')))
  })
  main.addEventListener('submit', (event) => {
    if (!sectionOf(event.target)) return
    event.preventDefault()
    queue(event.target)
  })
})()
`

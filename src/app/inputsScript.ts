/**
 * The Inputs screen's script: it saves each input as the EM changes it, so the screen needs no save buttons (#100).
 *
 * When a field of a form changes (a radio on click; a text, number or date field on leaving it, or on Enter), it posts that
 * form to the route its button posts to, asking to save in place. A save answers with the Inputs screen, whose
 * sections replace these, as a save can change what other sections say (a cadence makes pace per sprint); "Saved"
 * shows in the section saved. A refusal answers with the screen to show again, and only the refused section is
 * replaced, showing why and keeping what was typed. Focus and scroll position stay where they were.
 *
 * "Saved", "Not saved" and a refusal's reason each show in the section's message place (`MESSAGE_PLACE`, spec #641),
 * whose space is kept while it says nothing, so none of them moves the page. It is a status region, so a screen reader
 * announces what it says: a section swapped in keeps the place it replaces, there before it has anything to say, and
 * takes what the reply's place says, so a note on the section saved last goes, and a refusal shows.
 *
 * A refusal waits for its group of fields, the form refused (#647): one answered while the focus is still in that form,
 * as between Pace's Low and High, is held, and said only if the form is still refused once the focus leaves it. A save
 * of the form made meanwhile that isn't refused drops it. A refusal said is the refused fields' description, so a screen
 * reader says it on going back to them; it goes once the form is saved.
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
import { MESSAGE_PLACE } from './lib/inputSection.js'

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

  /** The form posting to \`action\`, as the page holds it now. */
  const formFor = (action) => [...document.forms].find((form) => form.getAttribute('action') === action)

  function refocus(focus, replaced, sent) {
    if (!focus) return
    const form = formFor(focus.action)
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

  /** A section's message place (inputSection.ts): its one status region, in its label column. */
  const placeIn = (section) => section && section.querySelector(':scope > .label > .${MESSAGE_PLACE}')

  /**
   * Refusals held while the focus is in the form refused, by the form's action: each the id of its section, and its
   * reason as the reply's message place said it.
   */
  const held = new Map()
  /** The action of the form whose refusal each message place says, while it says one. */
  const refusedIn = new WeakMap()

  const actionOf = (element) => (element && element.form ? element.form.getAttribute('action') : undefined)
  /** Whether the focus is in the form posting to \`action\`, its group of fields. */
  const inGroup = (action) => actionOf(document.activeElement) === action

  /** Ties the fields of the form posting to \`action\` to \`place\`, as their description: why they were refused. */
  function describe(action, place) {
    const form = formFor(action)
    if (!form) return
    for (const field of form.elements) {
      if (!field.name || field.type === 'hidden' || field.tagName === 'BUTTON') continue
      field.setAttribute('aria-describedby', place.id)
      field.setAttribute('aria-invalid', 'true')
    }
  }

  /** Gives \`element\` the attributes \`from\` has, and only those. */
  function takeAttributes(element, from) {
    for (const { name } of [...element.attributes]) if (!from.hasAttribute(name)) element.removeAttribute(name)
    for (const { name, value } of [...from.attributes]) element.setAttribute(name, value)
  }

  /**
   * Puts the reply's section \`next\` in place of \`now\`, keeping \`now\`'s message place, which then says \`message\`, or
   * else what the reply's place says. A section without one is replaced whole.
   */
  function adopt(now, next, message) {
    const adopted = document.importNode(next, true)
    const place = placeIn(now)
    const said = placeIn(adopted)
    if (!place || !said) {
      now.replaceWith(adopted)
      return adopted
    }
    // the section and its message place stay, so the place is the status region it was; all else is the reply's. What
    // goes is kept in a copy of the section, as a save queued for one of its forms finds the section by it.
    const gone = now.cloneNode(false)
    const label = place.parentElement
    const nextLabel = said.parentElement
    takeAttributes(now, adopted)
    takeAttributes(label, nextLabel)
    while (place.previousSibling) gone.append(place.previousSibling)
    while (place.nextSibling) gone.append(place.nextSibling)
    while (nextLabel.firstChild !== said) label.insertBefore(nextLabel.firstChild, place)
    while (said.nextSibling) label.append(said.nextSibling)
    for (const child of [...now.children]) if (child !== label) gone.append(child)
    for (const child of [...adopted.children]) if (child !== nextLabel) now.append(child)
    say(now, message || { text: said.textContent, className: said.className })
    return now
  }

  /**
   * Says \`message\`'s text in \`section\`'s message place, as its class marks it, or what it says already if it \`keeps\`.
   * Said again, the place is cleared and says it a moment later, as a screen reader hears only a change. A refusal
   * says which form was \`refused\`, whose fields it describes.
   */
  function say(section, { text, className, keeps, refused }) {
    const place = placeIn(section)
    if (!place) return
    if (refused) {
      refusedIn.set(place, refused)
      describe(refused, place)
    } else refusedIn.delete(place)
    if (keeps) return
    place.className = className
    if (place.textContent !== text) {
      place.textContent = text
      return
    }
    if (!text) return
    place.textContent = ''
    setTimeout(() => {
      if (place.textContent === '') place.textContent = text
    })
  }

  /**
   * What the section \`id\` says of its form's refusal, \`reason\`, as the reply to \`sent\` swaps it in: nothing while the
   * focus is still in the form, holding it, unless the place says this form's refusal already, which it keeps; else
   * the reason.
   */
  function refusalSaid(id, sent, reason) {
    const { action } = sent
    if (!inGroup(action)) {
      held.delete(action)
      return { id, ...reason, refused: action }
    }
    held.set(action, { id, reason })
    const place = placeIn(document.getElementById(id))
    const shown = refusedIn.get(place)
    // a reason this form showed already moves nothing to change, and is said again only if it changed
    if (shown === action) return place.textContent === reason.text ? { id, keeps: true, refused: action } : { id, ...reason, refused: action }
    // another form's reason, said in the section's one place, stays
    if (shown) return { id, keeps: true, refused: shown }
    return { id, text: '', className: '${MESSAGE_PLACE}' }
  }

  /** Says the refusal held for the form posting to \`action\`, once the focus has left it. */
  function reveal(action) {
    const refusal = held.get(action)
    if (!refusal || inGroup(action)) return
    held.delete(action)
    const section = document.getElementById(refusal.id)
    if (section) say(section, { ...refusal.reason, refused: action })
  }

  /**
   * Swaps in \`ids\`' sections from the reply to \`sent\`, the save, keeping the focus and scroll position, and what the
   * EM opened in them (Override prices), so a save doesn't fold it under them (spec #641); the section
   * \`saying.id\` says \`saying\`'s message, the others what the reply's say.
   */
  function swap(reply, ids, sent, saying) {
    const focus = focusNow()
    const scroll = window.scrollY
    const replaced = []
    const refused = refusedTyping(sent)
    for (const id of ids) {
      const now = document.getElementById(id)
      const next = reply.getElementById(id)
      if (!now || !next) continue
      const shown = refusedIn.get(placeIn(now))
      // another form's reason stays while that form does: a pace not in use, drawn for its refusal, goes on a save (#709)
      const keeping = shown && shown !== sent.action && formIn(next, shown) ? { id, keeps: true, refused: shown } : undefined
      const opened = openedIn(now)
      const section = adopt(now, next, saying && saying.id === id ? saying : keeping)
      for (const details of section.querySelectorAll('details')) if (opened.has(foldOf(details))) details.open = true
      replaced.push(section)
    }
    for (const [action, typed] of refused) retype(action, typed)
    const header = reply.querySelector('main > header')
    if (header) main.querySelector(':scope > header').replaceWith(document.importNode(header, true))
    for (const form of document.forms) lastSaved.set(form, bodyOf(form))
    refocus(focus, replaced, sent)
    window.scrollTo(window.scrollX, scroll)
    return replaced
  }

  /**
   * Which of its section's \`details\` one is: its class and, where a section shows one of that class for each kind (a
   * price's chip, Agent setups), its \`data-kind\`. A save can add one before another, so not its place among them.
   */
  const foldOf = (details) => details.className + ' ' + (details.dataset.kind || '')

  /** The \`details\` open in \`section\`, each by \`foldOf\`, so a save opens none the EM didn't. */
  const openedIn = (section) => new Set([...section.querySelectorAll('details[open]')].map(foldOf))

  /** A form's fields of typed text, in order: its choices (radios, checkboxes), hidden fields and buttons left out. */
  const typedFields = (form) =>
    [...form.elements].filter((field) => field.name && field.tagName !== 'BUTTON' && !['radio', 'checkbox', 'hidden'].includes(field.type))

  /**
   * What is typed in each form refused, its reason said or held, but the one \`sent\` saves, by its action: a save
   * elsewhere swaps in its section as saved, and the form is still refused, so what was typed in it is put back.
   */
  function refusedTyping(sent) {
    const actions = new Set(held.keys())
    for (const place of main.querySelectorAll('section.input > .label > .${MESSAGE_PLACE}')) if (refusedIn.has(place)) actions.add(refusedIn.get(place))
    actions.delete(sent.action)
    const typing = new Map()
    for (const form of document.forms) {
      const action = form.getAttribute('action')
      if (actions.has(action)) typing.set(action, typedFields(form).map((field) => field.value))
    }
    return typing
  }

  /** Whether \`section\` holds the form posting to \`action\`. */
  const formIn = (section, action) => [...section.querySelectorAll('form')].some((form) => form.getAttribute('action') === action)

  /** Puts \`values\`, as \`refusedTyping\` took them, back into the form posting to \`action\`, field by field. */
  function retype(action, values) {
    const form = formFor(action)
    const fields = form ? typedFields(form) : []
    if (fields.length !== values.length) return
    fields.forEach((field, i) => (field.value = values[i]))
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
        held.delete(sent.action)
        const ids = ['setup-summary', ...[...reply.querySelectorAll('section.input:not(.submits)')].map((section) => section.id)]
        swap(reply, ids, sent, { id, text: 'Saved', className: '${MESSAGE_PLACE} saved' })
      } else {
        const said = placeIn(reply.getElementById(id))
        // a refusal said at the top of its form, as on Agent setups, leaves its place empty
        const reason = said && said.textContent ? { text: said.textContent, className: said.className } : undefined
        swap(reply, [id], sent, reason && placeIn(document.getElementById(id)) ? refusalSaid(id, sent, reason) : undefined)
        lastSaved.delete(form)
      }
    } catch {
      await answered()
      held.delete(sent.action)
      lastSaved.delete(form)
      say(document.getElementById(id), { text: 'Not saved: the Forecaster is not answering. Is it still running?', className: '${MESSAGE_PLACE} error' })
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
    // leaving a form: once its save made by now is answered, and the focus has landed, its refusal held is said
    const action = actionOf(event.target)
    if (!action || actionOf(event.relatedTarget) === action) return
    Promise.all([saving, new Promise((settle) => setTimeout(settle))]).then(() => reveal(action))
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

import { READING_GLOBAL } from './reading.js'

/** The field naming the kind searched, at a step's `searchedChoicesPath`. */
export const KIND_FIELD = 'kind'

/** What a step's script needs of its section (`StepSection`): its id, its find box's field, and where it searches. */
interface FindBox {
  id: string
  findField: string
  searchedChoicesPath: string
}

/** How long the step's script waits after the last key typed before it searches the tracker, in milliseconds. */
const SEARCH_DEBOUNCE_MS = 300

/**
 * A step's script, for `section`: it filters the lists as the EM types in the find box, ignoring case and matching
 * part of a word, as `queryStepView` does for a find submitted without it. A kind searched in the tracker isn't
 * filtered: once typing pauses, its list is asked for again, searched for what is typed (or, cleared, its first 100 as
 * listed), and an answer to anything but the latest search is dropped; until the latest is answered, the reading state
 * shows on the find box, its line just under it in the place kept for it (`READING_PLACE`), so the lists stay put. The
 * lists show as the step opens, before anything is typed, and keep that height as the EM types, so what is below them
 * stays put (#648).
 */
export function queryStepScript({ id, findField, searchedChoicesPath }: FindBox): string {
  return `
(() => {
  const step = document.getElementById('${id}')
  const find = step && step.querySelector('input[name=${findField}]')
  if (!find) return
  const found = step.querySelector('.found')
  const filter = () => {
    const typed = find.value.trim().toLowerCase()
    let any = false
    for (const list of found.querySelectorAll('.kind-list')) {
      let shown = 0
      for (const choice of list.querySelectorAll('form[data-name]')) {
        const matches = list.hasAttribute('data-searched') || choice.dataset.name.includes(typed)
        choice.hidden = !matches
        if (matches) shown += 1
      }
      list.hidden = shown === 0 && !list.querySelector('.error')
      any = any || !list.hidden
    }
    found.querySelector('.none-found').hidden = any || typed === ''
  }
  let timer
  let latest = 0
  let searching
  const search = () => {
    clearTimeout(timer)
    const typed = find.value.trim()
    timer = setTimeout(() => {
      const asked = ++latest
      const lists = [...found.querySelectorAll('.kind-list[data-searched]')]
      if (lists.length > 0) searching = searching || window.${READING_GLOBAL}.readingAt(find.form)
      const reading = searching
      const answered = lists.map((list) => {
        const kind = list.dataset.kind
        const url = '${searchedChoicesPath}?${KIND_FIELD}=' + encodeURIComponent(kind) + '&${findField}=' + encodeURIComponent(typed)
        return fetch(url)
          .then((response) => (response.ok ? response.text() : Promise.reject(response.status)))
          .then((html) => {
            if (asked !== latest) return
            const answered = document.createElement('template')
            answered.innerHTML = html
            const fresh = answered.content.querySelector('.kind-list')
            const current = [...found.querySelectorAll('.kind-list[data-searched]')].find((each) => each.dataset.kind === kind)
            if (fresh && current) current.replaceWith(fresh)
            filter()
          })
          .catch(() => {})
      })
      Promise.all(answered).then(() => {
        if (asked !== latest || searching !== reading) return
        searching = undefined
        if (reading) reading.end()
      })
    }, ${SEARCH_DEBOUNCE_MS})
  }
  find.addEventListener('input', () => {
    // the lists keep the height they had before the first key, so fewer matches leave space beneath them rather than
    // pulling up what is below, and clearing the box moves nothing below it
    if (!found.style.minHeight) found.style.minHeight = found.getBoundingClientRect().height + 'px'
    filter()
    search()
  })
  find.form.addEventListener('submit', (event) => event.preventDefault())
  filter()
})()
`
}

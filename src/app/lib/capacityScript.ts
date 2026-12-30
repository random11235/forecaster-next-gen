import { CAPACITY_OPEN, CAPACITY_OPEN_PATH } from './capacitySection.js'

/** What an entry's effect place says while the script asks for the effects, and when they couldn't be worked out. */
const EFFECT_WAITING = 'Working out its effect…'
const EFFECT_FAILED = 'Its effect couldn’t be worked out.'

/**
 * Marks the page's root on a page that keeps the screen's path in its fragment, as the web build's does (`webMain.ts`):
 * there the script says what it opened or folded with `CAPACITY_SHOWN`, and the page says so in the address, and
 * answers Back, itself.
 */
export const PATH_IN_FRAGMENT = 'data-path-in-fragment'

/** The event the script fires on the document of such a page as it opens or folds the section, its detail the path that shows the screen so. */
export const CAPACITY_SHOWN = 'forecaster:capacity-shown'

/**
 * The Milestone forecast screen's script for its Capacity section (spec #641, #649): it opens and folds in place, with
 * no page load, so nothing on the screen moves but what the section holds.
 *
 * Each entry's effect takes a forecast run of its own, so the screen works it out only with the section open
 * (`milestoneForecastView`). Opened here, the section shows at once, each effect's place kept and saying it is being
 * worked out, and asks for the screen with the section open once, filling each place from its answer; a press while
 * that is on its way asks nothing more, and once the effects are in, nothing is asked again. If they can't be worked
 * out, each place says so, and the section stays open to use: opening it again asks again.
 *
 * The address keeps saying whether it is open, as a history entry of its own, so a reload, Back and a link to it show
 * what they did when opening it loaded the page: Back or Forward opens or folds it in place again, on a page reloaded
 * at an entry it pushed too.
 *
 * The entries' list is a polite live region, busy while the effects are on their way, so a screen reader says them
 * once they are in.
 *
 * Without it, the section still opens, with no effects shown.
 */
export const CAPACITY_SCRIPT = `
(() => {
  const capacity = document.getElementById('capacity')
  // once for each section: a page put in place by another's script may run it twice
  if (!capacity || capacity.hasAttribute('data-in-place')) return
  capacity.setAttribute('data-in-place', '')
  const places = () => [...capacity.querySelectorAll('[data-effect-of]')]
  let shownOpen = capacity.open
  let asking = false
  const list = capacity.querySelector('ul.capacity-entries')
  const pathInFragment = document.documentElement.hasAttribute('${PATH_IN_FRAGMENT}')
  let effectsIn = places().every((place) => place.textContent !== '')

  async function askEffects() {
    if (effectsIn || asking) return
    asking = true
    list.setAttribute('aria-busy', 'true')
    for (const place of places()) place.textContent = ${JSON.stringify(EFFECT_WAITING)}
    let answered = []
    try {
      const response = await fetch(${JSON.stringify(CAPACITY_OPEN_PATH)})
      const reply = new DOMParser().parseFromString(await response.text(), 'text/html')
      if (response.ok) answered = [...reply.querySelectorAll('[data-effect-of]')].filter((place) => place.textContent !== '')
    } catch {
      // the screen not answering: each place says its effect couldn't be worked out
    }
    asking = false
    effectsIn = true
    for (const place of places()) {
      const from = answered.find((other) => other.dataset.effectOf === place.dataset.effectOf)
      if (from) place.replaceChildren(...[...from.childNodes].map((node) => document.importNode(node, true)))
      else place.textContent = ${JSON.stringify(EFFECT_FAILED)}
      effectsIn = effectsIn && from !== undefined
    }
    list.removeAttribute('aria-busy')
  }

  /** Says in the address whether the section is open, as a history entry of its own. */
  function sayInAddress(open) {
    const path = open ? ${JSON.stringify(CAPACITY_OPEN_PATH)} : '/'
    if (pathInFragment) return document.dispatchEvent(new CustomEvent('${CAPACITY_SHOWN}', { detail: path }))
    try {
      history.pushState(null, '', path + '#capacity')
    } catch {
      // a sandboxed frame may refuse; the section still opens, only a reload won't find it so
    }
  }

  /** Back or Forward within the page: the section opens or folds in place, as the address says. */
  function followAddress() {
    shownOpen = new URLSearchParams(location.search).get('${CAPACITY_OPEN.name}') === '${CAPACITY_OPEN.value}'
    capacity.open = shownOpen
  }
  if (!pathInFragment) window.addEventListener('popstate', followAddress)

  capacity.addEventListener('toggle', () => {
    if (capacity.open !== shownOpen) sayInAddress((shownOpen = capacity.open))
    if (capacity.open) askEffects()
  })
})()
`

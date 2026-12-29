import { CAPACITY_OPEN, CAPACITY_OPEN_PATH, EFFECT_FAILED, EFFECT_WAITING } from './capacitySection.js'

/**
 * The event the Capacity script fires on the document as it opens or folds the section, its detail the path that
 * shows the screen so, before saying so in the address itself. A page that keeps the screen's path elsewhere, as the
 * web build keeps it in the fragment (`webMain.ts`), says so there and prevents it.
 */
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
 * what they did when opening it loaded the page: Back opens or folds it in place again.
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
  let worked = places().every((place) => place.textContent !== '')
  let listening = false

  async function askEffects() {
    if (worked || asking) return
    asking = true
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
    worked = true
    for (const place of places()) {
      const from = answered.find((other) => other.dataset.effectOf === place.dataset.effectOf)
      if (from) place.replaceChildren(...[...from.childNodes].map((node) => document.importNode(node, true)))
      else place.textContent = ${JSON.stringify(EFFECT_FAILED)}
      worked = worked && from !== undefined
    }
  }

  /** Says in the address whether the section is open, as a history entry of its own. */
  function address(open) {
    const path = open ? ${JSON.stringify(CAPACITY_OPEN_PATH)} : '/'
    if (!document.dispatchEvent(new CustomEvent('${CAPACITY_SHOWN}', { detail: path, cancelable: true }))) return
    try {
      history.pushState(null, '', path + '#capacity')
    } catch {
      // a sandboxed frame may refuse; the section still opens, only a reload won't find it so
    }
    if (listening) return
    listening = true
    window.addEventListener('popstate', back)
  }

  /** Back or Forward to an entry this script made: the section opens or folds in place, as the address says. */
  function back() {
    if (!capacity.isConnected) return window.removeEventListener('popstate', back)
    shownOpen = new URLSearchParams(location.search).get('${CAPACITY_OPEN.name}') === '${CAPACITY_OPEN.value}'
    capacity.open = shownOpen
  }

  capacity.addEventListener('toggle', () => {
    if (capacity.open !== shownOpen) address((shownOpen = capacity.open))
    if (capacity.open) askEffects()
  })
})()
`

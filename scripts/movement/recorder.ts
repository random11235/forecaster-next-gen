// The movement recorder (spec #641): a script put on every page the browser check opens, before the page's own, that
// notes each visible element's place on the page every frame, with scrolling taken out, and the window's own scroll
// apart. It knows an element by where it sits and what it says, not by its node, so it knows an element again after its
// section has been replaced, and after a page load: what it has recorded is kept in session storage as the page goes.
// While it records it also holds back each reply to the page's `fetch` by `delayMs`, so waiting states show.
// An element whose key changes as it moves (its own text, or an ancestor's up to the nearest id, changed) is seen as one
// gone and one added, neither a mover: a move missed, never one made up.

/** A frame: when it was drawn, the window's scroll then, and whether it is the first of a page just loaded. */
export interface Frame {
  t: number
  scroll: [number, number]
  load: 0 | 1
}

/** An element's place changed in frame `[0]`: its key, and its new place on the page, or null once it has gone. */
export type Change = [number, string, number | null, number | null]

/** What the recorder gives back: its frames, each change to an element's place, and each element's parent's key. */
export interface Recording {
  frames: Frame[]
  changes: Change[]
  /** Each key's parent's key, as first seen. */
  parents: Record<string, string>
  /** The keys in the order first seen, which is the page's order at the start. */
  order: string[]
}

/** The name the recorder's controls are on, on the page's window. */
export const RECORDER_GLOBAL = 'forecasterMovement'

export const RECORDER_SCRIPT = `(() => {
  const STORE = 'forecaster-movement'
  const SKIP = new Set(['script', 'style', 'template', 'noscript', 'br', 'wbr'])
  let state = null
  try { state = JSON.parse(sessionStorage.getItem(STORE) || 'null') } catch {}
  let firstFrame = true
  let changedAt = performance.now()
  let pending = 0

  const realFetch = window.fetch.bind(window)
  const held = (settle) => new Promise((resolve) => setTimeout(resolve, state ? state.delayMs : 0)).then(settle)
  window.fetch = (...args) => {
    if (!state || !state.delayMs) return realFetch(...args)
    pending += 1
    return realFetch(...args)
      .then((reply) => held(() => reply), (error) => held(() => Promise.reject(error)))
      .finally(() => { pending -= 1 })
  }

  const ownText = (element) => {
    let text = ''
    for (const node of element.childNodes) if (node.nodeType === 3) text += node.textContent
    return text.replace(/\\s+/g, ' ').trim().slice(0, 40)
  }
  const descriptor = (element) => {
    let described = element.localName
    const name = element.getAttribute('name')
    if (name) described += '[name=' + name + ']'
    if (element.localName === 'input' && (element.type === 'radio' || element.type === 'checkbox')) described += '[value=' + element.value + ']'
    const text = ownText(element)
    if (text) described += ' "' + text + '"'
    return described
  }
  /** An element's key: the path to it from its nearest ancestor with an id, each step named by what it is and says. */
  const keyOf = (element, keys) => {
    if (keys.has(element)) return keys.get(element)
    let key
    if (element.id) key = '#' + element.id
    else if (element === document.body || !element.parentElement) key = element.localName
    else {
      const described = descriptor(element)
      let nth = 0
      for (let sibling = element.previousElementSibling; sibling; sibling = sibling.previousElementSibling)
        if (!sibling.id && descriptor(sibling) === described) nth += 1
      key = keyOf(element.parentElement, keys) + ' > ' + described + (nth ? ':' + nth : '')
    }
    keys.set(element, key)
    return key
  }

  function frame() {
    if (!state) return
    const recording = state.recording
    const index = recording.frames.length
    const scroll = [Math.round(window.scrollX), Math.round(window.scrollY)]
    const before = recording.frames[index - 1]
    if (firstFrame || !before || before.scroll[0] !== scroll[0] || before.scroll[1] !== scroll[1]) changedAt = performance.now()
    recording.frames.push({ t: Date.now(), scroll, load: firstFrame ? 1 : 0 })
    firstFrame = false
    const keys = new Map()
    const seen = new Map()
    for (const element of document.body ? document.body.getElementsByTagName('*') : []) {
      if (SKIP.has(element.localName)) continue
      const box = element.getBoundingClientRect()
      if (box.width === 0 && box.height === 0) continue
      if (!element.checkVisibility({ visibilityProperty: true })) continue
      const key = keyOf(element, keys)
      if (seen.has(key)) continue
      seen.set(key, [Math.round(box.left + window.scrollX), Math.round(box.top + window.scrollY)])
      if (!(key in recording.parents)) {
        recording.parents[key] = element.parentElement ? keyOf(element.parentElement, keys) : ''
        recording.order.push(key)
      }
    }
    const last = state.last
    for (const [key, place] of seen) {
      const was = last[key]
      if (was && was[0] === place[0] && was[1] === place[1]) continue
      recording.changes.push([index, key, place[0], place[1]])
      last[key] = place
      changedAt = performance.now()
    }
    for (const key of Object.keys(last)) {
      if (seen.has(key)) continue
      recording.changes.push([index, key, null, null])
      delete last[key]
      changedAt = performance.now()
    }
    requestAnimationFrame(frame)
  }

  addEventListener('pagehide', () => {
    if (state) sessionStorage.setItem(STORE, JSON.stringify(state))
  })
  window.${RECORDER_GLOBAL} = {
    /** Starts recording afresh, holding each reply back by \`delayMs\`. */
    start(delayMs) {
      state = { delayMs, recording: { frames: [], changes: [], parents: {}, order: [] }, last: {} }
      firstFrame = false
      requestAnimationFrame(frame)
    },
    /** How long nothing has moved, in ms, and how many replies are on their way. */
    quiet() {
      return { ms: Math.round(performance.now() - changedAt), pending, recording: !!state }
    },
    /** Stops, giving back the recording as JSON. */
    stop() {
      const recording = state && state.recording
      state = null
      sessionStorage.removeItem(STORE)
      return JSON.stringify(recording)
    },
  }
  if (state) requestAnimationFrame(frame)
})()
`

/**
 * The local build's reading state (#576): its pages submit forms and follow links in full, so the page goes only once
 * the answer arrives. This page script starts the shared reading state (`reading.ts`) at the part of the screen a submit
 * or a link of the app's own changes, as the browser starts to navigate: the same delay, text and repeat-press rule as
 * the web build's in-place path. A press in a part already reading is dropped, so it sends no second request. A page
 * the browser shows again from its back-forward cache (`pageshow`) is no longer reading: its reads went with the page
 * it left for. Nor is a page whose loading the EM stops with Esc, so its part can be pressed again; the browser's Stop
 * button tells the page nothing, so a page stopped by it stays reading until it is loaded again.
 *
 * A submit or link whose default a script has prevented is left alone: the Inputs screen's in-place saves, the steps'
 * and candidates' own fetches, and the web build's page (`webMain.ts`), which answers them in place and shows the
 * state itself. So the web build's pages carry this script too, and it does nothing there. It shows no rate-limited
 * wait: a full submit hears nothing from the server until its answer.
 *
 * It runs after `READING_SCRIPT`, which puts the piece on the page, and is set up once, however often it runs.
 */
import { BUSY, READING_GLOBAL } from './reading.js'

/** The page script; its listeners are the document's, so they hear a submit or click after the screen's own scripts' on `main`. */
export const READING_ON_SUBMIT_SCRIPT = `
(() => {
  const reading = window.${READING_GLOBAL}
  if (!reading || window.${READING_GLOBAL}OnSubmit) return
  window.${READING_GLOBAL}OnSubmit = true
  /** The reads started on this page, ended by the page going, or cancelled (\`cancelAll\`). */
  const started = []
  const cancelAll = () => started.splice(0).forEach((read) => read.cancel())

  /** Whether going to \`href\` loads a page of the app's: not another site's, nor a place on this page. */
  function loadsHere(href) {
    const url = new URL(href, location.href)
    const here = new URL(location.href)
    return url.origin === here.origin && !(url.hash && url.pathname === here.pathname && url.search === here.search)
  }

  /** Starts the read \`control\` starts as the page navigates; drops the navigation where its part is reading already. */
  function startReading(event, control, sent) {
    const read = reading.readAt(control, sent)
    if (read === '${BUSY}') event.preventDefault()
    else if (read) started.push(read)
  }

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const link = event.target.closest && event.target.closest('a[href]')
    if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download') || !loadsHere(link.href)) return
    startReading(event, link)
  })

  document.addEventListener('submit', (event) => {
    const form = event.target
    const submitter = event.submitter && event.submitter !== form ? event.submitter : undefined
    const action = (submitter && submitter.getAttribute('formaction')) || form.action
    if (event.defaultPrevented || (form.target && form.target !== '_self') || !loadsHere(action)) return
    const sent = new URLSearchParams([...new FormData(form, submitter)].map(([name, value]) => [name, String(value)]))
    startReading(event, form, sent)
  })

  window.addEventListener('pageshow', cancelAll)
  // Esc stops the page loading, as the browser's Stop does
  document.addEventListener('keydown', (event) => event.key === 'Escape' && cancelAll())
})()
`

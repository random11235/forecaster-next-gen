/**
 * The reading state (spec #573): while a read of the tracker is in flight, the part of the screen that will change says
 * so, at the place the EM acted. Every place that reads uses this one piece, the page script that puts it on the page
 * (`READING_SCRIPT`), run with the Inputs screen's script: the web build's page script (`webMain.ts`) and the screen's
 * own scripts reach it as the page's `READING_GLOBAL` (`readingOf`). A control pressed starts reading at the part of the
 * screen it changes, saying what it reads (`readAt`); a script asking of its own starts reading at the part its answer
 * replaces (`readingAt`); either way the caller ends it. The local build's full submits and links start it as the page
 * navigates (`readingOnSubmit.ts`), and cancel it on a page shown again from the back-forward cache. It knows nothing
 * of screens: `app/` marks what each control reads (`READS`).
 *
 * The area is marked `aria-busy` at once; a `role="status"` line, empty until then, says "Reading `<query>` from
 * <tracker>…" beside the scanning ticket glyph only once the read has run `SHOWS_AFTER_MS`, so a quick read shows
 * nothing; once shown, it stays at least `STAYS_MS`, so it doesn't flicker. Reads at one area at once each have their
 * line, the area busy until the last ends. Its motion is the shell's stylesheet's (`READING_STYLE`), CSS keyframes and
 * no script, so the page's CSP needs nothing new. It is a page script, not a module the page's bundle holds, so the
 * local build's pages, which have no bundle, run the same piece.
 */

/** How long a read runs before its line shows: a quicker one shows nothing. */
const SHOWS_AFTER_MS = 300
/** How long the line stays at least, once shown. */
const STAYS_MS = 400

/**
 * What `app/` renders on the page to say what a control reads: the area that will change names the tracker read
 * (`area`), and holds the element its line goes in (`line`), if not at its end; a form names the query it reads, as
 * written (`query`) or as the field named sends it (`field`). A control in an area with no query reads "from" the
 * tracker. A field whose save reads the tracker says when (`when`): `changed`, or set `earlier` than it was.
 */
export const READS = {
  area: 'data-reads',
  line: 'data-reads-line',
  query: 'data-reads-query',
  field: 'data-reads-field',
  when: 'data-reads-when',
} as const

/** A read in flight. */
export interface Reading {
  /** Ends it, once its line, if shown, has stayed `STAYS_MS`: the area is no longer busy, and its line is gone. */
  end(): Promise<void>
  /**
   * Ends it at once, its line gone though it may not have stayed `STAYS_MS`: for a page the browser shows again from its
   * back-forward cache, the read it started gone with the navigation it left for.
   */
  cancel(): void
}

/** A control pressed in a part of the screen already reading: the press does nothing. */
export const BUSY = 'busy'

/** The piece, as the page's scripts reach it. */
export interface ReadingPiece {
  /**
   * The read `control` starts, pressed (a form submitted with the fields `sent`), where `app/` marks it as reading the
   * tracker (`READS`): saying the query its form names, or that `sent` sends for the field it names. `BUSY` where its
   * part of the screen is reading already; none where it reads nothing.
   */
  readAt(control: Element, sent?: URLSearchParams): Reading | typeof BUSY | undefined
  /**
   * The read a script starts of its own at `area`, the part its answer replaces, saying `queries`, where it reads any,
   * and the tracker `app/` marks it within; none where it is within none.
   */
  readingAt(area: Element, queries?: readonly string[]): Reading | undefined
}

/** The name the page's scripts reach the piece by: `window.forecasterReading`. */
export const READING_GLOBAL = 'forecasterReading'

/** The piece on `window`'s page; none on a page whose script doesn't hold it, which has nothing reading. */
export const readingOf = (window: object): ReadingPiece | undefined =>
  READING_GLOBAL in window ? (window as { [READING_GLOBAL]: ReadingPiece })[READING_GLOBAL] : undefined

/** The scanning ticket: the app's ticket shape, a line sweeping across it (`READING_STYLE`). */
const SCANNING_TICKET =
  '<svg class="glyph" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">' +
  '<path class="ticket" d="M1.5 4.5h13v2a1.5 1.5 0 0 0 0 3v2h-13v-2a1.5 1.5 0 0 0 0-3z"/>' +
  '<path class="scan" d="M3.5 5.5v5"/></svg>'

/** The piece, as a page script: put on the page once, however many of the screen's scripts hold it. */
export const READING_SCRIPT = `
(() => {
  if (window.${READING_GLOBAL}) return
  const BUSY = '${BUSY}'
  /** How many reads are in flight at each area: it is busy until the last ends. */
  const reads = new WeakMap()

  /** Starts a read at \`area\`, saying \`queries\` read from \`tracker\` once it has run ${SHOWS_AFTER_MS} ms. */
  function start(area, tracker, queries) {
    const document = area.ownerDocument
    reads.set(area, (reads.get(area) || 0) + 1)
    area.setAttribute('aria-busy', 'true')
    // the status region is in place before it says anything, so a screen reader hears what it comes to say
    const line = document.createElement('p')
    line.className = 'reading-state'
    line.setAttribute('role', 'status')
    ;(area.querySelector('[${READS.line}]') || area).append(line)
    let stayed
    const shows = setTimeout(() => {
      line.innerHTML = '${SCANNING_TICKET}'
      line.append('Reading ')
      queries.forEach((query, at) => {
        const code = document.createElement('code')
        code.textContent = query
        line.append(...(at === 0 ? [] : [', ']), code)
      })
      line.append((queries.length === 0 ? '' : ' ') + 'from ' + tracker + '…')
      stayed = new Promise((resolve) => setTimeout(resolve, ${STAYS_MS}))
    }, ${SHOWS_AFTER_MS})
    let ended = false
    function cancel() {
      clearTimeout(shows)
      if (ended) return
      ended = true
      line.remove()
      reads.set(area, reads.get(area) - 1)
      if (reads.get(area) === 0) area.removeAttribute('aria-busy')
    }
    return {
      async end() {
        clearTimeout(shows)
        await stayed
        cancel()
      },
      cancel,
    }
  }

  function readingAt(area, queries = []) {
    const tracker = area.closest('[${READS.area}]')
    return tracker ? start(area, tracker.getAttribute('${READS.area}'), queries) : undefined
  }

  function readAt(control, sent) {
    if (control.closest('[aria-busy="true"]')) return BUSY
    const area = control.closest('[${READS.area}]')
    if (!area) return undefined
    const form = control.closest('form')
    const field = form && form.getAttribute('${READS.field}')
    const query = (form && form.getAttribute('${READS.query}')) || (field && sent && sent.get(field))
    return readingAt(area, query ? [query] : [])
  }

  window.${READING_GLOBAL} = Object.freeze({ readAt, readingAt })
})()
`

/**
 * The reading line's look, in the shell's stylesheet: the glyph in the 1b tokens, its scan line sweeping across the
 * ticket about once a second, by `transform` and `opacity` alone, and standing still where the EM asks for reduced motion.
 */
export const READING_STYLE = `
    .reading-state { margin: 0; font-size: 13px; line-height: 1.45; color: var(--muted); overflow-wrap: anywhere; }
    .reading-state .glyph { vertical-align: -3px; margin-right: 6px; }
    .reading-state .glyph .ticket { fill: var(--bar-light); stroke: var(--link); stroke-width: 1; }
    .reading-state .glyph .scan { fill: none; stroke: var(--link); stroke-width: 1.25; animation: reading-scan 1s linear infinite; }
    @keyframes reading-scan {
      0% { transform: translateX(0); opacity: 0; }
      15%, 85% { opacity: 1; }
      100% { transform: translateX(9px); opacity: 0; }
    }
    @media (prefers-reduced-motion: reduce) {
      .reading-state .glyph .scan { animation: none; }
    }
    .setup-summary > .reading-state { flex-basis: 100%; }
`

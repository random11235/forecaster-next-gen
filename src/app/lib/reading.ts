/**
 * The reading state (spec #573): while a read of the tracker is in flight, the part of the screen that will change says
 * so, at the place the EM acted. Every place that reads uses this one piece: a control pressed starts reading at the part
 * of the screen it changes, saying what it reads (`readAt`), and the caller ends it. It knows nothing of screens: `app/`
 * marks what each control reads (`READS`).
 *
 * The area is marked `aria-busy` at once; a `role="status"` line, empty until then, says "Reading `<query>` from
 * <tracker>…" beside the scanning ticket glyph only once the read has run `SHOWS_AFTER_MS`, so a quick read shows
 * nothing; once shown, it stays at least `STAYS_MS`, so it doesn't flicker. Its motion is the shell's stylesheet's
 * (`READING_STYLE`), CSS keyframes and no script, so the page's CSP needs nothing new.
 */

/** How long a read runs before its line shows: a quicker one shows nothing. */
const SHOWS_AFTER_MS = 300
/** How long the line stays at least, once shown. */
const STAYS_MS = 400

/**
 * What `app/` renders on the page to say what a control reads: the area that will change names the tracker read
 * (`area`), and holds the element its line goes in (`line`), if not at its end; a form names the query it reads, as
 * written (`query`) or as the field named sends it (`field`). A control in an area with no query reads "from" the tracker.
 */
export const READS = { area: 'data-reads', line: 'data-reads-line', query: 'data-reads-query', field: 'data-reads-field' } as const

/** What a read says it reads: the tracker's name, and the query, where the action reads one. */
export interface ReadingText {
  tracker: string
  query?: string | undefined
}

/** A read in flight. */
export interface Reading {
  /** Ends it, once its line, if shown, has stayed `STAYS_MS`: the area is no longer busy, and its line is gone. */
  end(): Promise<void>
}

/** A control pressed in a part of the screen already reading: the press does nothing. */
export const BUSY = 'busy'

/**
 * The read `control` starts, pressed (a form submitted with the fields `sent`), where `app/` marks it as reading the
 * tracker (`READS`): saying the query its form names, or that `sent` sends for the field it names. `BUSY` where its part
 * of the screen is reading already; none where it reads nothing.
 */
export function readAt(control: Element, sent?: URLSearchParams): Reading | typeof BUSY | undefined {
  if (control.closest('[aria-busy="true"]')) return BUSY
  const area = control.closest(`[${READS.area}]`)
  if (!area) return undefined
  const form = control.closest('form')
  const field = form?.getAttribute(READS.field)
  const query = form?.getAttribute(READS.query) ?? (field ? sent?.get(field) : undefined)
  return startReading(area, { tracker: area.getAttribute(READS.area) ?? '', query: query ?? undefined })
}

/** The scanning ticket: the app's ticket shape, a line sweeping across it (`READING_STYLE`). */
const SCANNING_TICKET =
  '<svg class="glyph" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">' +
  '<path class="ticket" d="M1.5 4.5h13v2a1.5 1.5 0 0 0 0 3v2h-13v-2a1.5 1.5 0 0 0 0-3z"/>' +
  '<path class="scan" d="M3.5 5.5v5"/></svg>'

/** Starts a read at `area`, saying `text` once it has run `SHOWS_AFTER_MS`. */
function startReading(area: Element, { tracker, query }: ReadingText): Reading {
  const document = area.ownerDocument
  area.setAttribute('aria-busy', 'true')
  // the status region is in place before it says anything, so a screen reader hears what it comes to say
  const line = document.createElement('p')
  line.className = 'reading'
  line.setAttribute('role', 'status')
  ;(area.querySelector(`[${READS.line}]`) ?? area).append(line)
  let stayed: Promise<void> | undefined
  const shows = setTimeout(() => {
    line.innerHTML = SCANNING_TICKET
    if (query) {
      const code = document.createElement('code')
      code.textContent = query
      line.append('Reading ', code, ` from ${tracker}…`)
    } else line.append(`Reading from ${tracker}…`)
    stayed = new Promise((resolve) => setTimeout(resolve, STAYS_MS))
  }, SHOWS_AFTER_MS)
  const clear = (): void => {
    line.remove()
    area.removeAttribute('aria-busy')
  }
  return {
    async end() {
      clearTimeout(shows)
      await stayed
      clear()
    },
  }
}

/**
 * The reading line's look, in the shell's stylesheet: the glyph in the 1b tokens, its scan line sweeping across the
 * ticket about once a second, by `transform` and `opacity` alone, and standing still where the EM asks for reduced motion.
 */
export const READING_STYLE = `
    .reading { margin: 0; font-size: 13px; line-height: 1.45; color: var(--muted); overflow-wrap: anywhere; }
    .reading .glyph { vertical-align: -3px; margin-right: 6px; }
    .reading .glyph .ticket { fill: var(--bar-light); stroke: var(--link); stroke-width: 1; }
    .reading .glyph .scan { fill: none; stroke: var(--link); stroke-width: 1.25; animation: reading-scan 1s linear infinite; }
    @keyframes reading-scan {
      0% { transform: translateX(0); opacity: 0; }
      15%, 85% { opacity: 1; }
      100% { transform: translateX(9px); opacity: 0; }
    }
    @media (prefers-reduced-motion: reduce) {
      .reading .glyph .scan { animation: none; }
    }
    .setup-summary > .reading { flex-basis: 100%; }
`

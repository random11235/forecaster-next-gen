/**
 * The web build's page script (#114): the whole app in one page, with no server. It answers what the server would
 * itself: a link or form shows the screen the app answers with, and the Inputs screen's saves (`fetch`, see
 * `inputsScript.ts`) are answered here too. The screen's path is kept in the URL's fragment, so a reload or the back
 * button finds it again. The EM's data stays in their browser's storage, where the page left at the old Pages address
 * may hand it over (`pagesMove.ts`). Served by the Worker (#543), the page opens from that storage at once, then asks its
 * backend whether the EM is signed in with GitHub (spec #399, story 23), and leaves the backend's own paths, `/api/*`, to the browser: Disconnect among them (#547), which
 * sends the page back here to remove the connection from the browser's storage.
 */
import { openWebStorage } from '../storage/webStorage.js'
import { KEPT_MARK, SAVE_IN_PLACE } from './inputsScript.js'
import { systemClock, type Request } from './appContext.js'
import { openAppCosting } from './costing.js'
import { openAppExporting } from './exporting.js'
import { openWebApp, type Page, type WebApp } from './webApp.js'
import type { Disconnected, SignIn } from './signInSection.js'
import { CONNECT_PATHS } from './connectSection.js'
import { CAPACITY_SHOWN, PATH_IN_FRAGMENT } from './lib/capacityScript.js'
import { receiveMove } from './pagesMove.js'
import { proxiedConnector } from './proxiedConnector.js'
import { signInConnecting } from '../forecast/index.js'
import { BUSY, readingOf, type Reading } from './lib/reading.js'
import { sleep, type Wait } from '../connectors/remote.js'

// opened by the page left at the old Pages address, take the EM's data it hands over (#542): set up before the first
// screen shows, which saves the team it opens on
receiveMove(window, browserStorage())

// back from installing the Forecaster app, GitHub's redirect to the page's root (the App's Setup URL) says whether the
// install waits for an admin (#544); back from Disconnect, the backend's redirect says whether GitHub took back the
// Forecaster's access (#547): the page opens on the Connect step instead, its URL cleared of the query
const query = new URLSearchParams(location.search)
const fromInstall = query.get('setup_action')
const disconnectedAs = query.get('disconnected')
const disconnected: Disconnected | undefined = disconnectedAs === null ? undefined : disconnectedAs === 'revoked' ? 'revoked' : 'unrevoked'
if (fromInstall !== null || disconnected !== undefined) {
  try {
    history.replaceState(null, '', `${location.pathname}#/inputs`)
  } catch {
    // a sandboxed frame may refuse; the Connect step still shows
  }
}

const storage = openWebStorage(browserStorage())
// costing fetches prices from the page, with the browser's own fetch, before the app answers its own paths with it below;
// a build without cost opens none
const costing = openAppCosting(storage, window.fetch.bind(window), systemClock())
// a build without the export opens none
const exporting = openAppExporting()
const browserFetch = window.fetch.bind(window)
/**
 * How the proxy's rate limit is waited out (#577): by the reading piece (`reading.ts`), the page's reads in flight
 * counting the wait down as it runs; on a timer, where the screen's script holds no piece. The wait is the proxy's,
 * shared by every read, so it isn't one read's.
 */
const waitCountingDown: Wait = (ms) => readingOf(window)?.waiting(ms) ?? sleep(ms)
// served with its backend, the setup steps read GitHub through its proxy (#545); the shared file has none
const connecting = signInConnecting({ connections: storage, queries: storage, setup: storage, connector: proxiedConnector(browserFetch, waitCountingDown) })

/**
 * The app as the backend has answered: connecting and exporting, where it answered whether the EM is signed in; not,
 * where it can't: the shared HTML file has no Export page (spec #627).
 */
const opened = (signIn: SignIn | undefined): WebApp =>
  openWebApp({ storage, ...(costing && { costing }), ...(signIn && { signIn, connecting, ...(exporting && { exporting }) }) })

/** Whether the page opens connecting before the backend answers: where this browser keeps a connection. */
const openedUnanswered = connectedBefore()
/**
 * The app, opened at once, before the backend answers, so the Milestone forecast screen opens from the saved reads
 * without a network call (spec #399, story 23): connecting, where this browser keeps a connection, the backend's answer
 * not yet in; once it answers, opened again on what it says.
 */
let app: WebApp = opened(openedUnanswered ? { signedIn: false, unanswered: true, ...signInHere() } : undefined)
/** The path of the screen on show. */
let shownPath = ''

/** The browser's storage, if it gives any: reading `localStorage` throws where site data is blocked. */
function browserStorage(): globalThis.Storage | undefined {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

/**
 * Whether the EM is signed in, as the Worker's backend says, with the Forecaster app's page it names (#544); and whether
 * GitHub sent the EM back with an install waiting for an admin, and the browser blocks cookies. None where the page has
 * no backend to ask (a shared file, or a host that serves no `/api/*`), or it can't answer now.
 */
async function signInOf(): Promise<SignIn | undefined> {
  try {
    const answer = await browserFetch('/api/auth/session', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
    const body: unknown = answer.ok ? await answer.json() : undefined
    if (typeof body !== 'object' || body === null || !('signedIn' in body) || typeof body.signedIn !== 'boolean') return undefined
    const app = 'app' in body && typeof body.app === 'string' && body.app.startsWith('https://github.com/apps/') ? { app: body.app } : {}
    const installRequested = fromInstall === 'request' ? { installRequested: true } : {}
    return { signedIn: body.signedIn, ...app, ...installRequested, ...signInHere() }
  } catch {
    return undefined
  }
}

/** What the page knows of signing in without asking the backend: whether the browser blocks cookies, and what Disconnect came to. */
function signInHere(): Pick<SignIn, 'cookiesBlocked' | 'disconnected'> {
  return { ...(!window.navigator.cookieEnabled && { cookiesBlocked: true }), ...(disconnected && { disconnected }) }
}

/** Whether this browser keeps a connection to a tracker, made on this page: then the forecast may follow its saved reads. */
function connectedBefore(): boolean {
  try {
    return storage.teams().some(({ id }) => storage.connection(id) !== undefined)
  } catch {
    // storage this version can't read: the app says so on each screen
    return false
  }
}

/** Whether `path` is the page's own, which the app answers, rather than the backend's, which the browser asks. */
const answeredHere = (path: string | null | undefined): path is string => path?.startsWith('/') === true && !path.startsWith('/api/')

const pathOf = (href: string): string => href.split('#')[0]!
const fragmentOf = (href: string): string | undefined => href.split('#')[1]

function pathInUrl(): string {
  const path = location.hash.slice(1)
  return path.startsWith('/') ? path : '/'
}

/** Puts the page in place of this one, running its scripts, and scrolls to `fragment` if it has it. */
function render(page: Page, fragment: string | undefined): void {
  const next = new DOMParser().parseFromString(page.html, 'text/html')
  // Capacity's script hands the address to this page (`CAPACITY_SHOWN`), which keeps the path in its fragment
  document.documentElement.setAttribute(PATH_IN_FRAGMENT, '')
  document.head.replaceWith(document.importNode(next.head, true))
  document.body.replaceWith(document.importNode(next.body, true))
  // a script brought in from a parsed page doesn't run; one made here does
  for (const parsed of document.body.querySelectorAll('script')) {
    const script = document.createElement('script')
    script.textContent = parsed.textContent
    parsed.replaceWith(script)
  }
  // a page with no path (a failed post) leaves the URL as it was
  if (page.path !== undefined && page.path !== pathInUrl()) {
    try {
      history.pushState(null, '', `#${page.path}`)
    } catch {
      // a sandboxed frame may refuse; the screen still shows, only a reload won't find it
    }
  }
  shownPath = page.path ?? shownPath
  const target = fragment && document.getElementById(fragment)
  if (target) target.scrollIntoView()
  else window.scrollTo(0, 0)
}

/**
 * Puts in place, from `page`, the parts of the screen on show that follow whether the EM is signed in (`data-sign-in`),
 * keeping the rest as the EM left it, as the Inputs screen's saves do (`inputsScript.ts`): text typed and not yet saved,
 * what is open, focus and scroll (spec #399, story 23).
 */
function renderSignIn(page: Page): void {
  const next = new DOMParser().parseFromString(page.html, 'text/html')
  for (const now of document.querySelectorAll<HTMLElement>('[data-sign-in]')) {
    const part = next.querySelector(`[data-sign-in="${now.dataset.signIn}"]`)
    if (!part || !now.isConnected) continue
    const adopted = document.importNode(part, true)
    if (now.tagName === 'DETAILS') adopted.toggleAttribute('open', now.hasAttribute('open'))
    const focused = document.activeElement
    const at = focused && now.contains(focused) ? pathTo(now, focused) : undefined
    now.replaceWith(adopted)
    if (at) (at.reduce<Element | undefined>((element, index) => element?.children[index], adopted) as HTMLElement | undefined)?.focus()
  }
}

/** Where `element` is within `root`: the index among its parent's children of each element down to it. */
const pathTo = (root: Element, element: Element): number[] =>
  element === root || !element.parentElement ? [] : [...pathTo(root, element.parentElement), [...element.parentElement.children].indexOf(element)]

/**
 * Puts `page` in place whole, keeping what the EM did on the screen it replaces, as the Inputs screen's saves do
 * (`inputsScript.ts`): text typed and not yet saved, focus and scroll.
 */
function renderKeeping(page: Page): void {
  // as KEPT_MARK says: text a save in flight sent isn't kept; the text kept is put back marked, before focusing
  const typed = typedFields().filter((field) => field.value !== field.defaultValue && field.value !== sentFor(field))
  const values = new Map(typed.map((field) => [fieldKey(field), field.value]))
  const focused = document.activeElement
  const focusedKey = focused?.matches('input, textarea') ? fieldKey(focused as HTMLInputElement) : focused?.id ? `#${focused.id}` : undefined
  const { scrollX, scrollY } = window
  render(page, undefined)
  for (const field of typedFields()) {
    const value = values.get(fieldKey(field))
    if (value !== undefined) {
      field.value = value
      field.setAttribute(KEPT_MARK, '')
    }
    if (fieldKey(field) === focusedKey) field.focus()
  }
  if (focusedKey?.startsWith('#')) document.getElementById(focusedKey.slice(1))?.focus()
  window.scrollTo(scrollX, scrollY)
}

/** The screen's fields the EM types in. */
const typedFields = (): (HTMLInputElement | HTMLTextAreaElement)[] => [
  ...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input:not([type="hidden"], [type="radio"], [type="checkbox"]), textarea'),
]

/** The fields of each save in flight, by the path it posts to: what the screen's script sent, its reply not yet back. */
const inFlight = new Map<string, URLSearchParams>()

/** What the save in flight for `field`'s form sent for it, if any. */
const sentFor = (field: HTMLInputElement | HTMLTextAreaElement): string | undefined =>
  inFlight.get(pathOf(field.form?.getAttribute('action') ?? ''))?.get(field.name) ?? undefined

/** A field as the screen names it, the same on the screen shown again: its form's action, and its name. */
const fieldKey = (field: HTMLInputElement | HTMLTextAreaElement): string => `${field.form?.getAttribute('action') ?? ''} ${field.name}`

/** The screen showing, or about to: the latest asked for. */
let showing: Promise<void> = Promise.resolve()
/** How many screens the page has been asked for: one asked for later shows in place of an answer on its way. */
let asks = 0

/**
 * Shows the screen the app answers `request` with, at `fragment`; asked by a control that reads the tracker, the
 * reading state shows at it meanwhile (`reading.ts`, put on the page by the screen's script), ending as the screen, or
 * the one saying the read failed, shows.
 */
const show = (request: Request, fragment?: string, reading?: Reading): Promise<void> => {
  asks += 1
  return (showing = (async () => render(await (reading ? readFor(app.show(request), reading) : app.show(request)), fragment))())
}

/** The page `answer` gives, once `reading` has ended, answered or failed. */
async function readFor(answer: Promise<Page>, reading: Reading): Promise<Page> {
  try {
    return await answer
  } finally {
    await reading.end()
  }
}

/** Waits until no screen is on its way, so one asked of the app as it was opened before is in place. */
async function shown(): Promise<void> {
  for (let latest = showing; ; latest = showing) {
    await latest
    if (latest === showing) return
  }
}

document.addEventListener('click', (event) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const link = (event.target as Element).closest('a[href]')
  const href = link?.getAttribute('href')
  if (!link || !answeredHere(href)) return
  event.preventDefault()
  const reading = readingOf(window)?.readAt(link)
  if (reading !== BUSY) void show({ method: 'GET', path: pathOf(href) }, fragmentOf(href), reading)
})

// the Inputs screen's script saves its own forms, and has already taken their submits
document.addEventListener('submit', (event) => {
  const form = event.target as HTMLFormElement
  const action = form.getAttribute('action')
  if (event.defaultPrevented || !answeredHere(action)) return
  event.preventDefault()
  const fields = new URLSearchParams([...new FormData(form, event.submitter)].map(([name, value]): [string, string] => [name, String(value)]))
  const reading = readingOf(window)?.readAt(form, fields)
  if (reading !== BUSY) void show({ method: 'POST', path: pathOf(action), form: fields }, fragmentOf(action), reading)
})

// Capacity, opened or folded in place by its script (`capacityScript.ts`), says so here, where the page keeps the
// screen's path, as a history entry of its own: Back shows the screen as it was, as a link followed does
document.addEventListener(CAPACITY_SHOWN, (event) => {
  const path = (event as CustomEvent<string>).detail
  try {
    history.pushState(null, '', `#${path}`)
  } catch {
    // a sandboxed frame may refuse; the section still opens, only a reload won't find it so
  }
  shownPath = path
})

window.addEventListener('popstate', () => {
  if (pathInUrl() !== shownPath) void show({ method: 'GET', path: pathInUrl() })
})

window.fetch = async (input, init) => {
  if (typeof input !== 'string' || !answeredHere(input)) return browserFetch(input, init)
  const headers = new Headers(init?.headers)
  const form = new URLSearchParams(typeof init?.body === 'string' ? init.body : '')
  const request: Request = {
    method: init?.method ?? 'GET',
    path: pathOf(input),
    form,
    saveInPlace: headers.get(SAVE_IN_PLACE.header) === SAVE_IN_PLACE.value,
  }
  if (request.method === 'POST') inFlight.set(request.path, form)
  try {
    return await answered(request)
  } finally {
    if (inFlight.get(request.path) === form) inFlight.delete(request.path)
  }
}

/** The reply to `request`, which the page's script fetched. */
async function answered(request: Request): Promise<Response> {
  const answering = app
  let page = await app.show(request)
  // answered by the app as it was before the backend's answer, the reply is the app's as it is now, so it doesn't put
  // back what the page said before: a read, or a save refused, asked again; a save made, not made twice (an Add count
  // would add two), but its screen asked for
  if (app !== answering && (request.method === 'GET' || request.saveInPlace)) {
    page = await app.show(request.method === 'GET' || page.status !== 200 ? request : { method: 'GET', path: shownPath })
  }
  return new Response(page.html, { status: page.status, headers: { 'content-type': 'text/html; charset=utf-8' } })
}

// back from Disconnect, the connection goes from this browser's storage too, as Disconnect does without a backend: once,
// on opening, so the back button later shows its screen
void (disconnected && openedUnanswered ? show({ method: 'POST', path: CONNECT_PATHS.disconnect }, 'connect') : show({ method: 'GET', path: pathInUrl() }))

// the backend's answer opens the app again on it, and the Inputs screen, whichever screen the EM is on by then, shows
// it: opened connecting, in the parts that follow the sign-in; opened with nothing to connect with, whole; either way,
// what the EM did on it kept
void signInOf().then(async (signIn) => {
  if (!signIn) return
  app = opened(signIn)
  await shown()
  const [path, ask] = [shownPath, asks]
  if (!path.startsWith('/inputs')) return
  const page = await app.show({ method: 'GET', path })
  // a screen asked for meanwhile is answered by the app as it is now, and shows the answer itself
  if (asks !== ask || shownPath !== path) return
  if (openedUnanswered) renderSignIn(page)
  else renderKeeping(page)
})

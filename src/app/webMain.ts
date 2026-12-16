/**
 * The web build's page script (#114): the whole app in one page, with no server. It answers what the server would
 * itself: a link or form shows the screen the app answers with, and the Inputs screen's saves (`fetch`, see
 * `inputsScript.ts`) are answered here too. The screen's path is kept in the URL's fragment, so a reload or the back
 * button finds it again. The EM's data stays in their browser's storage, where the page left at the old Pages address
 * may hand it over (`pagesMove.ts`). Served by the Worker (#543), the page first asks its backend whether the EM is
 * signed in with GitHub, and leaves the backend's own paths, `/api/*`, to the browser: Disconnect among them (#547), which
 * sends the page back here to remove the connection from the browser's storage.
 */
import { openWebStorage } from '../storage/webStorage.js'
import { SAVE_IN_PLACE } from './inputsScript.js'
import { systemClock, type Request } from './appContext.js'
import { openAppCosting } from './costing.js'
import { openWebApp, type Page, type WebApp } from './webApp.js'
import type { Disconnected, SignIn } from './signInSection.js'
import { CONNECT_PATHS } from './connectSection.js'
import { receiveMove } from './pagesMove.js'
import { proxiedConnector } from './proxiedConnector.js'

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
const browserFetch = window.fetch.bind(window)
// served with its backend, the setup steps read GitHub through its proxy (#545); the shared file has none
const app: Promise<WebApp> = signInOf().then((signIn) => {
  if (!signIn) return openWebApp({ storage, ...(costing && { costing }) })
  const connecting = { connections: storage, queries: storage, setup: storage, secrets: 'signIn' as const, connector: proxiedConnector(browserFetch) }
  return openWebApp({ storage, ...(costing && { costing }), signIn, connecting })
})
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
    const cookiesBlocked = window.navigator.cookieEnabled ? {} : { cookiesBlocked: true }
    return { signedIn: body.signedIn, ...app, ...installRequested, ...cookiesBlocked, ...(disconnected && { disconnected }) }
  } catch {
    return undefined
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

const show = async (request: Request, fragment?: string): Promise<void> => render(await (await app).show(request), fragment)

document.addEventListener('click', (event) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const href = (event.target as Element).closest('a[href]')?.getAttribute('href')
  if (!answeredHere(href)) return
  event.preventDefault()
  void show({ method: 'GET', path: pathOf(href) }, fragmentOf(href))
})

// the Inputs screen's script saves its own forms, and has already taken their submits
document.addEventListener('submit', (event) => {
  const form = event.target as HTMLFormElement
  const action = form.getAttribute('action')
  if (event.defaultPrevented || !answeredHere(action)) return
  event.preventDefault()
  const fields = [...new FormData(form, event.submitter)].map(([name, value]): [string, string] => [name, String(value)])
  void show({ method: 'POST', path: pathOf(action), form: new URLSearchParams(fields) }, fragmentOf(action))
})

window.addEventListener('popstate', () => {
  if (pathInUrl() !== shownPath)
    // back from Disconnect, the connection goes from this browser's storage too, as Disconnect does without a backend
    void (disconnected ? show({ method: 'POST', path: CONNECT_PATHS.disconnect }, 'connect') : show({ method: 'GET', path: pathInUrl() }))
})

window.fetch = async (input, init) => {
  if (typeof input !== 'string' || !answeredHere(input)) return browserFetch(input, init)
  const headers = new Headers(init?.headers)
  const page = await (
    await app
  ).show({
    method: init?.method ?? 'GET',
    path: pathOf(input),
    form: new URLSearchParams(typeof init?.body === 'string' ? init.body : ''),
    saveInPlace: headers.get(SAVE_IN_PLACE.header) === SAVE_IN_PLACE.value,
  })
  return new Response(page.html, { status: page.status, headers: { 'content-type': 'text/html; charset=utf-8' } })
}

// back from Disconnect, the connection goes from this browser's storage too, as Disconnect does without a backend
void (disconnected ? show({ method: 'POST', path: CONNECT_PATHS.disconnect }, 'connect') : show({ method: 'GET', path: pathInUrl() }))

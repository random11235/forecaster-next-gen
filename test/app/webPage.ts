import { afterEach, vi } from 'vitest'
import { Window, type Element } from 'happy-dom'
import { one } from './dom.js'
import { watchPage } from './pageWatch.js'

// The web build's page (#114) in happy-dom, its page script (`webMain.ts`) running (#237): imported here, in Vitest's
// own process, on the happy-dom window put in place of the browser's globals, so the coverage counts it, and the
// screens' scripts it runs ask its `fetch`, answered by the web build's app in-process. Each test's page opens on a
// window of its own, with the script imported afresh, and is closed after it.

/** The web build's page open in happy-dom. */
export interface WebPage {
  readonly window: Window
  /** The URLs the page fetched past the app and its backend, from the browser's own `fetch`, in the order asked. */
  readonly fetchedElsewhere: readonly string[]
  /** What the page asked its backend (`/api/*`), from the browser's own `fetch`: each request's method and path. */
  readonly askedBackend: readonly string[]
  /** What the page sent with each request to its backend, in the same order: its credentials mode and headers. */
  readonly sentBackend: readonly { credentials: string | undefined; headers: [string, string][] }[]
  /** The first element `selector` finds, as the page holds it now, which must be a `kind`. */
  find<T extends Element>(selector: string, kind: abstract new (...args: never[]) => T): T
  /** What the page keeps in the browser's storage now, by key. */
  stored(): Map<string, string>
  /**
   * Waits until `shows()` is true of the page, checking it each time the page changes. It fails, saying it waited for
   * `what`, if the page hasn't shown it within `UNTIL_LIMIT_MS` (pageWatch.ts), and on each error the page's scripts left
   * uncaught.
   */
  until(what: string, shows: () => boolean): Promise<void>
}

/**
 * The backend's proxy (#545): answers a read of `/api/github/<path>` with its status, JSON body and any other headers, by the path and
 * query, at once or once the promise it gives settles, as a read held open.
 */
export type GitHubProxy = (path: string) => ProxyAnswer | Promise<ProxyAnswer>

type ProxyAnswer = { status: number; body: unknown; headers?: Record<string, string> }

/**
 * How the backend answers the page's session request: at once unless given; `atCapacity`, its 503; `offline`, the
 * browser's fetch failing; or held until the test lets it answer.
 */
export type SessionAnswer = 'atCapacity' | 'offline' | { heldUntil: Promise<void> }

/** How the browser treats the page: what its storage holds at the start, or that it is blocked; whether it refuses a history entry. */
export interface Opening {
  /** The URL's fragment, `#/inputs` naming the Inputs screen. */
  hash?: string
  stored?: ReadonlyMap<string, string>
  storageBlocked?: boolean
  historyRefused?: boolean
  /**
   * The Worker's backend the page is served with (#543), saying whether the EM is signed in; none, as for a shared file
   * or a host serving no `/api/*`, unless given.
   */
  backend?: { signedIn: boolean; app?: string; github?: GitHubProxy; session?: SessionAnswer }
  /** The page's URL's query, as GitHub's redirect back from installing its app gives it: `?setup_action=request`. */
  search?: string
  /** Whether the browser blocks the page's cookies, as `navigator.cookieEnabled` says. */
  cookiesBlocked?: boolean
  /** The window that opened the page, as `window.opener` gives it. */
  opener?: unknown
}

/**
 * For a test file of the web build's page: opens it as `opening` says, and closes it after each test. The page script
 * reads the browser's globals, so these are the happy-dom window's while a page is open, and put back after each test:
 * `window`, `document`, `location` and `history`, and the constructors it calls by name, `DOMParser`, `FormData`,
 * `Headers` and `Response`. A global it comes to read that isn't stubbed is Node's, or missing; stub it here.
 */
export function webPages(): { open(opening?: Opening): Promise<WebPage> } {
  let window: Window | undefined
  afterEach(async () => {
    vi.unstubAllGlobals()
    await window?.happyDOM.close()
    window = undefined
  })
  return {
    async open({
      hash = '',
      search = '',
      stored = new Map(),
      storageBlocked = false,
      historyRefused = false,
      opener = null,
      backend,
      cookiesBlocked = false,
    } = {}) {
      const opened = new Window({
        url: `https://forecaster.test/forecaster.html${search}${hash}`,
        settings: { enableJavaScriptEvaluation: true, suppressInsecureJavaScriptEnvironmentWarning: true },
      })
      window = opened
      // the screens' scripts, the reading state's among them, run their timers on the test's clock, as the page script
      // does: happy-dom's own are Node's as it found them, which Vitest's fake timers don't reach
      Object.assign(opened, {
        setTimeout: (...args: Parameters<typeof setTimeout>) => setTimeout(...args),
        clearTimeout: (...args: Parameters<typeof clearTimeout>) => clearTimeout(...args),
      })
      const watch = watchPage()
      watch.hear(opened)
      for (const [key, value] of stored) opened.localStorage.setItem(key, value)
      if (storageBlocked) {
        Object.defineProperty(opened, 'localStorage', {
          get: () => {
            throw new opened.DOMException('The page’s site data is blocked', 'SecurityError')
          },
        })
      }
      Object.defineProperty(opened, 'opener', { value: opener })
      if (cookiesBlocked) Object.defineProperty(opened.navigator, 'cookieEnabled', { value: false })
      if (historyRefused) {
        opened.history.pushState = () => {
          throw new opened.DOMException('A sandboxed frame refuses a history entry', 'SecurityError')
        }
      }
      const fetchedElsewhere: string[] = []
      const askedBackend: string[] = []
      const sentBackend: WebPage['sentBackend'][number][] = []
      opened.fetch = async (input, init) => {
        if (!String(input).startsWith('/api/')) {
          fetchedElsewhere.push(String(input))
          return new opened.Response('elsewhere')
        }
        askedBackend.push(`${init?.method ?? 'GET'} ${String(input)}`)
        sentBackend.push({ credentials: init?.credentials, headers: [...new opened.Headers(init?.headers).entries()] })
        const proxied =
          backend?.github && String(input).startsWith('/api/github/') ? await backend.github(String(input).slice('/api/github'.length)) : undefined
        if (proxied)
          return new opened.Response(JSON.stringify(proxied.body), {
            status: proxied.status,
            headers: { 'Content-Type': 'application/json', ...proxied.headers },
          })
        const session = backend && String(input) === '/api/auth/session'
        if (session && backend.session === 'offline') throw new TypeError('Failed to fetch')
        if (session && backend.session === 'atCapacity') return new opened.Response('{"error":"At capacity."}', { status: 503 })
        if (session && typeof backend.session === 'object') await backend.session.heldUntil
        const answer = session ? JSON.stringify({ signedIn: backend.signedIn, ...(backend.app && { app: backend.app }) }) : undefined
        return answer ? new opened.Response(answer, { headers: { 'Content-Type': 'application/json' } }) : new opened.Response('Not found', { status: 404 })
      }
      const globals = { window: opened, document: opened.document, location: opened.location, history: opened.history }
      const constructors = { DOMParser: opened.DOMParser, FormData: opened.FormData, Headers: opened.Headers, Response: opened.Response }
      for (const [name, value] of Object.entries({ ...globals, ...constructors })) vi.stubGlobal(name, value)
      vi.resetModules()
      await import('../../src/app/webMain.js')
      const page: WebPage = {
        window: opened,
        fetchedElsewhere,
        askedBackend,
        sentBackend,
        stored: () => {
          const { localStorage } = opened
          const keys = Array.from({ length: localStorage.length }, (_, at) => localStorage.key(at) ?? '')
          return new Map(keys.map((key) => [key, localStorage.getItem(key) ?? '']))
        },
        find: (selector, kind) => one(opened.document, selector, kind),
        until: (what, shows) => watch.until(opened, what, shows),
      }
      await page.until('a screen of the app', () => opened.document.title.endsWith('· Forecaster'))
      return page
    },
  }
}

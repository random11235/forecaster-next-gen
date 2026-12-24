import type { Storage } from '../storage/storage.js'
import { escapeHtml } from './html.js'
import { openForecasting, type Clock, type Connecting, type CostingPort, type Forecasting } from '../forecast/index.js'
import { systemClock, type Request } from './appContext.js'
import { route } from './routes.js'
import type { SignIn } from './signInSection.js'
import type { Exporting } from './exporting.js'

/**
 * A screen to show: its status, the whole page, and the path it is at, after any redirect; a failed post has none, so
 * the URL stays as it was.
 */
export interface Page {
  path?: string
  status: number
  html: string
}

export interface WebApp {
  /** Answers `request` as the server would, following a redirect to the screen it names. */
  show(request: Request): Promise<Page>
}

export interface WebAppOptions {
  /** On first open, when it is empty, the default team is added to it. */
  storage: Storage
  /** What the forecast costs with, unless built without cost (`--no-cost`): then no screen shows cost. */
  costing?: CostingPort
  /** The UTC instant now, and the EM's time zone, which today is the date in; the browser's clock unless given. */
  clock?: Clock
  /** Whether the EM is signed in with GitHub, where the page is served with the Worker's backend (#543); none where it isn't. */
  signIn?: SignIn
  /**
   * What the setup steps connect with, where the page is served with its backend (#545): the browser's storage, and
   * GitHub's connector reading through the backend's proxy. None in the shared file, which has no setup steps.
   */
  connecting?: Connecting
  /** The Export page, where the page is served with its backend (spec #627); none in the shared file, which has no export. */
  exporting?: Exporting
}

/** A page with no screen of the app's: `title` and the paragraph `body`, already escaped. */
const plainPage = (title: string, body: string): string => `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>${title} · Forecaster</title></head>
<body><p>${body}</p></body>
</html>
`

const NOT_FOUND = plainPage('Not found', 'Not found. <a href="/">Back to the Milestone forecast</a>')

/** A request that threw, answered as the server answers it (`launch.ts`): a 500 giving the error. */
function failed(request: Request, error: unknown): Page {
  const html = plainPage('Error', escapeHtml(`Forecaster error: ${String(error)}`))
  return { ...(request.method === 'GET' && { path: request.path }), status: 500, html }
}

/**
 * The app with no server, for the web build (#114): its page asks it for each screen in place of a request. Storage
 * that throws (holding data this version can't read) fails each screen it throws on, as the server fails a request,
 * from the first open on.
 */
export function openWebApp(options: WebAppOptions): WebApp {
  let opened: { forecasting: Forecasting } | { error: unknown }
  try {
    const { storage, costing, connecting, clock = systemClock() } = options
    opened = { forecasting: openForecasting({ storage, clock, ...(connecting && { connecting }), ...(costing && { costing }) }) }
  } catch (error) {
    opened = { error }
  }
  return {
    async show(request) {
      if ('error' in opened) return failed(request, opened.error)
      try {
        const reply = await route(request, opened.forecasting, options.signIn, undefined, options.exporting)
        switch (reply.kind) {
          case 'html':
            // a post answered with a page names the screen it shows
            return { path: reply.path ?? request.path, status: reply.status, html: reply.html }
          case 'redirect':
            return this.show({ method: 'GET', path: reply.location })
          case 'notFound':
            return { path: request.path, status: 404, html: NOT_FOUND }
        }
      } catch (error) {
        return failed(request, error)
      }
    },
  }
}

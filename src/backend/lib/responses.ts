// The backend's answers: JSON for the page's own calls, and small pages for the steps of sign-in a browser lands on.

export type Answer = Response

/** The Content-Security-Policy of whatever the backend answers that a browser might show: nothing may load or run. */
export const DENY_ALL = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"

export function jsonResponse(status: number, body: unknown, headers: HeadersInit = {}): Answer {
  const response = new Response(JSON.stringify(body), { status, headers })
  response.headers.set('Content-Type', 'application/json')
  return response
}

/** A redirect to `location`, with `headers` beside it. */
export function redirect(status: 302 | 303, location: string, headers: [string, string][] = []): Answer {
  const response = new Response(null, { status, headers })
  response.headers.set('Location', location)
  return response
}

/** Where the page shows the Connect step, after signing in or out. */
export const CONNECT_PAGE = '/#/inputs'

/**
 * A small page of sign-in's: `title`, and `paragraph` (already escaped), with a link back to the Connect step; with
 * `moveOn`, it moves there itself, with no script (#543: a redirect chain that started on github.com is cross-site, so
 * the page's `SameSite=Strict` session cookie would go unsent on it).
 */
export function signInPage(status: number, title: string, paragraph: string, headers: [string, string][] = [], moveOn = false): Answer {
  const refresh = moveOn ? `\n<meta http-equiv="refresh" content="0;url=${CONNECT_PAGE}">` : ''
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>${title} · Forecaster</title>${refresh}</head>
<body><h1>${title}</h1><p>${paragraph}</p><p><a href="${CONNECT_PAGE}">Back to the Forecaster</a></p></body>
</html>
`
  const response = new Response(html, { status, headers })
  response.headers.set('Content-Type', 'text/html; charset=utf-8')
  response.headers.set('Content-Security-Policy', DENY_ALL)
  return response
}

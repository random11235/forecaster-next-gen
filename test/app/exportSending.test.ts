import { describe, expect, test, vi } from 'vitest'
import { demoSendFetch, EXPORT_FORMS, openAppExporting } from '../../src/app/exporting.js'
import { route } from '../../src/app/routes.js'
import { openWebApp } from '../../src/app/webApp.js'
import { openForecasting } from '../../src/forecast/index.js'
import { openMemorySecrets } from '../../src/secrets/memorySecrets.js'
import { openSqliteStorage } from '../../src/storage/sqliteStorage.js'
import { openWebStorage } from '../../src/storage/webStorage.js'
import { render } from './dom.js'

// The Export page's Send section (#633): in the local server build, the switch, the endpoint and its key, and the
// test; on the hosted page, no endpoint or key, and that sending needs the installed app. What is sent is export/'s
// seam's (test/export/sending.test.ts); here, the page's forms, through the routes.

const clock = { now: () => '2026-08-24T09:00:00Z', timeZone: 'UTC' }
const KEY = 'Basic c2VjcmV0LWtleQ=='

/** The local server build's routes, opened on a SQLite file in memory, sending with a fetch answering `status`. */
async function localServer(status = 200) {
  const storage = openSqliteStorage(':memory:')
  const secrets = openMemorySecrets()
  const sent: string[] = []
  const fetch = (async (url: string | URL | Request) => {
    sent.push(String(url))
    return new Response('{}', { status })
  }) as typeof globalThis.fetch
  const exporting = openAppExporting({ storage, secrets, fetch, now: () => new Date(clock.now()) })
  const figuresShown = exporting?.figuresShown
  const forecasting = openForecasting({ storage, clock, ...(figuresShown && { figuresShown }) })
  const show = (method: 'GET' | 'POST', path: string, form?: Record<string, string>) =>
    route({ method, path, ...(form && { form: new URLSearchParams(form) }) }, forecasting, undefined, undefined, exporting)
  for (const [path, form] of [
    ['/inputs/milestone', { name: 'Launch', startDate: '2026-08-03', ticketsRemaining: '10' }],
    ['/inputs/pace', { low: '2', high: '4' }],
  ] as const)
    await show('POST', path, form)
  const teamId = storage.teams()[0]?.id ?? ''
  return { show, sent, secrets, storage, teamId }
}

/** The Send section of a reply's page. */
function sendSection(reply: Awaited<ReturnType<typeof route>>) {
  return render(reply.kind === 'html' ? reply.html : '').querySelector('#send')
}

describe('in the local server build', () => {
  test('the export is off, listing the names that leave beside the switch, with a form for the endpoint and key', async () => {
    const { show } = await localServer()

    const section = sendSection(await show('GET', '/export'))

    expect(section?.textContent).toContain('Off.')
    expect(section?.textContent).toContain('forecaster.team.name')
    expect(section?.textContent).toContain('gen_ai.token.type')
    expect(section?.querySelector(`form[action="${EXPORT_FORMS.turnOn}"] input[name="endpoint"]`)).not.toBeNull()
    expect(section?.querySelector('input[name="key"][type="password"]')).not.toBeNull()
  })

  test('turning it on goes back to the page, on, with the test and turning off, the key on no page', async () => {
    const { show } = await localServer()

    const reply = await show('POST', EXPORT_FORMS.turnOn, { endpoint: 'https://otlp.example.com/otlp', key: KEY })
    const page = await show('GET', '/export')

    expect(reply).toEqual({ kind: 'redirect', location: '/export#send' })
    expect(sendSection(page)?.textContent).toContain('On, sending to https://otlp.example.com/otlp each time the Milestone forecast is shown.')
    expect(sendSection(page)?.querySelector(`form[action="${EXPORT_FORMS.test}"]`)).not.toBeNull()
    expect(page.kind === 'html' && page.html).not.toContain(KEY)
  })

  test('an endpoint that isn’t an http or https address is refused, the form shown again with it as typed and the key blank', async () => {
    const { show } = await localServer()

    const reply = await show('POST', EXPORT_FORMS.turnOn, { endpoint: 'otlp.example.com', key: KEY })

    expect(reply).toMatchObject({ kind: 'html', status: 400, path: '/export' })
    const section = sendSection(reply)
    expect(section?.querySelector('[role="alert"]')?.textContent).toContain('http or https')
    expect(section?.querySelector('input[name="endpoint"]')?.getAttribute('value')).toBe('otlp.example.com')
    expect(section?.querySelector('input[name="key"]')?.getAttribute('value')).toBe('')
    expect(reply.kind === 'html' && reply.html).not.toContain(KEY)
  })

  test('the test sends the figures and says the platform took them', async () => {
    const { show, sent } = await localServer()
    await show('POST', EXPORT_FORMS.turnOn, { endpoint: 'https://otlp.example.com', key: KEY })

    const reply = await show('POST', EXPORT_FORMS.test)

    expect(sent).toEqual(['https://otlp.example.com/v1/metrics'])
    expect(reply).toMatchObject({ kind: 'html', status: 200, path: '/export' })
    expect(sendSection(reply)?.querySelector('[role="status"]')?.textContent).toMatch(/otlp\.example\.com took the \d+ figures\./)
  })

  test('the test says what went wrong, without the key', async () => {
    const { show } = await localServer(401)
    await show('POST', EXPORT_FORMS.turnOn, { endpoint: 'https://otlp.example.com', key: KEY })

    const reply = await show('POST', EXPORT_FORMS.test)

    expect(sendSection(reply)?.querySelector('[role="alert"]')?.textContent).toBe('otlp.example.com refused the figures: it answered HTTP 401. Check the key.')
    expect(reply.kind === 'html' && reply.html).not.toContain(KEY)
  })

  test('a test while off sends nothing', async () => {
    const { show, sent } = await localServer()

    await show('POST', EXPORT_FORMS.test)

    expect(sent).toEqual([])
  })

  test('turning it off deletes the key and forgets the endpoint, and the page shows it off', async () => {
    const { show, secrets, storage, teamId } = await localServer()
    await show('POST', EXPORT_FORMS.turnOn, { endpoint: 'https://otlp.example.com', key: KEY })

    const reply = await show('POST', EXPORT_FORMS.turnOff)

    expect(reply).toEqual({ kind: 'redirect', location: '/export#send' })
    expect(await secrets.read(teamId, 'exportKey')).toBeUndefined()
    expect(storage.exportEndpoint(teamId)).toBeUndefined()
    expect(sendSection(await show('GET', '/export'))?.textContent).toContain('Off.')
  })

  test('a keychain that won’t delete the key leaves the export on, saying why', async () => {
    const storage = openSqliteStorage(':memory:')
    const forecasting = openForecasting({ storage, clock })
    const secrets = openMemorySecrets()
    const failing = {
      ...secrets,
      delete: async () => {
        throw new Error('The OS keychain couldn’t delete the metrics endpoint’s key.')
      },
    }
    const exporting = openAppExporting({ storage, secrets: failing, fetch: globalThis.fetch })
    const post = (path: string, form: Record<string, string> = {}) =>
      route({ method: 'POST', path, form: new URLSearchParams(form) }, forecasting, undefined, undefined, exporting)
    await post(EXPORT_FORMS.turnOn, { endpoint: 'https://otlp.example.com', key: KEY })

    const reply = await post(EXPORT_FORMS.turnOff)

    expect(reply).toMatchObject({ kind: 'html', status: 400 })
    expect(sendSection(reply)?.querySelector('[role="alert"]')?.textContent).toContain('couldn’t delete')
    expect(sendSection(reply)?.textContent).toContain('On, sending to')
  })

  test('each showing of the Milestone forecast sends the figures, and the page says when the last send worked', async () => {
    const { show, sent } = await localServer()
    await show('POST', EXPORT_FORMS.turnOn, { endpoint: 'https://otlp.example.com', key: KEY })
    expect(sendSection(await show('GET', '/export'))?.textContent).toContain('Nothing sent yet')

    await show('GET', '/')
    await show('GET', '/')

    await vi.waitFor(async () =>
      expect(sendSection(await show('GET', '/export'))?.querySelector('#send-status')?.textContent).toMatch(
        /^Last sent 2026-08-24 09:00 UTC: otlp\.example\.com took the \d+ figures\.$/,
      ),
    )
    expect(sent).toEqual(['https://otlp.example.com/v1/metrics', 'https://otlp.example.com/v1/metrics'])
  })

  test('a failed send leaves the forecast as it was, and the page says what went wrong', async () => {
    const { show } = await localServer(401)
    const before = await show('GET', '/')
    await show('POST', EXPORT_FORMS.turnOn, { endpoint: 'https://otlp.example.com', key: KEY })

    expect(await show('GET', '/')).toEqual(before)

    await vi.waitFor(async () =>
      expect(sendSection(await show('GET', '/export'))?.querySelector('.error#send-status')?.textContent).toBe(
        'Last failed 2026-08-24 09:00 UTC: otlp.example.com refused the figures: it answered HTTP 401. Check the key.',
      ),
    )
  })

  test('another path under the page is not found', async () => {
    const { show } = await localServer()

    expect(await show('POST', '/export/elsewhere')).toEqual({ kind: 'notFound' })
  })
})

describe('on the hosted page', () => {
  test('shows no endpoint or key, says sending needs the installed app, and takes no form', async () => {
    const storage = openWebStorage(undefined)
    const exporting = openAppExporting()
    const app = openWebApp({ storage, clock, signIn: { signedIn: false }, ...(exporting && { exporting }) })

    const page = await app.show({ method: 'GET', path: '/export' })
    const posted = await app.show({ method: 'POST', path: EXPORT_FORMS.turnOn, form: new URLSearchParams({ endpoint: 'https://otlp.example.com', key: KEY }) })

    const section = render(page.html).querySelector('#send')
    expect(section?.textContent).toContain('needs the installed app')
    expect(section?.querySelector('input, form')).toBeNull()
    expect(posted.status).toBe(404)
    expect(exporting?.figuresShown).toBeUndefined()
  })
})

describe('demo mode (#635)', () => {
  test('sends to an endpoint on this computer, and takes a send to any other, sending it nowhere', async () => {
    const reached: string[] = []
    const fetch = demoSendFetch((async (url: string | URL | Request) => {
      reached.push(String(url))
      return new Response('{}', { status: 400 })
    }) as typeof globalThis.fetch)

    const answers = await Promise.all(
      [
        'http://127.0.0.1:9090/api/v1/otlp/v1/metrics',
        'http://localhost:4318/v1/metrics',
        'http://[::1]:4318/v1/metrics',
        'https://otlp.example.com/v1/metrics',
      ].map(async (url) => (await fetch(url, { method: 'POST' })).status),
    )

    expect(answers).toEqual([400, 400, 400, 200])
    expect(reached).toEqual(['http://127.0.0.1:9090/api/v1/otlp/v1/metrics', 'http://localhost:4318/v1/metrics', 'http://[::1]:4318/v1/metrics'])
  })
})

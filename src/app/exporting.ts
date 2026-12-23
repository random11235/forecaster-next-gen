// app/'s wiring of the export, for both builds: the one file of app/ that imports export/ (spec #627), and the Export
// page it renders from export/'s view. Reached from the Milestone forecast screen, not the sidebar, in the local server
// build and on the hosted page; the shared HTML file opens none, so it has no Export page. The local server leaves it
// unopened when launched with `FORECASTER_EXPORT=off`; the web build built with `--no-export` swaps this file for one
// opening none (scripts/buildWeb.ts), so it holds no export code. Only the local server build sends (#633): it opens
// the export on its settings, the team's secrets and `fetch`; the hosted page's says sending needs the installed app.
import {
  ATTRIBUTES,
  exportView,
  GRAFANA_DASHBOARD,
  openSending,
  type ExportView,
  type SendNoted,
  type SendStatus,
  type Tested,
  type TurnedOn,
} from '../export/exporting.js'
import type { FiguresShown, Forecasting } from '../forecast/index.js'
import type { Team } from '../model/team.js'
import type { Secrets } from '../secrets/secrets.js'
import type { ExportSettingsStorage } from '../storage/storage.js'
import type { Reply } from './appContext.js'
import { EXPORT_PATH, escapeHtml, htmlPage, type Sidebar } from './html.js'

/** The Export page, rendered from today's figure set and the forecast ledger's history; and, where the build sends, its forms. */
export interface Exporting {
  page(forecasting: Forecasting, sidebar: Sidebar): Promise<string>
  /** The page's forms posted: turning the export on or off, and its test. None for another path, or in a build that doesn't send. */
  post(pathname: string, form: URLSearchParams, forecasting: Forecasting, sidebar: Sidebar): Promise<Reply | undefined>
  /**
   * What the team's handle is opened on, to send the figures each time the Milestone forecast is shown (#634), where
   * the export is on; none in a build that doesn't send. Each send starts and isn't waited on.
   */
  figuresShown?: FiguresShown
}

/** What the local server build sends with: its settings, beside the team it exports for, the team's secrets, and `fetch`. */
export interface AppSending {
  storage: ExportSettingsStorage & { teams(): Team[] }
  secrets: Secrets
  fetch: typeof globalThis.fetch
  /** Now, which each send is noted at; the system clock unless given. */
  now?: () => Date
}

/**
 * What demo mode sends with: an endpoint on this computer is sent to with `fetch`, so a local collector or Prometheus
 * can show the canned connector's figures (#635); a send to any other is taken, and sent nowhere.
 */
export function demoSendFetch(fetch: typeof globalThis.fetch): typeof globalThis.fetch {
  return async (input, init) => {
    const { hostname } = new URL(input instanceof Request ? input.url : String(input))
    return ['127.0.0.1', 'localhost', '[::1]'].includes(hostname) ? fetch(input, init) : new Response('{}', { status: 200 })
  }
}

/** Where the page's forms post. */
export const EXPORT_FORMS = { turnOn: `${EXPORT_PATH}/turn-on`, turnOff: `${EXPORT_PATH}/turn-off`, test: `${EXPORT_PATH}/test` } as const

/** Where the page shows its Send section, which each of its forms goes back to. */
const SEND_PATH = `${EXPORT_PATH}#send`

/** What the Send section shows: that the build doesn't send; or the switch, with what came of the last form posted. */
type SendShown =
  | { kind: 'notHere' }
  | { kind: 'here'; on: false; refused?: Extract<TurnedOn, { kind: 'refused' }> }
  | { kind: 'here'; on: true; endpoint: string; status: SendStatus; tested?: Tested; notOff?: string }

/** The export, as both builds open it but for the shared HTML file, sending where `sending` is given; none in a build without it. */
export function openAppExporting(sending?: AppSending): Exporting | undefined {
  const opened = sending && openSending({ store: sending.storage, secrets: sending.secrets, fetch: sending.fetch, ...(sending.now && { now: sending.now }) })
  // the team the handle forecasts for, which opening it added on first launch
  const teamId = (): string => sending?.storage.teams()[0]?.id ?? ''
  const shown = (): SendShown => {
    if (!opened) return { kind: 'notHere' }
    const at = opened.switchOf(teamId())
    return at.on ? { kind: 'here', on: true, endpoint: at.endpoint, status: opened.statusOf(teamId()) } : { kind: 'here', on: false }
  }
  // today's first, which logs the forecast shown, so the history holds it
  const page = async (forecasting: Forecasting, sidebar: Sidebar, send: SendShown): Promise<string> => {
    const today = await forecasting.figureSet()
    return renderExportScreen(exportView(today, await forecasting.figureHistory()), send, sidebar)
  }
  return {
    ...(opened && { figuresShown: { shown: (set) => void opened.sendShown(teamId(), set) } }),
    page: (forecasting, sidebar) => page(forecasting, sidebar, shown()),
    post: async (pathname, form, forecasting, sidebar) => {
      if (!opened) return undefined
      const html = async (status: number, send: SendShown): Promise<Reply> => ({
        kind: 'html',
        status,
        html: await page(forecasting, sidebar, send),
        path: EXPORT_PATH,
      })
      if (pathname === EXPORT_FORMS.turnOn) {
        const turned = await opened.turnOn(teamId(), { endpoint: form.get('endpoint') ?? '', key: form.get('key') ?? '' })
        return turned.kind === 'on' ? { kind: 'redirect', location: SEND_PATH } : html(400, { kind: 'here', on: false, refused: turned })
      }
      if (pathname === EXPORT_FORMS.turnOff) {
        const turned = await opened.turnOff(teamId())
        if (turned.kind === 'off') return { kind: 'redirect', location: SEND_PATH }
        const now = shown()
        return html(400, now.kind === 'here' && now.on ? { ...now, notOff: turned.why } : now)
      }
      if (pathname === EXPORT_FORMS.test) {
        const tested = await opened.test(teamId(), await forecasting.figureSet())
        const now = shown()
        return html(200, now.kind === 'here' && now.on ? { ...now, tested } : now)
      }
      return undefined
    },
  }
}

/** The Export page: what leaves, each figure by its name; sending it, or that it needs the installed app; and the download, or why there is none yet. */
function renderExportScreen({ figures, names, file }: ExportView, send: SendShown, sidebar: Sidebar): string {
  const rows = figures
    .map(
      ({ name, said, per, unit }) =>
        `          <tr><td><code>${escapeHtml(name)}</code></td><td>${escapeHtml(said)}</td><td>${escapeHtml(per)}</td><td>${escapeHtml(unit)}</td></tr>`,
    )
    .join('\n')
  const download = file
    ? `<a href="${escapeHtml(`data:text/csv;charset=utf-8,${encodeURIComponent(file.csv)}`)}" download="${escapeHtml(file.name)}">Download the figures (CSV)</a>`
    : 'No forecast to export yet: the <a href="/">Milestone forecast</a> says what it needs.'
  const main = `    <section class="brief" aria-label="What the file holds">
      <div class="heading"><h2>What the file holds</h2></div>
      <p>One figure per row, as the Milestone forecast shows it today, after the same for every forecast in the forecast ledger, oldest first, each with when it was logged: its finish dates, tickets remaining and, where it was costed, its cost at each confidence level. Spent so far and the per-ticket figures are today’s alone. A forecast this version can’t read is left out, and the file says how many were. A finish date beyond the horizon is left out, and tickets finished where the tracker doesn’t give them. With a costed setup, the cost at each confidence level and spent so far, marked estimated, in US dollars, and the finished tickets with usage comments; spent so far is left out where the forecast shows none. With no costed setup, or one that still needs something, there is no cost at all, never a cost of zero. And each finished ticket measured for a metered agent setup: its usage by token kind and what that priced to at today’s prices, under the ticket’s key and the setup’s harness, model and effort.</p>
      <table class="compared">
        <thead><tr><th>Figure</th><th>What it is</th><th>Per</th><th>Unit</th></tr></thead>
        <tbody>
${rows}
        </tbody>
      </table>
      <p>With each figure: ${names.map(escapeHtml).join(', ')}, and when it was forecast. Nothing else: no ticket’s title, person, computer, session or branch.</p>
    </section>
${sendSection(send)}
    <section class="brief" aria-label="Download">
      <div class="heading"><h2>Download</h2></div>
      <p>${download}</p>
    </section>
${dashboardSection()}`
  return htmlPage(
    '/',
    {
      context: 'Milestone forecast',
      heading: 'Export',
      lede: 'Download the milestone’s figures, to chart them in a spreadsheet, or send them to the metrics platform your team runs.',
    },
    main,
    { sidebar, title: 'Export' },
  )
}

/**
 * The Grafana dashboard that ships with the app (#635), downloaded as the file is, and how to import it: in both
 * builds, as it needs no forecast, and the hosted page's figures reach a platform once the installed app sends them.
 */
function dashboardSection(): string {
  const href = `data:application/json;charset=utf-8,${encodeURIComponent(GRAFANA_DASHBOARD)}`
  return `    <section class="brief" id="grafana" aria-label="Grafana dashboard">
      <div class="heading"><h2>Grafana dashboard</h2></div>
      <p>A ready-made dashboard of the figures sent: spent so far against the forecast cost, the finish date at each confidence level over time, tickets finished, usage by token kind, spent so far by agent setup, and the costliest finished tickets. Import it once: it serves every team and milestone sent.</p>
      <p><a href="${escapeHtml(href)}" download="forecaster-grafana-dashboard.json">Download the Grafana dashboard (JSON)</a></p>
      <ol>
        <li>In Grafana, open Dashboards → New → Import and upload the file. The dashboard reads your default Prometheus data source; pick the one the figures arrive in from its Data source variable if that is another.</li>
        <li>Pick a team and a milestone from the dashboard’s variables. Figures arrive only when the Milestone forecast is shown, so each panel carries the last value forward, for as long as its Carry variable says.</li>
        <li>The dashboard finds a team and a milestone by their names as labels, so the platform must keep the resource attributes <code>forecaster.team.name</code> and <code>forecaster.milestone.name</code> as labels: in Prometheus, list them under its <code>otlp.promote_resource_attributes</code> setting. Without them, the figures of different milestones fall on the same series.</li>
      </ol>
    </section>`
}

/**
 * The Send section: in a build that doesn't send, that it needs the installed app, and no endpoint or key. Otherwise the
 * switch, beside what leaves: off, the form turning it on with the endpoint and its key, the endpoint as typed where it
 * was refused, the key never put back into the page; on, the endpoint, the test and turning it off, and what the test said.
 */
function sendSection(send: SendShown): string {
  const heading = `    <section class="brief" id="send" aria-label="Send to a metrics platform">
      <div class="heading"><h2>Send to a metrics platform</h2></div>`
  if (send.kind === 'notHere') {
    return `${heading}
      <p>Sending the figures to a metrics platform needs the installed app, the Forecaster run on your own computer: this page can only download them.</p>
    </section>`
  }
  const attributes = ATTRIBUTES.map(
    ({ key, said, on }) => `          <tr><td><code>${escapeHtml(key)}</code></td><td>${escapeHtml(said)}</td><td>${on}</td></tr>`,
  ).join('\n')
  const leaves = `      <p>It sends today’s figures in the table above, each a gauge under its name, as OpenTelemetry’s OTLP over HTTP, to the endpoint’s <code>/v1/metrics</code>, with these names and nothing else:</p>
      <table class="compared">
        <thead><tr><th>Name</th><th>What it is</th><th>On</th></tr></thead>
        <tbody>
${attributes}
        </tbody>
      </table>`
  if (!send.on) {
    const refusal = send.refused ? `\n          <p class="error" role="alert">${escapeHtml(send.refused.why)}</p>` : ''
    return `${heading}
      <p><b>Off.</b> Nothing is sent until you turn it on.</p>
${leaves}
        <form method="post" action="${EXPORT_FORMS.turnOn}">${refusal}
          <div class="fields">
            <label class="wide">Endpoint <input type="text" inputmode="url" name="endpoint" value="${escapeHtml(send.refused?.endpoint ?? '')}" placeholder="https://otlp-gateway.example.com/otlp" required autocomplete="off"></label>
            <label class="wide">Key <input type="password" name="key" value="" placeholder="sent as the Authorization header, never shown again" autocomplete="off"></label>
          </div>
          <p class="note">The key is kept in this computer’s keychain and sent as the <code>Authorization</code> header’s value, as your platform gives it (Grafana Cloud’s is <code>Basic</code> and its token); leave it blank for a collector that wants none. The endpoint is kept with the export’s settings.</p>
          <div class="actions"><button type="submit" class="primary">Turn on</button></div>
        </form>
    </section>`
  }
  const tested = send.tested ? testedHtml(send.tested) : ''
  const notOff = send.notOff ? `\n      <p class="error" role="alert">${escapeHtml(send.notOff)}</p>` : ''
  return `${heading}
      <p><b>On</b>, sending to <code>${escapeHtml(send.endpoint)}</code> each time the <a href="/">Milestone forecast</a> is shown.</p>${statusHtml(send.status)}${tested}${notOff}
${leaves}
        <form method="post" action="${EXPORT_FORMS.test}">
          <div class="actions"><button type="submit" class="primary">Send a test</button></div>
        </form>
        <form method="post" action="${EXPORT_FORMS.turnOff}">
          <p class="note">Turning it off deletes the key from the keychain and forgets the endpoint.</p>
          <div class="actions"><button type="submit">Turn off</button></div>
        </form>
    </section>`
}

/** What the test said: the platform took the figures, or what went wrong; or that there was no forecast to send. */
function testedHtml(tested: Tested): string {
  switch (tested.kind) {
    case 'taken':
      return `\n      <p class="note" role="status">✓ ${escapeHtml(tested.said)}</p>`
    case 'failed':
      return `\n      <p class="error" role="alert">${escapeHtml(tested.said)}</p>`
    default:
      return `\n      <p class="note" role="status">No forecast to send yet: the <a href="/">Milestone forecast</a> says what it needs.</p>`
  }
}

/**
 * How the sends have gone since the app started (#634): when the last one worked, and what went wrong at the last that
 * didn't, marked an error while it is the latest; that none has been sent yet before the first.
 */
function statusHtml({ taken, failed }: SendStatus): string {
  if (!taken && !failed) return '\n      <p class="note" id="send-status">Nothing sent yet since the app started.</p>'
  const line = (label: string, { at, said }: SendNoted) => `${label} ${escapeHtml(instantSaid(at))}: ${escapeHtml(said)}`
  const lines = [taken && line('Last sent', taken), failed && line('Last failed', failed)].filter(Boolean).join('<br>')
  const latestFailed = failed && (!taken || failed.at > taken.at)
  return `\n      <p class="${latestFailed ? 'error' : 'note'}" id="send-status">${lines}</p>`
}

/** An ISO instant as the status says it: its day and minute, in UTC. */
const instantSaid = (at: string): string => `${at.slice(0, 10)} ${at.slice(11, 16)} UTC`

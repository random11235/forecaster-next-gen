// app/'s wiring of the export, for both builds: the one file of app/ that imports export/ (spec #627), and the Export
// page it renders from export/'s view. Reached from the Milestone forecast screen, not the sidebar, in the local server
// build and on the hosted page; the shared HTML file opens none, so it has no Export page. The local server leaves it
// unopened when launched with `FORECASTER_EXPORT=off`; the web build built with `--no-export` swaps this file for one
// opening none (scripts/buildWeb.ts), so it holds no export code.
import { exportView, type ExportView } from '../export/exporting.js'
import type { Forecasting } from '../forecast/index.js'
import { escapeHtml, htmlPage, type Sidebar } from './html.js'

/** The Export page, rendered from today's figure set and the forecast ledger's history. */
export interface Exporting {
  page(forecasting: Forecasting, sidebar: Sidebar): Promise<string>
}

/** The export, as both builds open it but for the shared HTML file; none in a build without it. */
export function openAppExporting(): Exporting | undefined {
  return {
    // today's first, which logs the forecast shown and names its log, so the file gives it once, as today's
    page: async (forecasting, sidebar) => {
      const today = await forecasting.figureSet()
      return renderExportScreen(exportView(today, await forecasting.figureHistory()), sidebar)
    },
  }
}

/** The Export page: what the file holds, each figure by its name, and the download, or why there is none yet. */
function renderExportScreen({ figures, names, file }: ExportView, sidebar: Sidebar): string {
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
      <p>One figure per row, as the Milestone forecast shows it today, after the same for every earlier forecast in the forecast ledger, oldest first, each with when it was logged: its finish dates, tickets remaining and, where it was costed, its cost at each confidence level. Spent so far and the per-ticket figures are today’s alone. A forecast this version can’t read is left out, and the file says how many were. A finish date beyond the horizon is left out, and tickets finished where the tracker doesn’t give them. With a costed setup, the cost at each confidence level and spent so far, marked estimated, in US dollars, and the finished tickets with usage comments; spent so far is left out where the forecast shows none. With no costed setup, or one that still needs something, there is no cost at all, never a cost of zero. And each finished ticket measured for a metered agent setup: its usage by token kind and what that priced to at today’s prices, under the ticket’s key and the setup’s harness, model and effort.</p>
      <table class="compared">
        <thead><tr><th>Figure</th><th>What it is</th><th>Per</th><th>Unit</th></tr></thead>
        <tbody>
${rows}
        </tbody>
      </table>
      <p>With each figure: ${names.map(escapeHtml).join(', ')}, and when it was forecast. Nothing else: no ticket’s title, person, computer, session or branch.</p>
    </section>
    <section class="brief" aria-label="Download">
      <div class="heading"><h2>Download</h2></div>
      <p>${download}</p>
    </section>`
  return htmlPage(
    '/',
    {
      context: 'Milestone forecast',
      heading: 'Export',
      lede: 'Download the milestone’s figures, to chart them in a spreadsheet or the metrics platform your team runs.',
    },
    main,
    { sidebar, title: 'Export' },
  )
}

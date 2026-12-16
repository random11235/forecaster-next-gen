import type { RecordingUsageView } from '../../forecast/index.js'
import { AGENT_SETUPS_PATH, escapeHtml, htmlPage, type PageHeader } from '../html.js'

// The Recording usage page (spec #451): how a headless Claude Code run records its usage on its ticket with the recorder
// (scripts/recordUsage.ts, shipped as dist/recordUsage.js), its arguments and an example. Reached from Agent setups'
// Usage per ticket section, not the sidebar, so the sidebar shows Agent setups as the screen it is on. A build without
// cost holds none of it: it is reached through agentSetupsScreen.ts, which that build swaps.

/** Where the page is served, linked from Agent setups' Usage per ticket section. */
export const RECORDING_USAGE_PATH = `${AGENT_SETUPS_PATH}/recording-usage`

const HEADER: PageHeader = {
  context: 'Agent setups',
  heading: 'Recording usage',
  lede: 'Each headless Claude Code run can leave what it used on its ticket, as a comment, so usage per ticket can be measured from the team’s own runs.',
}

/** The page, for the harness and record `view` gives. */
export function renderRecordingUsageScreen({ marker, harness, example }: RecordingUsageView): string {
  const code = (text: string): string => `<code>${escapeHtml(text)}</code>`
  const efforts = harness.efforts.map(code).join(', ')
  const command = `claude -p "Build ticket 123" --output-format json \\
  | node dist/recordUsage.js --ticket 123 --harness ${harness.harness} \\
      --harness-version "$(claude --version | cut -d' ' -f1)" --effort high`
  const args: [string, string][] = [
    [
      '--ticket',
      'The run’s ticket: on GitHub its number (<code>123</code>, the repo you run it in), <code>owner/repo#123</code> or its URL; on Jira its key (<code>SHOP-123</code>).',
    ],
    ['--harness', `${code(harness.harness)}, for ${escapeHtml(harness.name)}, the one harness it records.`],
    ['--harness-version', `The version of ${escapeHtml(harness.name)} the run used, as <code>claude --version</code> gives it. The result doesn’t record it.`],
    ['--effort', `The effort the run used, one of ${efforts}. The result doesn’t record it, and a record counts toward a setup only on its exact effort.`],
    ['--timestamp', 'Optional: when the run was recorded, a UTC instant such as <code>2026-12-06T09:00:00Z</code>; now, unless given.'],
    ['--print', 'Optional: print the record without posting it.'],
  ]
  const rows = args.map(([name, said]) => `            <tr><th scope="row">${code(name)}</th><td>${said}</td></tr>`).join('\n')
  const main = `    <section class="recording" aria-labelledby="recording-run">
      <h2 id="recording-run">How to run it</h2>
      <p>Pipe the run’s output to the recorder, which ships with Forecaster: run <code>node dist/recordUsage.js</code> from the folder Forecaster is built in, with Node. It reads the run’s <code>result</code> event on stdin, from <code>--output-format json</code>, or the last <code>result</code> line of <code>--output-format stream-json</code>.</p>
      <pre><code>${escapeHtml(command)}</code></pre>
      <table class="recording-args" aria-label="The recorder’s arguments">
        <tbody>
${rows}
        </tbody>
      </table>
    </section>
    <section class="recording" aria-labelledby="recording-post">
      <h2 id="recording-post">Where it posts</h2>
      <p>On GitHub, through <code>gh issue comment</code>, as whoever <code>gh</code> is signed in as. On Jira, through its REST API, as the account and API token in <code>FORECASTER_JIRA_SITE</code> (such as <code>acme.atlassian.net</code>), <code>FORECASTER_JIRA_EMAIL</code> and <code>FORECASTER_JIRA_TOKEN</code>. It refuses output that holds no <code>result</code> event, or one with no <code>modelUsage</code>.</p>
    </section>
    <section class="recording" aria-labelledby="recording-record">
      <h2 id="recording-record">What it posts</h2>
      <p>A comment opening with ${code(marker)}, then the run’s tokens of each kind per model, the harness and its version, the effort, the run’s id and when it was recorded. Thinking counts as output, and 5-minute and 1-hour cache writes are summed as cache writes. It holds no cost: tokens are priced when they’re read. The same result, with the same <code>--timestamp</code>, gives the same record, byte for byte, and each record names its run, so a run posted twice can be told apart from two runs.</p>
      <pre aria-label="An example record"><code>${escapeHtml(example)}</code></pre>
    </section>
    <p><a href="${AGENT_SETUPS_PATH}">Back to Agent setups</a></p>
    <style>${RECORDING_USAGE_STYLE}</style>`
  return htmlPage(AGENT_SETUPS_PATH, HEADER, main, { sidebar: { agentSetups: true }, title: 'Recording usage' })
}

/** The screen's style, as the page holds it; the web build's CSP hashes it (#541). */
export const RECORDING_USAGE_STYLE = `
    section.recording { display: flex; flex-direction: column; gap: 12px; max-width: 760px; }
    section.recording h2 { margin: 0; font-size: 20px; }
    section.recording p { margin: 0; line-height: 1.5; }
    section.recording pre { margin: 0; padding: 12px 16px; background: var(--sidebar); border: 1px solid var(--hairline); border-radius: 6px; overflow-x: auto; font-family: var(--mono); font-size: 12px; }
    table.recording-args { border-collapse: collapse; }
    table.recording-args th { text-align: left; vertical-align: top; padding: 6px 16px 6px 0; white-space: nowrap; font-weight: 400; }
    table.recording-args td { padding: 6px 0; line-height: 1.5; }
`

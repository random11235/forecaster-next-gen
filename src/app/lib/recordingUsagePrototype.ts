// PROTOTYPE, throwaway (wayfinder ticket #494 on map #493). Three variants of the one-click Recording usage page, on its
// real route, switched with ?variant=A|B|C, and the page's states with ?state=…, from canned data. Nothing is written
// anywhere: "Record my Claude Code runs" and the rest only change the URL. Never merge this.

import { AGENT_SETUPS_PATH, escapeHtml, htmlPage, type PageHeader } from '../html.js'

export const VARIANTS = { A: 'Spec as written', B: 'Three steps', C: 'Activity first' } as const
export const STATES = {
  off: 'Off, never turned on',
  on: 'On, all posted',
  'waiting-token': 'On, waiting: no recording token',
  'waiting-offline': 'On, waiting: GitHub unreachable',
  edited: 'Broken: hook edited out',
  invalid: 'Broken: settings.json not valid JSON',
  browser: 'Browser build',
} as const
type Variant = keyof typeof VARIANTS
type State = keyof typeof STATES

const REPO = 'shop-team/shop'
const PAST = { sessions: 47, tickets: 12, oldest: '9 Nov' }
const SKIPPED = { offTicket: 9, unreadable: 1, mixed: 2 }
const RECENT = [
  { ticket: '#214', title: 'Checkout retries a declined card', runs: 3, tokens: '11.2M', when: '14 min ago', status: 'posted' },
  { ticket: '#219', title: 'Basket keeps items across sign-in', runs: 1, tokens: '4.8M', when: '2 h ago', status: 'posted' },
  { ticket: '#203', title: 'Refund email names the order', runs: 2, tokens: '7.9M', when: 'yesterday', status: 'posted' },
  { ticket: '#198', title: 'Search ignores accents', runs: 4, tokens: '15.0M', when: '3 Dec', status: 'mixed' },
]

const SNIPPET = `"hooks": {
  "SessionEnd": [
    {
      "hooks": [
        {
          "type": "command",
          "command": "node ~/.forecaster/recordUsage.js --hook",
          "timeout": 10
        }
      ]
    }
  ]
}`

const CI_STEP = `- name: Record usage
  if: always()
  env:
    GH_TOKEN: \${{ github.token }}
  run: |
    curl -fsSL -o recordUsage.js https://github.com/random11235/forecaster-next-gen/releases/download/v3.1.0/recordUsage.js
    echo "4f1c…9a2e  recordUsage.js" | sha256sum -c
    node recordUsage.js --transcripts ~/.claude/projects --post || echo "::warning::Usage wasn't recorded"`

const OLD_COMMAND = `claude -p "Build ticket 123" --output-format json \\
  | node ~/.forecaster/recordUsage.js --ticket 123 --harness claude-code \\
      --harness-version "$(claude --version | cut -d' ' -f1)" --effort high`

const RECORD_EXAMPLE = `<!-- forecaster:usage-record v1 -->
run: 3b8f…/a91c…   harness: claude-code 2.1.337   effort: high
claude-opus-5-5   input 41,203  output 88,410  cache writes 610,233  cache reads 9,882,112`

const INTENT = `<div class="intent">
        <p><b>The aim is to measure every Claude Code run on your team’s tickets, wherever it runs.</b> Forecasts are only as good as the usage they learn from, so a run nobody records is usage the forecast can’t see.</p>
        <p><b>Everyone records their own runs.</b> The app can’t reach a teammate’s computer, so each person turns recording on on every computer they use, and CI gets the step below. Records go onto the tickets themselves, not into this app, so every teammate’s copy of the app sees the whole team’s usage.</p>
        <p><b>Only work on a ticket counts.</b> Usage is measured per ticket because tickets are what gets forecast. A session counts on the ticket its branch names (<code>214-fix-login</code>, <code>ticket/214</code>, <code>feature/SHOP-123-login</code>). Work on a branch that names no ticket, such as <code>main</code>, has nothing to be forecast against, so it isn’t recorded.</p>
      </div>`

const HEADER: PageHeader = {
  context: 'Agent setups',
  heading: 'Recording usage',
  lede: 'Your Claude Code runs can count what they use on their tickets, so usage per ticket is measured, not guessed. Only Claude Code is supported for now: other harnesses can’t record yet.',
}

const href = (variant: Variant, state: State): string => `?variant=${variant}&state=${state}`
const code = (text: string): string => `<pre><code>${escapeHtml(text)}</code></pre>`
const copyable = (id: string, text: string): string =>
  `<div class="copyable"><pre id="${id}"><code>${escapeHtml(text)}</code></pre><button type="button" class="secondary" data-copy="${id}">Copy</button></div>`

const isOn = (state: State): boolean => state === 'on' || state.startsWith('waiting')
const waitingWhy = (state: State): string =>
  state === 'waiting-token'
    ? 'No recording token yet: <code>gh</code> isn’t signed in on this computer.'
    : 'GitHub couldn’t be reached. Tried again 3 minutes ago; next try in 7.'

function skippedLine(): string {
  return `${SKIPPED.offTicket} sessions weren’t on a ticket’s branch · ${SKIPPED.unreadable} session couldn’t be read · ${SKIPPED.mixed} tickets were worked with mixed setups and not counted for any`
}

function tokenForm(): string {
  return `<form class="token" onsubmit="event.preventDefault(); const p = new URLSearchParams(location.search); p.set('state', 'on'); location.search = p">
          <p>Sign in to <code>gh</code> on this computer and it’s used, with no token to make. Or paste a fine-grained token with <b>Issues: read and write</b> on <code>${REPO}</code> and nothing else. It’s kept in the keychain and only adds usage comments; your connection stays read-only.</p>
          <label>Recording token <input type="password" placeholder="github_pat_…" size="40"></label>
          <div class="actions"><button type="submit">Save token</button> <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Make one on GitHub</a></div>
        </form>`
}

function brokenNote(state: State, variant: Variant): string {
  if (state === 'edited')
    return `<p class="warning">Recording stopped: your Claude Code settings no longer hold the hook (it was taken out of <code>~/.claude/settings.json</code>). Sessions since 2 Dec haven’t been recorded.</p>
        <div class="actions"><a class="button" href="${href(variant, 'on')}">Put it back</a> <a href="${href(variant, 'off')}">Leave recording off</a></div>`
  return `<p class="warning">Recording can’t be turned on or off: <code>~/.claude/settings.json</code> isn’t valid JSON (line 14: unexpected <code>}</code>). Forecaster leaves it alone. Fix the file, then come back.</p>`
}

const otherWays = `<details><summary>Other ways to record</summary>
        <p>For runs Claude Code doesn’t keep a transcript of, such as your own scripts with <code>claude -p</code>, pipe the run’s JSON to the recorder:</p>
        ${code(OLD_COMMAND)}
        <p><code>--print</code> shows the record without posting it.</p>
      </details>`

const howItWorks = `<details><summary>How recording works</summary>
        <p>When a Claude Code session ends, the hook reads its transcript on this computer: each turn’s tokens, model, effort, Claude Code version and git branch. It reads nothing you typed and nothing Claude wrote. A session in a repo no team here connects to is left alone, and so are turns on a branch that names no ticket.</p>
        <p>It saves one record per ticket to <code>~/.forecaster/outbox/</code> and never touches the network. Forecaster counts those records at once, and posts each to its ticket as a comment, so your team’s other copies count them too.</p>
        ${code(RECORD_EXAMPLE)}
      </details>`

// Variant A: the spec as written. Status and one button on top, the preview open beneath it; Posting only when needed;
// In CI; then the two collapsed sections.
function variantA(state: State): string {
  if (state === 'browser') return browserOnly()
  let top: string
  if (state === 'off') {
    top = `<p class="status"><span class="dot off"></span> Recording is off on this computer.</p>
        <div class="actions start"><a class="button" href="${href('A', 'on')}">Record my Claude Code runs</a></div>
        <p><b>Record my Claude Code runs</b> adds the lines below to <code>~/.claude/settings.json</code>. It keeps everything else in the file, and backs it up first.</p>
        ${code(SNIPPET)}
        <p>It also records the <b>${PAST.sessions} past sessions</b> Claude Code still keeps for ${REPO}, on ${PAST.tickets} tickets, back to ${PAST.oldest}.</p>`
  } else if (state === 'edited' || state === 'invalid') {
    top = brokenNote(state, 'A')
  } else {
    const waiting = state.startsWith('waiting')
    top = `<p class="status"><span class="dot on"></span> Recording is on on this computer. Last run recorded 14 minutes ago, on #214.</p>
        <p>${waiting ? `<b class="risk">6 records waiting to post.</b> ${waitingWhy(state)}` : '31 records this week, all posted.'}</p>
        <p class="note">Skipped: ${skippedLine()}.</p>
        <div class="actions"><a class="button secondary" href="${href('A', 'off')}">Stop recording</a></div>`
  }
  const posting = state === 'waiting-token' ? `<section class="proto"><h2>Posting</h2>${tokenForm()}</section>` : ''
  return `<section class="proto">${top}${state === 'edited' || state === 'invalid' ? '' : INTENT}</section>
    ${posting}
    <section class="proto"><h2>In CI</h2><p>Paste this after your agent’s step in GitHub Actions. It needs <code>issues: write</code> on the job’s token, and never fails the build.</p>${copyable('ci', CI_STEP)}</section>
    <section class="proto">${otherWays}${howItWorks}</section>`
}

// Variant B: three numbered steps, each done or to do. Turning on goes through a confirm stage that holds the preview.
function variantB(state: State, confirming: boolean): string {
  if (state === 'browser') return browserOnly()
  const on = isOn(state)
  const tick = (done: boolean, warn = false): string => `<span class="tick ${done ? 'done' : warn ? 'warn' : ''}">${done ? '✓' : warn ? '!' : '○'}</span>`
  let one: string
  if (state === 'edited' || state === 'invalid') one = brokenNote(state, 'B')
  else if (on)
    one = `<p>On. Last run recorded 14 minutes ago, on #214. <a href="${href('B', 'off')}">Stop recording</a></p><p class="note">Skipped: ${skippedLine()}.</p>`
  else if (confirming)
    one = `<div class="confirm"><p><b>Turn on recording?</b> This is added to <code>~/.claude/settings.json</code>. Everything else stays, and a backup is saved beside it as <code>settings.json.forecaster-backup</code>.</p>
        ${code(SNIPPET)}
        <p>Recording also counts <b>${PAST.sessions} past sessions</b> on ${PAST.tickets} tickets of ${REPO}, back to ${PAST.oldest}.</p>
        <div class="actions"><a class="button" href="${href('B', 'on')}">Turn on recording</a> <a href="${href('B', 'off')}">Cancel</a></div></div>`
  else one = `<p>Each Claude Code session you end on a ticket’s branch is counted on that ticket.</p><div class="actions"><a class="button" href="${href('B', 'off')}&confirm=1">Record my Claude Code runs</a></div>`
  const postDone = state === 'on' || state === 'waiting-offline'
  const two = !on
    ? `<p class="note">Once recording is on: records are posted with <code>gh</code> if it’s signed in, or a token that can only add comments.</p>`
    : state === 'waiting-token'
      ? `<p><b class="risk">6 records waiting.</b> ${waitingWhy(state)}</p>${tokenForm()}`
      : state === 'waiting-offline'
        ? `<p>Posting with <code>gh</code>, signed in as <code>ralph</code>. <b class="risk">6 records waiting.</b> ${waitingWhy(state)}</p>`
        : `<p>Posting with <code>gh</code>, signed in as <code>ralph</code>. 31 records this week, all posted.</p>`
  return `<ol class="steps">
      <li>${tick(on, state === 'edited' || state === 'invalid')}<div><h2>Record on this computer</h2>${one}${INTENT}</div></li>
      <li>${tick(postDone, state === 'waiting-token')}<div><h2>Post to your tickets</h2>${two}</div></li>
      <li>${tick(false)}<div><h2>Record in CI <span class="note">optional</span></h2><p>Paste after your agent’s step in GitHub Actions. Needs <code>issues: write</code>; never fails the build.</p>${copyable('ci', CI_STEP)}</div></li>
    </ol>
    <section class="proto">${otherWays}${howItWorks}</section>`
}

// Variant C: what was recorded is the page. A one-line status bar with the switch, then a table of tickets with what
// happened to each, skips counted under it; setup bits in a side column. Turning on opens a dialog.
function variantC(state: State): string {
  if (state === 'browser') return browserOnly()
  const on = isOn(state)
  const waiting = state.startsWith('waiting')
  const bar =
    state === 'edited' || state === 'invalid'
      ? `<div class="bar broken">${brokenNote(state, 'C')}</div>`
      : on
        ? `<div class="bar"><span class="dot on"></span> Recording here · last run 14 min ago${waiting ? ` · <b class="risk">6 waiting to post</b>` : ' · all posted'}<a class="right" href="${href('C', 'off')}">Stop recording</a></div>`
        : `<div class="bar"><span class="dot off"></span> Not recording on this computer · ${PAST.sessions} past sessions ready to count<button type="button" class="right" onclick="document.getElementById('turn-on').showModal()">Record my Claude Code runs</button></div>`
  const rows = (on ? RECENT : [])
    .map(
      (r, i) =>
        `<tr><td>${r.ticket}</td><td>${escapeHtml(r.title)}</td><td>${r.runs}</td><td>${r.tokens}</td><td>${r.when}</td><td>${
          r.status === 'mixed' ? '<span class="risk">mixed setups, not counted</span>' : waiting && i < 2 ? '<span class="risk">waiting</span>' : 'posted'
        }</td></tr>`,
    )
    .join('')
  const table = on
    ? `<table class="ledger"><thead><tr><th>Ticket</th><th></th><th>Runs</th><th>Tokens</th><th>Last</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>
       <p class="note">Not recorded: ${SKIPPED.offTicket} sessions not on a ticket’s branch · ${SKIPPED.unreadable} couldn’t be read.</p>`
    : `<p class="note">Nothing recorded yet. Turn recording on and every Claude Code session you end on a ticket’s branch shows up here.</p>`
  const side = `<aside>
      ${waiting ? `<h3>Why waiting</h3><p>${waitingWhy(state)}</p>${state === 'waiting-token' ? tokenForm() : ''}` : ''}
      <h3>In CI</h3><p>Paste after your agent’s step.</p>${copyable('ci', CI_STEP)}
      ${otherWays}${howItWorks}
    </aside>`
  const dialog = `<dialog id="turn-on"><h2>Record your Claude Code runs</h2>
      <p>Adds this hook to <code>~/.claude/settings.json</code>, keeps everything else, backs it up first.</p>${code(SNIPPET)}
      <p>Counts <b>${PAST.sessions} past sessions</b> on ${PAST.tickets} tickets of ${REPO} too, back to ${PAST.oldest}.</p>
      <div class="actions"><a class="button" href="${href('C', 'on')}">Turn on</a> <button type="button" class="secondary" onclick="this.closest('dialog').close()">Cancel</button></div></dialog>`
  return `${bar}${INTENT}<div class="cols"><div>${table}</div>${side}</div>${dialog}`
}

function browserOnly(): string {
  return `<section class="proto"><p class="status"><span class="dot off"></span> Recording your Claude Code runs needs the Forecaster app on your computer. This page in the browser can’t install it.</p></section>
    <section class="proto"><h2>In CI</h2>${copyable('ci', CI_STEP)}</section>
    <section class="proto">${otherWays}</section>`
}

export function renderRecordingUsagePrototype(searchParams: URLSearchParams): string {
  const variant = (searchParams.get('variant') ?? 'A') as Variant
  const state = (searchParams.get('state') ?? 'off') as State
  const body = variant === 'B' ? variantB(state, searchParams.has('confirm')) : variant === 'C' ? variantC(state) : variantA(state)
  const keys = Object.keys(VARIANTS) as Variant[]
  const at = keys.indexOf(variant)
  const prev = keys[(at + keys.length - 1) % keys.length]!
  const next = keys[(at + 1) % keys.length]!
  const options = (Object.keys(STATES) as State[]).map((s) => `<option value="${s}"${s === state ? ' selected' : ''}>${STATES[s]}</option>`).join('')
  const switcher = `<div class="proto-switcher">
      <a href="${href(prev, state)}" id="proto-prev">←</a>
      <span>${variant} (${VARIANTS[variant]})</span>
      <a href="${href(next, state)}" id="proto-next">→</a>
      <select onchange="location.search='variant=${variant}&state='+this.value">${options}</select>
      <a href="${AGENT_SETUPS_PATH}#usage">03 link</a>
    </div>`
  const main = `${body}
    <p><a href="${AGENT_SETUPS_PATH}">Back to Agent setups</a></p>
    ${switcher}
    <style>${STYLE}</style>`
  return htmlPage(AGENT_SETUPS_PATH, HEADER, main, { sidebar: { agentSetups: true }, title: 'Recording usage', script: SCRIPT })
}

const SCRIPT = `
document.addEventListener('click', (e) => {
  const id = e.target.dataset && e.target.dataset.copy
  if (!id) return
  navigator.clipboard.writeText(document.getElementById(id).innerText).then(() => { e.target.textContent = 'Copied'; setTimeout(() => e.target.textContent = 'Copy', 1500) })
})
document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea, select, [contenteditable]')) return
  if (e.key === 'ArrowLeft') document.getElementById('proto-prev').click()
  if (e.key === 'ArrowRight') document.getElementById('proto-next').click()
})`

const STYLE = `
  section.proto, ol.steps li > div { display: flex; flex-direction: column; gap: 12px; max-width: 760px; }
  section.proto h2, ol.steps h2 { margin: 0; font-size: 20px; }
  section.proto p, ol.steps p, aside p { margin: 0; line-height: 1.5; }
  pre { margin: 0; padding: 12px 16px; background: var(--sidebar); border: 1px solid var(--hairline); border-radius: 6px; overflow-x: auto; font-family: var(--mono); font-size: 12px; }
  .status { font-size: 16px; }
  .dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 6px; }
  .dot.on { background: var(--good); } .dot.off { background: var(--faint); }
  .actions { display: flex; gap: 14px; align-items: center; }
  a.button, button { display: inline-block; padding: 8px 14px; border-radius: 6px; border: 1px solid var(--ink); background: var(--ink); color: var(--page); text-decoration: none; cursor: pointer; }
  a.button.secondary, button.secondary { background: transparent; color: var(--ink); border-color: var(--border); }
  details { border-top: 1px solid var(--hairline); padding: 10px 0; }
  details > summary { cursor: pointer; font-weight: 600; }
  details[open] > *:not(summary) { margin-top: 10px; }
  .copyable { position: relative; } .copyable button { position: absolute; top: 6px; right: 6px; padding: 4px 10px; font-size: 12px; background: var(--page); }
  form.token { display: flex; flex-direction: column; gap: 10px; }
  form.token label { display: flex; flex-direction: column; gap: 4px; }
  form.token input { padding: 6px 8px; border: 1px solid var(--border); border-radius: 6px; max-width: 420px; }
  ol.steps { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 28px; }
  ol.steps li { display: grid; grid-template-columns: 36px 1fr; gap: 12px; }
  .tick { width: 28px; height: 28px; border-radius: 50%; border: 1px solid var(--border); display: grid; place-items: center; color: var(--faint); }
  .tick.done { background: var(--good); border-color: var(--good); color: white; } .tick.warn { background: var(--risk); border-color: var(--risk); color: white; }
  .confirm { border: 1px solid var(--border); border-radius: 8px; padding: 16px; display: flex; flex-direction: column; gap: 12px; background: white; }
  .bar { display: flex; align-items: center; gap: 6px; padding: 12px 16px; border: 1px solid var(--border); border-radius: 8px; background: white; }
  .bar.broken { flex-direction: column; align-items: flex-start; gap: 10px; }
  .bar .right { margin-left: auto; }
  .cols { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 32px; align-items: start; }
  aside { display: flex; flex-direction: column; gap: 10px; font-size: 13px; } aside h3 { margin: 6px 0 0; font-size: 14px; }
  table.ledger { width: 100%; border-collapse: collapse; } table.ledger th, table.ledger td { text-align: left; padding: 8px 10px 8px 0; border-bottom: 1px solid var(--hairline); }
  dialog { border: 1px solid var(--border); border-radius: 10px; padding: 24px; max-width: 620px; } dialog > * + * { margin-top: 12px; }
  .actions.start { justify-content: flex-start; }
  .intent { display: flex; flex-direction: column; gap: 6px; max-width: 760px; font-size: 13px; color: var(--text-2); }
  .intent p { margin: 0; line-height: 1.5; }
  .proto-switcher { position: fixed; bottom: 18px; left: 50%; transform: translateX(-50%); display: flex; gap: 12px; align-items: center; padding: 8px 16px; border-radius: 999px; background: #111; color: #fff; box-shadow: 0 4px 16px rgba(0,0,0,.3); font-size: 13px; z-index: 10; }
  .proto-switcher a { color: #fff; text-decoration: none; font-weight: 700; }
  .proto-switcher select { font: inherit; }
`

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

// Diagrams for variant A, in place of the intent's words.
function box(x: number, y: number, w: number, h: number, lines: string[], strong = false): string {
  const t = lines.map((l, i) => `<text x="${x + w / 2}" y="${y + h / 2 + (i - (lines.length - 1) / 2) * 17 + 5}" text-anchor="middle"${i === 0 ? ' font-weight="600"' : ''}>${l}</text>`).join('')
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${strong ? 'var(--ink)' : 'var(--page)'}" stroke="var(--border)"/>${strong ? t.replaceAll('<text ', '<text fill="var(--page)" ') : t}`
}
function arrow(x1: number, y1: number, x2: number, y2: number, label = ''): string {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2
  return `<path d="M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}" fill="none" stroke="var(--muted)" stroke-width="1.5" marker-end="url(#ah)"/>${label ? `<text x="${mx}" y="${my - 8}" text-anchor="middle" class="lbl">${label}</text>` : ''}`
}
const FLOW = `<figure class="diagram">
        <figcaption><b>Every Claude Code run on your team’s tickets is measured, wherever it runs.</b></figcaption>
        <svg viewBox="0 0 960 300" width="100%" role="img" aria-label="Each computer and CI post usage to the ticket; every copy of Forecaster counts it">
          <defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="var(--muted)"/></marker></defs>
          ${box(0, 20, 190, 60, ['Your computer', 'Claude Code session ends'])}
          ${box(0, 120, 190, 60, ['A teammate’s computer', 'Claude Code session ends'])}
          ${box(0, 220, 190, 60, ['CI runner', 'agent’s step finishes'])}
          ${arrow(190, 50, 280, 50, 'hook')}
          ${arrow(190, 150, 280, 150, 'hook')}
          ${box(280, 20, 170, 60, ['Outbox', 'on that computer'])}
          ${box(280, 120, 170, 60, ['Outbox', 'on that computer'])}
          ${arrow(450, 50, 580, 135)}<text x="515" y="104" text-anchor="middle" class="lbl">gh or recording token</text>
          ${arrow(450, 150, 580, 150)}
          ${arrow(190, 250, 580, 165)}<text x="330" y="274" text-anchor="middle" class="lbl">job’s GITHUB_TOKEN</text>
          ${box(580, 110, 170, 80, ['Ticket #214', 'usage comments'], true)}
          ${arrow(750, 150, 790, 150)}
          ${box(790, 110, 170, 80, ['Every copy', 'of Forecaster', 'counts them'])}
        </svg>
        <p class="note">The <b>hook</b> saves each session’s usage to the outbox, with no network. Forecaster then posts it with <code>gh</code> if it’s signed in, or else with a <b>recording token</b>: one you make that can only add comments, asked for only when it’s needed. Turn it on on each computer you use. The app can’t reach a teammate’s, so each of them does the same.</p>
      </figure>`

const BRANCHES = `<figure class="diagram">
        <figcaption><b>Only work on a ticket counts</b>, because tickets are what gets forecast. The branch names the ticket.</figcaption>
        <div class="branches">
          <code>agent/214-fix-login</code><span class="arr">→</span><span class="good">#214</span>
          <code>214-fix-login</code><span class="arr">→</span><span class="good">#214</span>
          <code>feature/SHOP-123-login</code><span class="arr">→</span><span class="good">SHOP-123</span>
          <code>main</code><span class="arr">→</span><span class="muted">not recorded: no ticket</span>
        </div>
      </figure>`

const HEADER: PageHeader = {
  context: 'Agent setups',
  heading: 'Recording usage',
  lede: 'Your Claude Code runs can count what they use on their tickets, so usage per ticket is measured, not guessed. Only Claude Code is supported for now: other harnesses can’t record yet.',
}

// Copy shared by every variant, so the variants differ only in layout.
const ADDS = `Adds the lines below to <code>~/.claude/settings.json</code>: a <b>hook</b>, which Claude Code runs whenever a session ends. It keeps everything else in the file, and backs it up first as <code>settings.json.forecaster-backup</code>.`
const PAST_LINE = `It also counts past usage on <b>${PAST.tickets} tickets</b> of ${REPO}, from the ${PAST.sessions} sessions still in your agent’s history, back to ${PAST.oldest}. A session is one Claude Code conversation; a ticket usually has several, and they add up.`
const WHY_POSTING = `Records wait in this computer’s outbox until they’re posted to their tickets. Only then do your teammates’ copies of the app count them.`
const WHY_TOKEN = `Your ticket connection is read-only, so Forecaster never writes to your tracker with it. Posting uses <code>gh</code> if it’s signed in, or else a <b>recording token</b>, which can do one thing: add a usage comment to a ticket.`
const CI_HEADING = 'Write CI runs’ usage to their tickets'
const CI_NOTE = `Agent runs in GitHub Actions can post what they use to their tickets too. Paste this after your agent’s step: it needs <code>issues: write</code> on the job’s token, and never fails the build.`
const CI_ON = 'Recording in CI too: 12 of this week’s records came from GitHub Actions, the last on #211.'
// The CI step is shown only until CI records too; after that, one status line and no step. In the canned data CI is in
// place in every state but Off (and the browser, which can't tell).
const ciInPlace = (state: State): boolean => state !== 'off' && state !== 'browser'
const CI_STATUS = `<p class="status"><span class="dot on"></span> ${CI_ON}</p>`
const ciSetup = (): string => `<p>${CI_NOTE}</p>${copyable("ci", CI_STEP)}`
const SKILL = `<section class="proto confirm"><p><b>Or do both in one from within Claude Code:</b> <a href="#">add the Forecaster skill</a>, then ask Claude to turn on recording. It adds the hook on this computer and the Record usage step to your CI workflow.</p></section>`
const STATUS_OFF = 'Recording is off on this computer.'
const STATUS_ON = 'Recording is on on this computer. Last run recorded 14 minutes ago, on #214.'
const POSTING_WITH = 'Posting with <code>gh</code>, signed in as <code>ralph</code>.'
const WAITING = '6 records waiting to post.'
const ALL_POSTED = '31 records this week, all posted.'
const TURN_ON = 'Turn on recording'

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
  return `Not recorded: ${SKIPPED.offTicket} sessions weren’t on a ticket’s branch · ${SKIPPED.unreadable} session couldn’t be read · ${SKIPPED.mixed} tickets were worked with mixed setups and not counted for any`
}

function tokenForm(): string {
  return `<form class="token" onsubmit="event.preventDefault(); const p = new URLSearchParams(location.search); p.set('state', 'on'); location.search = p">
          <p><b>Why posting:</b> ${WHY_POSTING}</p>
          <p><b>Why a separate token:</b> ${WHY_TOKEN}</p>
          <p><b>Which token:</b> <code>gh</code> isn’t signed in here, so <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">make a fine-grained token on GitHub</a> with access to <code>${REPO}</code> only and one permission, <b>Issues: read and write</b>. It’s kept in this computer’s keychain.</p>
          <label for="token">Recording token</label>
          <div class="field"><input id="token" type="password" placeholder="github_pat_…"><button type="submit">Save token</button></div>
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
    top = `<p class="status"><span class="dot off"></span> ${STATUS_OFF}</p>
        <div class="actions start"><a class="button" href="${href('A', 'on')}">Record my Claude Code runs</a></div>
        <p>${ADDS}</p>
        ${code(SNIPPET)}
        <p>${PAST_LINE}</p>`
  } else if (state === 'edited' || state === 'invalid') {
    top = brokenNote(state, 'A')
  } else {
    const waiting = state.startsWith('waiting')
    top = `<p class="status"><span class="dot on"></span> ${STATUS_ON}</p>
        <p>${state === 'waiting-token' ? '' : `${POSTING_WITH} `}${waiting ? `<b class="risk">${WAITING}</b> ${waitingWhy(state)}` : ALL_POSTED}</p>
        <p class="note">${skippedLine()}.</p>
        <div class="actions"><a class="button secondary" href="${href('A', 'off')}">Stop recording</a></div>`
  }
  const posting = state === 'waiting-token' ? `<section class="proto"><h2>Posting</h2>${tokenForm()}</section>` : ''
  return `<section class="proto">${top}</section>

    ${posting}
    <section class="proto">${ciInPlace(state) ? CI_STATUS : `<h2>${CI_HEADING}</h2>${ciSetup()}`}</section>
    ${state === 'off' ? SKILL : ''}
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
    one = `<p>${STATUS_ON} <a href="${href('B', 'off')}">Stop recording</a></p><p class="note">${skippedLine()}.</p>`
  else if (confirming)
    one = `<div class="confirm"><p><b>Turn on recording?</b> ${ADDS}</p>
        ${code(SNIPPET)}
        <p>${PAST_LINE}</p>
        <div class="actions"><a class="button" href="${href('B', 'on')}">${TURN_ON}</a> <a href="${href('B', 'off')}">Cancel</a></div></div>`
  else one = `<p>${STATUS_OFF} Each Claude Code session you end on a ticket’s branch is counted on that ticket.</p><div class="actions"><a class="button" href="${href('B', 'off')}&confirm=1">Record my Claude Code runs</a></div>`
  const postDone = state === 'on' || state === 'waiting-offline'
  const two = !on
    ? `<p>${WHY_POSTING}</p><p class="note">${WHY_TOKEN}</p>`
    : state === 'waiting-token'
      ? `<p><b class="risk">${WAITING}</b> ${waitingWhy(state)}</p>${tokenForm()}`
      : state === 'waiting-offline'
        ? `<p>${POSTING_WITH} <b class="risk">${WAITING}</b> ${waitingWhy(state)}</p>`
        : `<p>${POSTING_WITH} ${ALL_POSTED}</p>`
  return `<ol class="steps">
      <li>${tick(on, state === 'edited' || state === 'invalid')}<div><h2>Record on this computer</h2>${one}</div></li>
      <li>${tick(postDone, state === 'waiting-token')}<div><h2>Post to your tickets</h2>${two}</div></li>
      <li>${tick(ciInPlace(state))}<div><h2>${CI_HEADING}${ciInPlace(state) ? '' : ' <span class="note">optional</span>'}</h2>${ciInPlace(state) ? CI_STATUS : ciSetup()}</div></li>
    </ol>
    ${state === 'off' ? SKILL : ''}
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
        ? `<div class="bar"><span class="dot on"></span> ${STATUS_ON} ${waiting ? `<b class="risk">${WAITING}</b>` : ALL_POSTED}<a class="right" href="${href('C', 'off')}">Stop recording</a></div>`
        : `<div class="bar"><span class="dot off"></span> ${STATUS_OFF} Past usage on ${PAST.tickets} tickets is ready to count.<button type="button" class="right" onclick="document.getElementById('turn-on').showModal()">Record my Claude Code runs</button></div>`
  const rows = (on ? RECENT : [])
    .map(
      (r, i) =>
        `<tr><td>${r.ticket}</td><td>${escapeHtml(r.title)}</td><td>${r.runs}</td><td>${r.tokens}</td><td>${r.when}</td><td>${
          r.status === 'mixed' ? '<span class="risk">mixed setups, not counted</span>' : waiting && i < 2 ? '<span class="risk">waiting</span>' : 'posted'
        }</td></tr>`,
    )
    .join('')
  const table = on
    ? `<table class="ledger"><thead><tr><th>Ticket</th><th></th><th>Sessions</th><th>Tokens</th><th>Last</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>
       <p class="note">${skippedLine()}.</p>`
    : `<p class="note">Nothing recorded yet. Turn recording on and every Claude Code session you end on a ticket’s branch shows up here.</p>`
  const side = `<aside>
      ${waiting ? `<h3>Why waiting</h3><p>${state === 'waiting-token' ? '' : `${POSTING_WITH} `}${waitingWhy(state)}</p>${state === 'waiting-token' ? tokenForm() : ''}` : ''}
      ${ciInPlace(state) ? CI_STATUS : `<h3>${CI_HEADING}</h3>${ciSetup()}`}
      ${state === 'off' ? SKILL.replace('proto confirm', 'proto confirm wide') : ''}
      ${otherWays}${howItWorks}
    </aside>`
  const dialog = `<dialog id="turn-on"><h2>Record your Claude Code runs</h2>
      <p>${ADDS}</p>${code(SNIPPET)}
      <p>${PAST_LINE}</p>
      <div class="actions"><a class="button" href="${href('C', 'on')}">${TURN_ON}</a> <button type="button" class="secondary" onclick="this.closest('dialog').close()">Cancel</button></div></dialog>`
  return `${bar}<div class="cols${on ? '' : ' single'}"><div>${table}</div>${side}</div>${dialog}`
}

function browserOnly(): string {
  return `<section class="proto"><p class="status"><span class="dot off"></span> Recording usage works only in the Forecaster app on your computer. This copy in the browser connects to nothing, so it can’t read your tickets, and the usage on them wouldn’t show here even if it were recorded.</p></section>`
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
  const about = `<details class="about"${state === 'off' ? ' open' : ''}><summary>What recording is for, and how it decorates your tickets</summary>${FLOW}${BRANCHES}</details>`
  const main = `${about}
    ${body}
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
  form.token .field { display: flex; gap: 8px; align-items: stretch; max-width: 520px; }
  form.token input { flex: 1; min-width: 0; padding: 6px 8px; border: 1px solid var(--border); border-radius: 6px; }
  form.token label { margin-bottom: -6px; font-weight: 600; }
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
  .diagram { margin: 0; display: flex; flex-direction: column; gap: 10px; }
  .diagram figcaption { font-size: 14px; }
  .diagram svg { max-width: 960px; font-size: 13px; fill: var(--ink); }
  .diagram svg .lbl { font-size: 12px; fill: var(--muted); }
  .branches { display: grid; grid-template-columns: max-content max-content max-content; gap: 6px 14px; align-items: center; font-size: 13px; }
  .branches .arr { color: var(--muted); }
  .branches .good { color: var(--good); font-weight: 600; }
  .branches .muted { color: var(--muted); }
  .about { border: 1px solid var(--border); border-radius: 8px; padding: 12px 16px; margin-bottom: 24px; }
  .about summary { cursor: pointer; font-weight: 600; }
  .about[open] summary { margin-bottom: 14px; }
  .about .diagram + .diagram { margin-top: 18px; }
  .cols.single { grid-template-columns: minmax(0, 1fr); }
  section.proto.wide { max-width: none; }
  .intent { display: flex; flex-direction: column; gap: 6px; max-width: 760px; font-size: 13px; color: var(--text-2); }
  .intent p { margin: 0; line-height: 1.5; }
  .proto-switcher { position: fixed; bottom: 18px; left: 50%; transform: translateX(-50%); display: flex; gap: 12px; align-items: center; padding: 8px 16px; border-radius: 999px; background: #111; color: #fff; box-shadow: 0 4px 16px rgba(0,0,0,.3); font-size: 13px; z-index: 10; }
  .proto-switcher a { color: #fff; text-decoration: none; font-weight: 700; }
  .proto-switcher select { font: inherit; }
`

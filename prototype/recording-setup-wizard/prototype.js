const NAMES = { a: 'A: its own page', b: 'B: a dialog', c: 'C: all on one page' }
const SCREENS = ['off', 'record', 'post', 'done', 'setups', 'manage']
const fresh = () => ({ v: 'a', s: 'off', repo: true, takes: true, repoSet: false, filled: false, said: '', posting: false, arrived: false })
let st = fresh()
const REPO = 'shop-team/shop'
const btn = (act, text, cls = '') => `<button type="button" data-act="${act}" class="${cls}">${text}</button>`

/* ---- the steps' content, the same words in every layout ---- */
const recordBody = () => `
  <p>When a Claude Code session ends, Forecaster saves its token counts in a file on this computer. You then see how many tokens each ticket really took.</p>
  <div class="keeps">
    <div><h3>What it keeps</h3><ul><li>Token counts, model and effort</li><li>The time, session id and Claude Code version</li><li>The ticket your branch names</li><li>Where the session’s transcript is, including the folder’s name</li></ul></div>
    <div><h3>What it never keeps</h3><ul><li>What you typed</li><li>What Claude wrote</li></ul><p class="muted" style="margin-top:10px">Nothing leaves this computer in this step.</p></div>
  </div>
  <p>Turning it on adds one hook to your Claude Code settings, after backing them up. It also records the 3 past sessions Claude Code still has, back to 14 Dec 2026.</p>`
const recordLines = () => `<details><summary>See the exact lines it adds to <code>settings.json</code></summary><pre>{
  "hooks": [
    {
      "type": "command",
      "command": "/usr/local/bin/node",
      "args": [
        "/home/dev/forecaster/data/recording/hook/sessionEndHook.mjs",
        "/home/dev/forecaster/data/recording/ledger"
      ],
      "timeout": 10
    }
  ]
}</pre></details>`
const recordActs = () => btn('turnOn', 'Turn on recording', 'primary') + btn('cancel', 'Cancel', 'text')

const hasRepo = () => st.repo || st.repoSet
const postIntro = () =>
  `<p>Forecaster can add each ticket’s token counts to the ticket as a comment. Your whole team’s Forecaster then counts them, and anyone who can open the ticket can read them.</p>`
const postBody = () =>
  hasRepo()
    ? `${postIntro()}
  <ol class="do">
    <li><div><h3>Create a token for <code>${REPO}</code></h3>
      <div>${btn('github', 'Create token on GitHub <span aria-hidden="true">&nbsp;↗</span>')}</div>
      <p>GitHub opens with the name, owner, expiry and permission filled in. Under <b>Repository access</b>, choose <b>Only select repositories</b> and pick <code>${REPO}</code>. Then generate the token and copy it.</p></div></li>
    <li><div><h3>Paste it here</h3>
      <div class="field"><label>Recording token<input id="token" type="password" readonly autocomplete="off" value="${st.filled ? 'made-up-example-token' : ''}" aria-describedby="said" aria-invalid="${st.said === 'refused'}"></label>${btn('save', 'Check and save', 'primary')}</div>
      <p id="said" role="status" class="said ${st.said === 'refused' || st.said === 'empty' ? 'bad' : 'muted'}">${
        st.said === 'refused'
          ? 'GitHub refused this token, so it wasn’t saved. Check you copied all of it, or create another.'
          : st.said === 'empty'
            ? 'Paste the token first.'
            : 'Saving it also posts the usage already recorded for #214 and #231.' +
              (st.filled ? '<br>[Prototype: GitHub would open here. A made-up token is filled in for you.]' : '')
      }</p></div></li>
  </ol>
  <p class="muted">The token stays in this computer’s keychain. It can also edit, label and close the repo’s issues, because GitHub has nothing narrower.</p>`
    : `${postIntro()}
  <div class="field"><label>Your team’s GitHub repo<input id="repo" readonly value="${REPO}"></label>${btn('useRepo', 'Use this repo', 'primary')}</div>
  <p class="muted">You don’t need a milestone to record usage. You can set one up later on Inputs.</p>`
const postActs = () => btn('skip', 'Skip: record on this computer only')

const doneRows = (manage) => `<div class="rows">
  <div><h3>This computer</h3><p><b class="good">Recording is on.</b> ${st.arrived ? 'Last session: today, 10:42, on #240.' : '3 past sessions recorded.'}</p>${manage ? btn('stop', 'Stop recording', 'small') : '<span></span>'}</div>
  <div><h3>Your tickets</h3><p>${st.posting ? `<b class="good">Posting to ${REPO}.</b> ${st.arrived ? '3 comments posted, the last on #240.' : 'Comments posted on #214 and #231.'}` : 'Not posting. Usage stays on this computer.'}</p>${st.posting ? (manage ? btn('toPost', 'Replace token', 'small') : '<span></span>') : btn('toPost', 'Set up posting', 'small')}</div>
</div>`
const nextSaid =
  () => `<div class="tight" role="status" style="min-height:70px"><h3>${st.arrived ? '<span class="good">Your first session is recorded.</span>' : 'What happens next'}</h3>
  <p>${st.arrived ? `It took 412,300 tokens on #240${st.posting ? ', and the ticket has its comment' : ''}. Every session from here on is recorded the same way.` : 'Work as usual. When you end a Claude Code session on a branch that names a ticket, such as <code style="white-space:nowrap">240-gift-cards</code>, it shows here.'}</p></div>`
const folds = () =>
  `<div class="folds" style="max-width:760px"><details><summary>What it keeps</summary><p>The same two lists as in step 1, and how long the ledger is kept.</p></details><details><summary>Record CI runs</summary><p>The GitHub Actions step, as today.</p></details><details><summary>Other ways to record</summary><p>The command-line recorder, as today.</p></details></div>`

/* ---- screens ---- */
const setups = () => {
  const on = st.s === 'setups'
  return `<header><h1 tabindex="-1">No agent setups yet.</h1><p class="lede">The ways your team builds its tickets with AI agents, and what each bills.</p></header>
  <section class="status" aria-label="Recording">${
    on
      ? `<div class="tight"><h3 class="good">Recording is on</h3><p>${st.posting ? `Usage is posted to ${REPO}’s tickets.` : 'Usage stays on this computer.'}</p></div>${btn('manage', 'Manage recording')}`
      : `<div class="tight" style="max-width:430px"><h3>Recording is off on this computer</h3><p>Turn it on to see how many tokens each ticket really took. You can also share the counts on your team’s tickets.</p></div>${btn('start', 'Set up recording', 'primary')}`
  }</section>
  <div class="tight"><div class="quietrow">Prices last fetched from models.dev on 23 Dec 2026.</div><div class="quietrow">Usage records haven’t been read from the tracker yet.</div></div>
  <p class="muted">The rest of Agent setups follows here, unchanged.</p>`
}
const TITLES = { record: 'Record on this computer', post: 'Post to your tickets', done: 'Recording is on' }
const skipped = () => !st.posting && ['done', 'manage'].includes(st.s)
const stepList = () => {
  const at = ['record', 'post', 'done'].indexOf(st.s)
  return `<ol class="steps" aria-label="Steps">${['This computer', skipped() ? 'Your tickets (skipped)' : 'Your tickets (optional)', 'Done'].map((t, i) => `<li ${i === at ? 'aria-current="step"' : ''}>${i < at && !(i === 1 && skipped()) ? '<span class="tick">✓<span class="sr"> done</span></span>' : i + 1} ${t}</li>`).join('')}</ol>`
}
const body = () => ({ record: recordBody, post: postBody, done: () => doneRows(false) + nextSaid() })[st.s]()
const acts = () => ({ record: recordActs, post: postActs, done: () => btn('finish', 'Finish', 'primary') })[st.s]()
const pageA = () => `<header><p class="context">Agent setups</p><h1>Set up recording</h1></header>${stepList()}
  <section class="stack"><h2 tabindex="-1">${TITLES[st.s]}</h2>${body()}<div class="actions">${acts()}</div>${st.s === 'record' ? recordLines() : ''}</section>`
const dialogB = () => `<div class="shade"><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dh">${stepList()}
  <div class="scroll"><div class="stack"><h2 id="dh" tabindex="-1">${TITLES[st.s]}</h2>${body()}${st.s === 'record' ? recordLines() : ''}</div></div><div class="foot actions">${acts()}</div></div></div>`
const manage = () =>
  `<header><p class="context">Agent setups</p><h1 tabindex="-1">Recording usage</h1></header><div style="max-width:760px">${doneRows(true)}</div>${folds()}`
const pageC = () => {
  const at = { record: 0, post: 1, done: 2, manage: 2 }[st.s]
  const sec = (i, title, full, line) =>
    `<section class="${i === at ? 'now' : i < at && !(i === 1 && skipped()) ? 'ok' : 'later'}" ${i === at ? 'aria-current="step"' : ''}><span class="n" aria-hidden="true">${i < at && !(i === 1 && skipped()) ? '✓' : i + 1}</span><div class="body">${i === at ? `<h2 tabindex="-1">${title}</h2>${full()}` : `<div class="line"><div class="tight"><h2>${title}</h2><p class="muted">${line[i < at ? 0 : 1]}</p></div>${i < at ? line[2] : ''}</div>`}</div></section>`
  return `<header><p class="context">Agent setups</p><h1>Recording usage</h1></header><div class="check">
  ${sec(0, 'Record on this computer', () => recordBody() + `<div class="actions">${recordActs()}</div>` + recordLines(), ['Recording is on. 3 past sessions recorded.', '', btn('stop', 'Stop recording', 'small')])}
  ${sec(1, 'Post to your tickets', () => postBody() + `<div class="actions">${postActs()}</div>`, [st.posting ? `Posting to ${REPO}. ${st.arrived ? '3 comments posted, the last on #240.' : 'Comments posted on #214 and #231.'}` : 'Not posting. Usage stays on this computer.', 'Optional. Share each ticket’s token counts with your team.', btn('toPost', st.posting ? 'Replace token' : 'Set up posting', 'small')])}
  ${sec(2, 'See your first session', nextSaid, ['', 'It shows here when a session ends.', ''])}</div>${at === 2 ? folds() : ''}`
}
const bar =
  () => `<span class="grp"><button type="button" data-act="prev" aria-label="Previous layout">←</button><span class="which">${NAMES[st.v]}</span><button type="button" data-act="next" aria-label="Next layout">→</button></span>
  <span class="grp">Pretend: <button type="button" data-act="tRepo" aria-pressed="${!st.repo}">${st.repo ? 'Repo is connected' : 'No repo connected'}</button><button type="button" data-act="tTakes" aria-pressed="${!st.takes}">${st.takes ? 'GitHub accepts the token' : 'GitHub refuses the token'}</button><button type="button" data-act="arrive" ${['done', 'manage', 'setups'].includes(st.s) ? '' : 'disabled'}>A session ends</button></span>
  <button type="button" data-act="reset">Start again</button>`

function draw(focus) {
  const wizard = ['record', 'post', 'done'].includes(st.s)
  const app = document.getElementById('app')
  let html
  if (st.s === 'off' || st.s === 'setups') html = setups()
  else if (st.v === 'c') html = pageC()
  else if (st.s === 'manage') html = manage()
  else if (st.v === 'a') html = pageA()
  else html = setups() + dialogB()
  app.innerHTML = html
  document.getElementById('bar').innerHTML = bar()
  document.body.style.setProperty('--bar', document.getElementById('bar').offsetHeight + 'px')
  if (focus === 'screen') {
    const h = app.querySelector('.dialog h2, .now h2') ?? (wizard ? app.querySelector('h2') : app.querySelector('h1'))
    h?.setAttribute('tabindex', '-1')
    h?.focus({ preventScroll: true })
    if (st.v !== 'c') scrollTo(0, 0)
    else {
      const y = h.getBoundingClientRect().top
      if (y < 80 || y > innerHeight - 200) scrollBy(0, y - 90)
    }
  } else if (focus) document.querySelector(focus)?.focus({ preventScroll: true })
}
const go = (s) => {
  st.s = s
  st.said = ''
  if (s === 'post') st.filled = false
  if (location.hash !== `#${st.v}-${s}`) location.hash = `${st.v}-${s}`
  draw('screen')
}
const swap = (d) => {
  const k = 'abc'
  st.v = k[(k.indexOf(st.v) + d + 3) % 3]
  location.hash = `${st.v}-${st.s}`
  draw(`[data-act=${d > 0 ? 'next' : 'prev'}]`)
}
const ACTS = {
  start: () => go('record'),
  turnOn: () => go('post'),
  cancel: () => go('off'),
  skip: () => {
    st.posting = false
    go('done')
  },
  useRepo: () => {
    st.repoSet = true
    draw('[data-act=github]')
  },
  github: () => {
    st.filled = true
    st.said = ''
    draw('[data-act=save]')
  },
  save: () => {
    if (!st.filled) {
      st.said = 'empty'
      return draw('#token')
    }
    if (!st.takes) {
      st.said = 'refused'
      st.filled = false
      return draw('#token')
    }
    st.posting = true
    go('done')
  },
  finish: () => go('setups'),
  manage: () => go('manage'),
  toPost: () => go('post'),
  stop: () => {
    st.posting = false
    st.arrived = false
    go('off')
  },
  arrive: () => {
    if (['done', 'manage', 'setups'].includes(st.s)) {
      st.arrived = true
      draw('[data-act=arrive]')
    }
  },
  tRepo: () => {
    st.repo = !st.repo
    st.repoSet = false
    draw('[data-act=tRepo]')
  },
  tTakes: () => {
    st.takes = !st.takes
    draw('[data-act=tTakes]')
  },
  prev: () => swap(-1),
  next: () => swap(1),
  reset: () => {
    const v = st.v
    st = { ...fresh(), v }
    go('off')
  },
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]')
  if (b) ACTS[b.dataset.act]()
})
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input')) return
  if (e.key === 'ArrowLeft') swap(-1)
  if (e.key === 'ArrowRight') swap(1)
  if (e.key === 'Escape' && st.v === 'b' && st.s === 'record') go('off')
})
const fromHash = () => {
  const m = /^#([abc])-(\w+)$/.exec(location.hash)
  if (m && SCREENS.includes(m[2]) && (m[1] !== st.v || m[2] !== st.s)) {
    st.v = m[1]
    st.s = m[2]
    return true
  }
  return false
}
addEventListener('hashchange', () => {
  if (fromHash()) draw('screen')
})
const boot = (d) => {
  if (d?.s) st = { ...st, ...d }
  fromHash()
  draw()
}
window.claude?.hot?.snapshot?.(() => st)
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot()

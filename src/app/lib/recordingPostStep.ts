import type { TeamPosting } from '../recordingSwitch.js'
import { escapeHtml } from '../html.js'
import { code, shownAt } from './recordingParts.js'

// The Recording usage page's Post to your tickets (spec #489, #605, #606): one line until recording is on; then, for
// each connected GitHub repo, which token to make and the field with Save beside it, or, once saved, one line of ADR
// 0013's on its usage comments: all posted, waiting, the tracker unreachable (with Post now), or the token refused.
// What went wrong shows only when it did: the keychain or the hook's read of it failing, a token not saved, said at the
// field, and each comment a ticket refused, with Post again and Remove, which asks first. The token typed is never shown
// back. Recording against Jira tickets isn't in this release, and the section says so.

/** Where the step's form posts a recording token. */
export const TOKEN_FORM_PATH = '/agent-setups/recording-usage/token'

/** Where the step's other forms post: Post now, Post again, and Remove once asked. */
export const POSTING_FORMS = {
  postNow: '/agent-setups/recording-usage/post-now',
  postAgain: '/agent-setups/recording-usage/post-again',
  remove: '/agent-setups/recording-usage/remove',
} as const

/** The page's query that opens Remove's dialog, asking first, for the run id it names. */
export const REMOVE_DIALOG = 'remove'

/** Where GitHub makes the token: a link, which loads nothing until followed. */
const MAKE_TOKEN = 'https://github.com/settings/personal-access-tokens/new'

/** A token the page's form gave that wasn't saved: the team it was for, and why. */
export interface TokenRefused {
  team: string
  why: string
}

/** A team's posting whose team is a GitHub repo, the one tracker recording posts to in this release. */
type RepoPosting = TeamPosting & { team: { tracker: 'github' } }

/** What the section shows: each connected team's posting, a token refused, whether recording is on, and whether a team is connected to Jira. */
export interface Posting {
  posting: readonly TeamPosting[]
  refused?: TokenRefused
  on: boolean
  jira: boolean
}

/** The section's body. */
export function postStep({ posting, refused, on, jira }: Posting): string {
  const repos = posting.filter((one): one is RepoPosting => one.team.tracker === 'github')
  const noJira = jira ? '<p>Recording against Jira tickets isn’t available yet. Usage on them is still recorded on this computer, with no ticket.</p>' : ''
  if (repos.length === 0) {
    return noJira || '<p>To post usage to your team’s tickets, first connect its GitHub repo on the <a href="/inputs">Inputs screen</a>.</p>'
  }
  // with recording off, only a team already posting has anything to show
  const shown = repos.filter((one) => on || inUse(one) || refused?.team === one.team.id)
  if (shown.length === 0) return `<p>Once recording is on, you can also post each ticket’s usage to the ticket, for your whole team to count.</p>${noJira}`
  const teams = shown.map((one) => teamPosting(one, repos.length > 1, refused?.team === one.team.id ? refused.why : undefined))
  return `<p>Puts each ticket’s usage on the ticket as a comment, so your whole team’s Forecaster counts it.</p>
${teams.join('\n')}
        ${noJira}`
}

const inUse = ({ token, waiting, refused }: TeamPosting): boolean => token !== 'none' || waiting > 0 || refused.length > 0

/** One repo's posting: its line and what went wrong, then its token's field, closed where a saved one works. */
function teamPosting(posting: RepoPosting, named: boolean, refused: string | undefined): string {
  const { team, token, hookUnread, lastTry, waiting } = posting
  const failed = typeof token === 'object' ? `<p role="alert">This computer’s keychain couldn’t be read: ${escapeHtml(token.failed)}</p>` : ''
  const unread = hookUnread
    ? `<p role="alert">The hook couldn’t read the recording token from the keychain on ${escapeHtml(shownAt(hookUnread.at))}. The keychain answered: ${escapeHtml(hookUnread.why)} Until it can, the session’s usage waits on this computer. A locked keychain needs unlocking, a missing addon the app started again, and a token it can’t read saving again.</p>`
    : ''
  const works = token === 'saved' && refused === undefined && !hookUnread && !(waiting > 0 && lastTry?.outcome === 'tokenRefused')
  const form = tokenForm(team, refused)
  return `        <div class="recording-team">
        ${named ? `<h3>${escapeHtml(team.repo)}</h3>` : ''}
        ${postingLine(posting)}${refusals(posting)}${failed}${unread}
        ${works ? `<details><summary>Replace the token</summary><div>${form}</div></details>` : form}
        </div>`
}

/** Which token to make, and the field with Save beside it; a token refused is said there, with the field focused. */
function tokenForm(team: RepoPosting['team'], refused: string | undefined): string {
  const why = `token-refused-${escapeHtml(team.id)}`
  const invalid = refused === undefined ? '' : ` aria-invalid="true" aria-describedby="${why}" autofocus`
  return `<p>Make a <a href="${MAKE_TOKEN}" target="_blank" rel="noopener">fine-grained token</a> for ${code(team.repo)} only, with Issues: Read and write and an expiry, then paste it here.</p>
        <form method="post" action="${TOKEN_FORM_PATH}" class="recording-token">
          <input type="hidden" name="team" value="${escapeHtml(team.id)}">
          <label>Recording token <input type="password" name="token" autocomplete="off" spellcheck="false"${invalid}></label>
          <button type="submit">Save</button>
        </form>${
          refused === undefined
            ? ''
            : `
        <p role="alert" id="${why}">That token wasn’t saved. ${escapeHtml(refused)}</p>`
        }`
}

/** Whether a token is saved, and ADR 0013's one line on the team's usage comments: nothing of them before any is queued or a token saved, or where only refused ones wait. */
function postingLine({ team, token, waiting, refused, lastTry, hookUnread }: RepoPosting): string {
  const saved = token === 'saved' ? `A recording token for ${code(team.repo)} is saved.` : ''
  if (waiting === 0) {
    // a refused comment says itself, below: its ticket's lines aren't posted
    if (refused.length > 0 || (token !== 'saved' && lastTry === undefined)) return saved && `<p>${saved}</p>`
    const last = lastTry?.outcome === 'posted' ? ` Last posted ${escapeHtml(shownAt(lastTry.at))}.` : ''
    return `<p data-posting="posted">${saved} <span class="recording-on">Every ticket’s lines are posted.</span>${last}</p>`
  }
  const count = comments(waiting)
  const savedFirst = saved && `<p>${saved}</p>\n        `
  const postNow = `<form method="post" action="${POSTING_FORMS.postNow}"><button type="submit">Post now</button></form>`
  if (lastTry?.outcome === 'tokenRefused') {
    return `${savedFirst}<p role="alert" data-posting="token-refused">${count} on this computer only: GitHub refused the recording token on ${escapeHtml(shownAt(lastTry.at))}. Save a new token below to post them.</p>`
  }
  if (lastTry?.outcome === 'unreachable' || lastTry?.outcome === 'rateLimited') {
    const why = lastTry.outcome === 'unreachable' ? 'couldn’t be reached' : 'was limiting requests'
    return `${savedFirst}<p role="alert" data-posting="unreachable">${count} on this computer only: GitHub ${why} on ${escapeHtml(shownAt(lastTry.at))}. They post when a session ends or this app starts.</p>
        ${postNow}`
  }
  if (token !== 'saved') return `<p data-posting="waiting">${count} waiting to post. Save a recording token below to post them.</p>`
  return `${savedFirst}<p data-posting="waiting">${count} waiting to post.</p>${hookUnread ? `\n        ${postNow}` : ''}`
}

/** Each usage comment a ticket refused, with GitHub's answer, Post again, and Remove, which asks first. */
function refusals({ refused }: TeamPosting): string {
  if (refused.length === 0) return ''
  const items = refused.map((refusal) => {
    const { runId, status, message, at } = refusal
    const id = `refused-${escapeHtml(runId)}`
    const answered = status === null ? 'couldn’t be posted to' : `answered ${status}`
    return `          <li><span id="${id}">${escapeHtml(refusedName(refusal, refused))} ${answered} on ${escapeHtml(shownAt(at))}${message ? `: ${escapeHtml(message)}` : ''}</span>
            <div><form method="post" action="${POSTING_FORMS.postAgain}"><input type="hidden" name="runId" value="${escapeHtml(runId)}"><button type="submit" aria-describedby="${id}">Post again</button></form>
            <a aria-describedby="${id}" href="${RECORDING_PAGE}?${REMOVE_DIALOG}=${encodeURIComponent(runId)}">Remove</a></div></li>`
  })
  return `
        <div role="alert" class="recording-refused" aria-label="Usage comments refused">
          <p>${refused.length === 1 ? '1 usage comment can’t' : `${refused.length} usage comments can’t`} be posted:</p>
          <ul>
${items.join('\n')}
          </ul>
        </div>`
}

type Refusal = TeamPosting['refused'][number]

/** The refused comment's ticket, and which of the ticket's refused comments it is where it has several: `acme/shop#214 (1 of 2)`. */
function refusedName(refusal: Refusal, refused: readonly Refusal[]): string {
  const same = refused.filter(({ ticket }) => ticket === refusal.ticket)
  return same.length === 1 ? refusal.ticket : `${refusal.ticket} (${same.indexOf(refusal) + 1} of ${same.length})`
}

/** Remove's dialog, asking first, for the refused comment `runId` names; none where no team holds it. */
export function removeDialog(posting: readonly TeamPosting[], runId: string): string {
  const refused = posting.find((one) => one.refused.some((refusal) => refusal.runId === runId))?.refused ?? []
  const refusal = refused.find((one) => one.runId === runId)
  if (!refusal) return ''
  return `    <dialog open aria-labelledby="remove-heading" class="recording-dialog">
        <h2 id="remove-heading" tabindex="-1">Remove the usage comment for ${escapeHtml(refusedName(refusal, refused))}?</h2>
        <p>It won’t be posted to ${escapeHtml(refusal.ticket)}, so its tokens won’t count on the ticket for your team. Its lines stay in this computer’s ledger, and still count on this computer.</p>
        <form method="post" action="${POSTING_FORMS.remove}"><input type="hidden" name="runId" value="${escapeHtml(runId)}"><button type="submit" class="primary">Remove</button> <a class="recording-cancel" href="${RECORDING_PAGE}">Cancel</a></form>
    </dialog>
`
}

/** The page the step is on. */
const RECORDING_PAGE = '/agent-setups/recording-usage'

const comments = (count: number): string => (count === 1 ? '1 usage comment is' : `${count} usage comments are`)

/** The section's style, appended to the page's. */
export const RECORDING_POST_STYLE = `
    div.recording-team { display: flex; flex-direction: column; gap: 12px; }
    div.recording-team h3 { margin: 0; font-size: 16px; }
    form.recording-token { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; }
    section.recording form.recording-token button { align-self: flex-end; }
    form.recording-token label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; }
    form.recording-token input { min-height: 40px; width: 320px; max-width: 100%; padding: 0 12px; border: 1px solid var(--muted); border-radius: 6px; font-family: var(--mono); font-size: 14px; }
    form.recording-token input[aria-invalid] { border-color: var(--risk); }
    div.recording-refused li > div { display: flex; align-items: center; gap: 16px; margin-top: 4px; }
    div.recording-refused ul { margin: 0; padding-left: 20px; display: flex; flex-direction: column; gap: 8px; }
`

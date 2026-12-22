import type { Disconnected, TeamPosting } from '../recordingSwitch.js'
import { escapeHtml } from '../html.js'
import { code, shownAt } from './recordingParts.js'

// The Recording usage page's Post to your tickets (spec #489, #605, #606): one line until recording is on; then, for
// each connected GitHub repo, which token to make and the field with Save beside it, or, once saved, one line of ADR
// 0013's on its usage comments: all posted, waiting, the tracker unreachable (with Post now), or the token refused.
// What went wrong shows only when it did: the keychain or the hook's read of it failing, a token not saved, said at the
// field, each comment a ticket refused, with Post again and Remove, which asks first, and what a repo no longer connected
// left behind. The token typed is never shown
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

/** What the section shows: each connected team's posting, a token refused, whether recording is on and its hook runs, and whether a team is connected to Jira. */
export interface Posting {
  posting: readonly TeamPosting[]
  refused?: TokenRefused
  /** What repos no longer connected leave behind. */
  disconnected: Disconnected | undefined
  on: boolean
  /** Whether the hook posts as a session ends: recording is on, and no setting turns hooks off. */
  hookRuns: boolean
  jira: boolean
}

/** The section's body: the connected repos' posting, then what repos no longer connected leave behind, only where there is any. */
export const postStep = (shown: Posting): string => `${connectedSaid(shown)}${leftBehind(shown.disconnected)}`

/** Each connected repo's posting; or what to do first, where there is none to show. */
function connectedSaid({ posting, refused, on, hookRuns, jira }: Posting): string {
  const repos = posting.filter((one): one is RepoPosting => one.team.tracker === 'github')
  const noJira = jira ? '<p>Forecaster can’t record against Jira tickets yet. It still records their usage on this computer, with no ticket.</p>' : ''
  if (repos.length === 0) {
    return noJira || '<p>To post usage to your team’s tickets, first connect its GitHub repo on the <a href="/inputs">Inputs screen</a>.</p>'
  }
  // with recording off, only a team already posting has anything to show
  const shown = repos.filter((one) => on || inUse(one) || refused?.team === one.team.id)
  if (shown.length === 0) return `<p>Once recording is on, you can also post each ticket’s usage to the ticket, so your whole team can count it.</p>${noJira}`
  const teams = shown.map((one) => teamPosting(one, repos.length > 1, hookRuns, refused?.team === one.team.id ? refused.why : undefined))
  return `<p>Forecaster posts each ticket’s usage as a comment on the ticket, so your whole team’s Forecaster counts it.</p>
${teams.join('\n')}
        ${noJira}`
}

const inUse = ({ token, waiting, refused }: TeamPosting): boolean => token !== 'none' || waiting > 0 || refused.length > 0

/** One repo's posting: its line and what went wrong, then its token's field, closed where a saved one works. */
function teamPosting(posting: RepoPosting, named: boolean, hookRuns: boolean, refused: string | undefined): string {
  const { team, token, hookUnread, lastTry } = posting
  const failed =
    typeof token === 'object'
      ? `<p role="alert">Forecaster couldn’t read the recording token from this computer’s keychain. ${escapeHtml(token.failed)}</p>`
      : ''
  const unread = hookUnread ? `<p role="alert">${unreadSaid(posting, hookUnread)}</p>` : ''
  const works = token === 'saved' && refused === undefined && !hookUnread && lastTry?.outcome !== 'tokenRefused'
  const form = tokenForm(team, refused)
  return `        <div class="recording-team">
        ${named ? `<h3>${escapeHtml(team.repo)}</h3>` : ''}
        ${postingLine(posting, hookRuns)}${refusals(posting)}${failed}${unread}
        ${works ? `<details><summary>Replace the token</summary><div>${form}</div></details>` : form}
        </div>`
}

/**
 * When and why the hook couldn't read the token; then what becomes of the usage waiting, where there is any and the
 * posting line doesn't already say: GitHub refusing the token since, or not answering, or no token being saved.
 */
function unreadSaid({ token, waiting, lastTry }: RepoPosting, { at, why }: { at: string; why: string }): string {
  const said = `The hook couldn’t read the recording token from this computer’s keychain on ${escapeHtml(shownAt(at))}. ${escapeHtml(/[.…]$/.test(why) ? why : `${why}.`)}`
  const kept = waiting > 0 && token !== 'none' && (lastTry === undefined || lastTry.outcome === 'posted')
  return kept ? `${said} The usage waiting to post is kept on this computer. Forecaster tries to post it each time it starts.` : said
}

/** Which token to make, and the field with Save beside it; a token refused is said there, with the field focused. */
function tokenForm(team: RepoPosting['team'], refused: string | undefined): string {
  const why = `token-refused-${escapeHtml(team.id)}`
  const invalid = refused === undefined ? '' : ` aria-invalid="true" aria-describedby="${why}" autofocus`
  return `<p>Make a <a href="${MAKE_TOKEN}" target="_blank" rel="noopener">fine-grained token</a> for ${code(team.repo)} only. Give it Issues: Read and write and an expiry, then paste it here.</p>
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

/** Whether a token is saved, and ADR 0013's one line on the team's usage comments: nothing of them before any is queued or posted, or where only refused ones wait. */
function postingLine({ team, token, waiting, refused, lastTry, hookUnread }: RepoPosting, hookRuns: boolean): string {
  const saved = token === 'saved' ? `A recording token for ${code(team.repo)} is saved.` : ''
  const savedFirst = saved && `<p>${saved}</p>\n        `
  const failed = failedSaid(lastTry)
  if (waiting === 0) {
    // a refused comment says itself, below, but not why its last Post again failed; nor does anything else a token refused
    if (failed && lastTry?.outcome === 'tokenRefused') return `${savedFirst}<p role="alert" data-posting="token-refused">${failed} ${NEW_TOKEN}</p>`
    if (failed && refused.length > 0) return `${savedFirst}<p role="alert" data-posting="unreachable">${failed} Try again later.</p>`
    if (refused.length > 0 || lastTry?.outcome !== 'posted') return saved && `<p>${saved}</p>`
    return `<p data-posting="posted">${saved} <span class="recording-on">Every ticket’s usage is posted.</span> Last posted ${escapeHtml(shownAt(lastTry.at))}.</p>`
  }
  const count = comments(waiting)
  const postNow = `<form method="post" action="${POSTING_FORMS.postNow}"><button type="submit">Post now</button></form>`
  if (failed && lastTry?.outcome === 'tokenRefused') {
    return `${savedFirst}<p role="alert" data-posting="token-refused">${count} on this computer only, because ${failed} ${NEW_TOKEN}</p>`
  }
  if (failed) {
    return `${savedFirst}<p role="alert" data-posting="unreachable">${count} on this computer only, because ${failed} Forecaster tries again ${hookRuns ? 'when a session ends or when it starts' : 'each time it starts'}.</p>
        ${postNow}`
  }
  if (token !== 'saved') return `<p data-posting="waiting">${count} waiting to post. Save a recording token below to start posting.</p>`
  return `${savedFirst}<p data-posting="waiting">${count} waiting to post.</p>${hookUnread ? `\n        ${postNow}` : ''}`
}

const NEW_TOKEN = 'Save a new token below to start posting again.'

/** What went wrong at the last try, and when; none where it reached GitHub with a token GitHub took. */
function failedSaid(lastTry: RepoPosting['lastTry']): string | undefined {
  if (lastTry === undefined || lastTry.outcome === 'posted') return undefined
  const why = { tokenRefused: 'refused the recording token', unreachable: 'couldn’t be reached', rateLimited: 'was limiting requests' }[lastTry.outcome]
  return `GitHub ${why} on ${escapeHtml(shownAt(lastTry.at))}.`
}

/** Each usage comment a ticket refused, with GitHub's answer, Post again, and Remove, which asks first. */
function refusals({ refused }: TeamPosting): string {
  if (refused.length === 0) return ''
  const items = refused.map((refusal) => {
    const { runId, status, message, at } = refusal
    const id = `refused-${escapeHtml(runId)}`
    const answered = status === null ? 'couldn’t be posted to' : `answered ${status}`
    return `          <li><span id="${id}">${escapeHtml(commentName(refusal, refused))} ${answered} on ${escapeHtml(shownAt(at))}${message ? `: ${escapeHtml(message)}` : ''}</span>
            <div><form method="post" action="${POSTING_FORMS.postAgain}"><input type="hidden" name="runId" value="${escapeHtml(runId)}"><button type="submit" aria-describedby="${id}">Post again</button></form>
            ${removeLink(runId, id)}</div></li>`
  })
  return `
        <div role="alert" class="recording-refused" aria-label="Usage comments refused">
          <p>${refused.length === 1 ? '1 usage comment can’t' : `${refused.length} usage comments can’t`} be posted:</p>
          <ul>
${items.join('\n')}
          </ul>
        </div>`
}

/** Remove, which asks first, for the comment the element `id` describes. */
const removeLink = (runId: string, id: string): string =>
  `<a aria-describedby="${id}" href="${RECORDING_PAGE}?${REMOVE_DIALOG}=${encodeURIComponent(runId)}">Remove</a>`

/** What repos no longer connected leave behind: a token the keychain wouldn't delete, and each comment no connected team posts, with Remove. */
function leftBehind({ tokens, comments: waiting }: Disconnected = { tokens: 0, comments: [] }): string {
  const kept =
    tokens === 0
      ? ''
      : `
        <p role="alert">This computer’s keychain wouldn’t delete the recording ${tokens === 1 ? 'token of a repo that’s' : `tokens of ${tokens} repos that are`} no longer connected. Forecaster tries again each time it starts.</p>`
  if (waiting.length === 0) return kept
  const items = waiting.map((comment) => {
    const id = `left-${escapeHtml(comment.runId)}`
    return `          <li><span id="${id}">${escapeHtml(commentName(comment, waiting))}</span> ${removeLink(comment.runId, id)}</li>`
  })
  return `${kept}
        <div role="alert" class="recording-refused" aria-label="Usage comments for repos no longer connected">
          <p>${waiting.length === 1 ? '1 usage comment is for a ticket whose repo is no longer connected. It can post once the repo' : `${waiting.length} usage comments are for tickets whose repo is no longer connected. Each can post once its repo`} is connected again and has a recording token. You can also remove ${waiting.length === 1 ? 'it' : 'them'}:</p>
          <ul>
${items.join('\n')}
          </ul>
        </div>`
}

/** A usage comment the page lists: its run id and its ticket. */
type Listed = Disconnected['comments'][number]

/** The comment's ticket, and which of the ticket's comments in `listed` it is where it has several: `acme/shop#214 (1 of 2)`. */
function commentName(comment: Listed, listed: readonly Listed[]): string {
  const same = listed.filter(({ ticket }) => ticket === comment.ticket)
  return same.length === 1 ? comment.ticket : `${comment.ticket} (${same.indexOf(comment) + 1} of ${same.length})`
}

/** Remove's dialog, asking first, for the comment `runId` names, one refused or left behind; none where neither holds it. */
export function removeDialog(posting: readonly TeamPosting[], left: Disconnected | undefined, runId: string): string {
  const lists: (readonly Listed[])[] = [...posting.map(({ refused }) => refused), left?.comments ?? []]
  const listed = lists.find((list) => list.some((one) => one.runId === runId)) ?? []
  const comment = listed.find((one) => one.runId === runId)
  if (!comment) return ''
  return `    <dialog open aria-labelledby="remove-heading" class="recording-dialog">
        <h2 id="remove-heading" tabindex="-1">Remove the usage comment for ${escapeHtml(commentName(comment, listed))}?</h2>
        <p>It won’t be posted to ${escapeHtml(comment.ticket)}, so your team won’t see its tokens counted on the ticket. The usage stays in this computer’s ledger and still counts here.</p>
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

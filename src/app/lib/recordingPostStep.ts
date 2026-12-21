import type { TeamPosting } from '../recordingSwitch.js'
import { escapeHtml } from '../html.js'

// The Recording usage page's Post to your tickets step (spec #489, #605, #606): why posting, why a token of its own,
// which token to make, and the field with Save beside it, for each connected team; then whether its token is saved,
// whether the hook could read it, and one line of ADR 0013's on its usage comments: all posted, waiting, the tracker
// unreachable (with Post now), or the token refused; and each a ticket refused, with Post again and Remove, which asks
// first. The token typed is never shown back, saved or refused.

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

/** Where each tracker makes the token: links, which load nothing until followed. */
const MAKE_TOKEN = {
  github: 'https://github.com/settings/personal-access-tokens/new',
  jira: 'https://id.atlassian.com/manage-profile/security/api-tokens',
} as const

/** A token the page's form gave that wasn't saved: the team it was for, and why. */
export interface TokenRefused {
  team: string
  why: string
}

/** The step's body: each connected team's posting; or, without the app, that posting needs it. */
export function postStep(posting: readonly TeamPosting[] | undefined, refused: TokenRefused | undefined): string {
  if (posting === undefined) return '<p>Posting needs the Forecaster app on your computer, where the hook that posts runs.</p>'
  const why = `<p>Posting puts each ticket’s recorded usage on the ticket as one comment, so every copy of Forecaster reading your team’s tickets counts it, not only this one. Usage on no ticket stays on this computer.</p>
        <p>It posts with a <strong>recording token</strong> of its own. Your connection’s token stays read-only and never posts, and Forecaster never uses your ${code('gh')} sign-in: the hook runs at the end of every session, so it holds only a token that can comment on your team’s tickets. The token is kept in this computer’s keychain, nowhere else.</p>`
  if (posting.length === 0) {
    return `${why}
        <p>Connect your team’s tracker on the <a href="/inputs">Inputs screen</a> first: the tickets to post to are its connection’s.</p>`
  }
  const teams = posting.map((one) => teamPosting(one, posting.length > 1, refused?.team === one.team.id ? refused.why : undefined))
  return `${why}
${teams.join('\n')}`
}

/** One team's token: which to make, whether one is saved and the hook read it, and the field with Save beside it. */
function teamPosting(posting: TeamPosting, named: boolean, refused: string | undefined): string {
  const { team, token, hookUnread } = posting
  const where = team.tracker === 'github' ? team.repo : team.site
  const make =
    team.tracker === 'github'
      ? `<p>Make a <a href="${MAKE_TOKEN.github}" target="_blank" rel="noopener">fine-grained personal access token</a> for ${code(team.repo)} only, with Issues: Read and write, and an expiry. GitHub has nothing narrower, so it can also edit, label and close ${code(team.repo)}’s issues. Forecaster takes only a fine-grained token, which starts ${code('github_pat_')}.</p>`
      : `<p>Make a <a href="${MAKE_TOKEN.jira}" target="_blank" rel="noopener">scoped API token</a> for ${code(team.site)} that expires, with Jira’s ${code('write:comment:jira')} scope and only the read scopes Atlassian lists for adding a comment. Jira takes it with its account’s email.</p>`
  const saved =
    token === 'saved'
      ? `<p class="recording-on">A recording token for ${code(where)} is saved in this computer’s keychain. Save another to replace it.</p>`
      : token === 'none'
        ? ''
        : `<p role="alert">This computer’s keychain couldn’t be read: ${escapeHtml(token.failed)}</p>`
  const unread = hookUnread
    ? `<p role="alert">The hook couldn’t read the recording token from the keychain on ${escapeHtml(shownAt(hookUnread.at))}. The keychain answered: ${escapeHtml(hookUnread.why)} Until it can, the session’s usage waits on this computer. A locked keychain needs unlocking, a missing addon the app started again, and a token it can’t read saving again.</p>`
    : ''
  const said = refused ? `<p role="alert">That token wasn’t saved. ${escapeHtml(refused)}</p>` : ''
  const email =
    team.tracker === 'jira' ? `\n          <label>Account email <input type="email" name="email" autocomplete="off" spellcheck="false"></label>` : ''
  return `        <div class="recording-team">
        ${named ? `<h3>${escapeHtml(where)}</h3>` : ''}
        ${postingLine(posting)}${refusals(posting)}
        ${make}
        ${saved}${unread}${said}
        <form method="post" action="${TOKEN_FORM_PATH}" class="recording-token">
          <input type="hidden" name="team" value="${escapeHtml(team.id)}">${email}
          <label>Recording token <input type="password" name="token" autocomplete="off" spellcheck="false"></label>
          <button type="submit">Save</button>
        </form>
        </div>`
}

/** ADR 0013's one line on a team's usage comments; nothing before any is queued or a token saved, or where only refused ones wait. */
function postingLine({ team, token, waiting, refused, lastTry, hookUnread }: TeamPosting): string {
  const tracker = team.tracker === 'github' ? 'GitHub' : 'Jira'
  if (waiting === 0) {
    // a refused comment says itself, below: its ticket's lines aren't posted
    if (refused.length > 0 || (token !== 'saved' && lastTry === undefined)) return ''
    const last = lastTry?.outcome === 'posted' ? ` Last posted ${escapeHtml(shownAt(lastTry.at))}.` : ''
    return `<p class="recording-on" data-posting="posted">Every ticket’s lines are posted.${last}</p>`
  }
  const count = comments(waiting)
  const postNow = `<form method="post" action="${POSTING_FORMS.postNow}"><button type="submit">Post now</button></form>`
  if (lastTry?.outcome === 'tokenRefused') {
    return `<p role="alert" data-posting="token-refused">${count} on this computer only: ${tracker} refused the recording token on ${escapeHtml(shownAt(lastTry.at))}. Save a new token below to post them.</p>`
  }
  if (lastTry?.outcome === 'unreachable' || lastTry?.outcome === 'rateLimited') {
    const why = lastTry.outcome === 'unreachable' ? 'couldn’t be reached' : 'was limiting requests'
    return `<p role="alert" data-posting="unreachable">${count} on this computer only: ${tracker} ${why} on ${escapeHtml(shownAt(lastTry.at))}. They post when a session ends or this app starts.</p>
        ${postNow}`
  }
  if (token !== 'saved') return `<p data-posting="waiting">${count} waiting to post. Save a recording token below to post them.</p>`
  return `<p data-posting="waiting">${count} waiting to post.</p>${hookUnread ? `\n        ${postNow}` : ''}`
}

/** Each usage comment a ticket refused, with the tracker's answer, Post again, and Remove, which asks first. */
function refusals({ refused }: TeamPosting): string {
  if (refused.length === 0) return ''
  const items = refused.map(
    ({
      runId,
      ticket,
      status,
      message,
    }) => `          <li>${escapeHtml(ticket)} ${status === null ? 'can’t be posted to' : `answered ${status}`}${message ? `: ${escapeHtml(message)}` : ''}
            <form method="post" action="${POSTING_FORMS.postAgain}" class="recording-inline"><input type="hidden" name="runId" value="${escapeHtml(runId)}"><button type="submit">Post again</button></form>
            <a class="recording-inline" href="${RECORDING_PAGE}?${REMOVE_DIALOG}=${encodeURIComponent(runId)}">Remove</a></li>`,
  )
  return `
        <div role="alert" class="recording-refused" aria-label="Usage comments refused">
          <p>${refused.length === 1 ? '1 usage comment can’t' : `${refused.length} usage comments can’t`} be posted:</p>
          <ul>
${items.join('\n')}
          </ul>
        </div>`
}

/** Remove's dialog, asking first, for the refused comment `runId` names; none where no team holds it. */
export function removeDialog(posting: readonly TeamPosting[] | undefined, runId: string): string {
  const refusal = posting?.flatMap(({ refused }) => refused).find((one) => one.runId === runId)
  if (!refusal) return ''
  return `    <dialog open aria-labelledby="remove-heading" class="recording-dialog">
        <h2 id="remove-heading">Remove the usage comment for ${escapeHtml(refusal.ticket)}?</h2>
        <p>It won’t be posted to ${escapeHtml(refusal.ticket)}, so its tokens won’t count on the ticket for your team. Its lines stay in this computer’s ledger, and still count on this computer.</p>
        <form method="post" action="${POSTING_FORMS.remove}"><input type="hidden" name="runId" value="${escapeHtml(runId)}"><button type="submit" class="primary">Remove</button> <a href="${RECORDING_PAGE}">Cancel</a></form>
    </dialog>
`
}

/** The page the step is on. */
const RECORDING_PAGE = '/agent-setups/recording-usage'

const comments = (count: number): string => (count === 1 ? '1 usage comment is' : `${count} usage comments are`)

/** An instant as the page shows it: `2026-12-20 09:00 UTC`. */
const shownAt = (at: string): string => `${at.slice(0, 10)} ${at.slice(11, 16)} UTC`

const code = (text: string): string => `<code>${escapeHtml(text)}</code>`

/** The step's style, appended to the page's. */
export const RECORDING_POST_STYLE = `
    section.recording-step div.recording-team { display: flex; flex-direction: column; gap: 12px; }
    section.recording-step h3 { margin: 0; font-size: 16px; }
    div.recording-team p[role='alert'] { color: var(--risk); }
    form.recording-token { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; }
    form.recording-token label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; }
    form.recording-token button { align-self: flex-end; }
    .recording-inline { display: inline; margin-left: 8px; }
    div.recording-refused { color: var(--risk); }
    div.recording-refused ul { margin: 0; padding-left: 20px; display: flex; flex-direction: column; gap: 8px; }
    form.recording-token input { min-height: 40px; min-width: 320px; padding: 0 12px; border: 1px solid var(--hairline); border-radius: 6px; font-family: var(--mono); font-size: 14px; }
`

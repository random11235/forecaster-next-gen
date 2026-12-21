import type { TeamPosting } from '../recordingSwitch.js'
import { escapeHtml } from '../html.js'

// The Recording usage page's Post to your tickets step (spec #489, #605): why posting, why a token of its own, which
// token to make, and the field with Save beside it, for each connected team; then whether its token is saved, and
// whether the hook could read it. The token typed is never shown back, saved or refused.

/** Where the step's form posts a recording token. */
export const TOKEN_FORM_PATH = '/agent-setups/recording-usage/token'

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
function teamPosting({ team, token, hookUnread }: TeamPosting, named: boolean, refused: string | undefined): string {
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
        ${make}
        ${saved}${unread}${said}
        <form method="post" action="${TOKEN_FORM_PATH}" class="recording-token">
          <input type="hidden" name="team" value="${escapeHtml(team.id)}">${email}
          <label>Recording token <input type="password" name="token" autocomplete="off" spellcheck="false"></label>
          <button type="submit">Save</button>
        </form>
        </div>`
}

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
    form.recording-token input { min-height: 40px; min-width: 320px; padding: 0 12px; border: 1px solid var(--hairline); border-radius: 6px; font-family: var(--mono); font-size: 14px; }
`

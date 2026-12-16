import { escapeHtml } from './html.js'
import { FEEDBACK_REPO } from './feedbackRepo.js'

/**
 * Where the web build's page can sign in with GitHub, as its backend and browser say: whether the EM is signed in (#543);
 * the Forecaster app's page on GitHub, to install it from, where the backend names it; whether the EM came back from
 * GitHub with an install waiting for an admin; and whether the browser blocks the cookies signing in needs (#544).
 * A page with no backend, the shared file, has none.
 */
export interface SignIn {
  signedIn: boolean
  app?: string
  installRequested?: boolean
  cookiesBlocked?: boolean
}

/** The backend's paths the page links and posts to (#543): the page's own script leaves them to the browser. */
export const SIGN_IN_PATHS = { start: '/api/auth/start', signOut: '/api/auth/signout' } as const

/** The web build's hosted page, served by the Worker with its backend: where connecting to GitHub works. */
export const HOSTED_PAGE = 'https://forecaster.ralph-hockley.workers.dev/'

/** The privacy page: what signing in keeps, where and for how long, and who runs it (#544). */
export const PRIVACY_PATH = '/privacy'

/** GitHub's own pages where the EM takes access back: the apps they've authorised, and the apps installed on their repos. */
export const GITHUB_SETTINGS = {
  authorizations: 'https://github.com/settings/apps/authorizations',
  installations: 'https://github.com/settings/installations',
} as const

/**
 * The Connect step of the web build served with its backend, with no tracker connected, above the inputs: signed out,
 * what signing in means and Sign in with GitHub; signed in, Sign out and where to install the app. Either way, an
 * install waiting for an admin or cookies blocked said as such, the privacy page, and Jira's line.
 */
export function signInHtml(signIn: SignIn): string {
  const { signedIn, app, installRequested, cookiesBlocked } = signIn
  const appName = app ? link(app, 'the Forecaster app') : 'the Forecaster app'
  const head = signedIn
    ? `      <span>Signed in with GitHub.</span>
      <form method="post" action="${SIGN_IN_PATHS.signOut}">
          <button type="submit" class="linkish">Sign out</button>
        </form>
      <p class="note">Install ${appName} on your team’s repo, if it isn’t yet.</p>`
    : `      <span class="muted">Sign in with GitHub to forecast from your repo’s issues.</span>
      <a href="${SIGN_IN_PATHS.start}" class="button primary">Sign in with GitHub</a>
      <ul class="sign-in-means" aria-label="What signing in means">
        <li>The Forecaster can read issues, milestones and labels, and nothing else: it can’t write, comment, close or change anything.</li>
        <li>It reads only the repos ${appName} is installed on that you can see yourself. In an organisation, an admin approves the install.</li>
        <li>Your sign-in token is kept encrypted on the Forecaster’s server. Your forecast and setup stay in this browser only.</li>
        <li>To undo it: Disconnect, which deletes your sign-in from the Forecaster’s server; revoke the Forecaster in ${link(GITHUB_SETTINGS.authorizations, 'GitHub’s settings')}; or ${link(GITHUB_SETTINGS.installations, 'uninstall the app')} from your repos.</li>
      </ul>`
  const waiting = installRequested
    ? `\n      <p class="note warn">Your install of the Forecaster app is waiting for an admin of your organisation to approve it. GitHub has sent them your request; until they approve it, the Forecaster can’t read the repo.</p>`
    : ''
  const cookies =
    cookiesBlocked && !signedIn
      ? `\n      <p class="note warn">Your browser is blocking cookies for this page. Signing in needs them: allow cookies for this site, then sign in.</p>`
      : ''
  return box(`${head}${waiting}${cookies}
      <p class="note muted"><a href="${PRIVACY_PATH}">What signing in keeps, where, and for how long</a></p>
${jiraLine()}`)
}

/**
 * The Connect step of the shared HTML file, which has no backend: connecting works on the hosted page, linked; the file
 * carries no sign-in and none of the EM's data. And Jira's line.
 */
export function sharedFileHtml(): string {
  return box(`      <span class="muted">Connecting to GitHub works on the Forecaster’s hosted page: ${link(HOSTED_PAGE, new URL(HOSTED_PAGE).host)}. This file carries no sign-in and none of your data.</span>
${jiraLine()}`)
}

/**
 * Jira needs the Forecaster run on the EM's own machine, linking to how: the README of the repo the build was made
 * from, where it has one (#403).
 */
function jiraLine(): string {
  const readme = FEEDBACK_REPO && `https://github.com/${FEEDBACK_REPO}#readme`
  const how = readme ? `: ${link(readme, 'how to run it')}` : '.'
  return `      <p class="note muted">Jira needs the Forecaster run on your own machine${how}</p>`
}

const link = (href: string, label: string): string => `<a href="${escapeHtml(href)}" target="_blank" rel="noopener">${label}</a>`

function box(body: string): string {
  return `    <div class="setup-summary" id="setup-summary" aria-label="Tracker">
${body}
    </div>
`
}

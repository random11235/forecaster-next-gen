import type { ConnectStep, ConnectionEdit, Tracker } from '../forecast/index.js'
import { escapeHtml } from './html.js'
import { SETUP_PATHS } from './setupSection.js'
import { SIGN_IN_PATHS, signInHtml, type SignIn } from './signInSection.js'

/** Where the Connect step's forms post: connect (or change the connection), and disconnect. */
export const CONNECT_PATHS = { connect: '/inputs/connect', disconnect: '/inputs/connect/disconnect' } as const

/** Reads a submitted Connect form, by the field names this section gives them; the connection is checked when it is submitted. */
type ConnectFormReader = (body: URLSearchParams) => ConnectionEdit

/** Each form the Connect step posts, by its action's path, and how its fields are read. */
export const CONNECT_FORMS: ReadonlyMap<string, ConnectFormReader> = new Map<string, ConnectFormReader>([
  [
    CONNECT_PATHS.connect,
    (body) => ({
      kind: 'connect',
      tracker: body.get('tracker') === 'jira' ? 'jira' : 'github',
      repo: body.get('repo') ?? '',
      site: body.get('site') ?? '',
      projectKey: body.get('projectKey') ?? '',
      email: body.get('email') ?? '',
      token: body.get('token') ?? '',
    }),
  ],
  [CONNECT_PATHS.disconnect, () => ({ kind: 'disconnect' })],
])

/**
 * The Connect step, the first of the setup steps. It posts as a whole when Connect is pressed, never as each field
 * changes, as its check asks the tracker. In the local server build, the token field is always blank: the token is
 * never put back into the page; once connected, leaving it blank keeps the saved token. In the web build, served with
 * its backend (`signIn`, #545), the backend holds the token: the step opens with signing in with GitHub, and, signed
 * in, names the repo alone, and Disconnect goes to the backend, which takes back GitHub access too (#547); signed out,
 * it offers Skip alone. The parts that follow the sign-in are marked `data-sign-in`, for the web page's script to put in
 * place once the backend answers (`webMain.ts`).
 */
export function connectSection(view: ConnectStep, signIn?: SignIn): string {
  if (signIn === undefined) return view.kind === 'connected' ? connectedBody(view, connectForm(view, 'Change connection')) : connectForm(view, 'Connect')
  const form = (button: string): string => (signIn.signedIn ? repoForm(view, button) : skipForm(view))
  return signInHtml(signIn) + (view.kind === 'connected' ? connectedBody(view, form('Change repo'), signIn.signedIn) : form('Connect'))
}

/** What the section says in its label column. */
export const CONNECT_HINT = 'Read the milestone’s tickets from a GitHub repo or Jira project, or skip and type the inputs.'

/**
 * Connected: to what, with Disconnect, and the form to change it folded away; opened, and with no OK dot, while it
 * shows a refusal (#560). Signed in with GitHub (`revokes`), Disconnect posts to the backend, saying beside it that it
 * takes back GitHub access as well (#547).
 */
function connectedBody(step: Extract<ConnectStep, { kind: 'connected' }>, changeForm: string, revokes = false): string {
  const refused = step.refusal !== undefined
  const dot = refused ? '' : `\n          <span class="ok-dot" aria-hidden="true"></span>`
  const action = revokes ? SIGN_IN_PATHS.disconnect : `${CONNECT_PATHS.disconnect}#connect`
  const note = revokes
    ? `\n          <span class="note muted">Disconnect also takes back the Forecaster’s access to GitHub, and signs you out on every browser.</span>`
    : ''
  return `        <div class="connection" data-sign-in="connection">${dot}
          <span>Connected to ${step.trackerName} · <b>${escapeHtml(step.where)}</b></span>
          <form method="post" action="${action}">
            <button type="submit" class="linkish">Disconnect</button>
          </form>${note}
        </div>
        <details class="change"${refused ? ' open' : ''} data-sign-in="change">
          <summary>Change the connection</summary>
${changeForm}
        </details>`
}

const field = (label: string, name: string, value: string, placeholder: string, wide = true, type = 'text'): string =>
  `              <label${wide ? ' class="wide"' : ''}>${label} <input type="${type}" name="${name}" value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}" autocomplete="off" spellcheck="false"></label>`

/** Skip, before connecting: closing setup to type the inputs. */
const skipButton = ({ kind }: ConnectStep): string =>
  kind === 'connect'
    ? `\n            <button type="submit" formaction="${SETUP_PATHS.skip}" formnovalidate class="linkish skip">Skip: type the inputs instead</button>`
    : ''

const refusalHtml = ({ refusal }: ConnectStep): string => (refusal === undefined ? '' : `\n          <p class="error" role="alert">${escapeHtml(refusal)}</p>`)

/** The web build's form, signed in: GitHub's repo alone, its token the backend's. */
function repoForm(step: ConnectStep, button: string): string {
  return `        <form method="post" action="${CONNECT_PATHS.connect}#connect" class="connect" data-sign-in="form">${refusalHtml(step)}
          <input type="hidden" name="tracker" value="github">
          <div class="fields">
${field('Repo', 'repo', step.form.repo, 'owner/repo')}
          </div>
          <div class="actions">${skipButton(step)}
            <button type="submit" class="primary">${button}</button>
          </div>
        </form>`
}

/** The web build's form, signed out: Skip alone, connecting waiting on signing in. */
function skipForm(step: ConnectStep): string {
  if (step.kind !== 'connect') return ''
  return `        <form method="post" action="${SETUP_PATHS.skip}#connect" class="connect" data-sign-in="form">${refusalHtml(step)}
          <div class="actions">
            <button type="submit" class="linkish skip">Skip: type the inputs instead</button>
          </div>
        </form>`
}

function connectForm(step: ConnectStep, button: string): string {
  const { form, permissions, trackerNames, kind } = step
  const tracker = (option: Tracker): string =>
    `              <label><input type="radio" name="tracker" value="${option}"${option === form.tracker ? ' checked' : ''} required> ${trackerNames[option]}</label>`
  return `        <form method="post" action="${CONNECT_PATHS.connect}#connect" class="connect">${refusalHtml(step)}
          <fieldset class="levels trackers" aria-label="Tracker">
${tracker('github')}
${tracker('jira')}
          </fieldset>
          <div class="fields github">
${field('Repo', 'repo', form.repo, 'owner/repo')}
          </div>
          <div class="fields jira">
${field('Site', 'site', form.site, 'your-team.atlassian.net')}
${field('Project key', 'projectKey', form.projectKey, 'SHOP', false)}
${field('Account email', 'email', form.email, 'the account that made the token', true, 'email')}
          </div>
          <div class="fields">
              <label class="wide">Token <input type="password" name="token" value="" placeholder="${kind === 'connected' ? 'blank keeps the saved token' : 'read-only, never shown again'}" autocomplete="off"></label>
          </div>
          <p class="note">Use a read-only token: on GitHub, a fine-grained token with <b>${escapeHtml(permissions.github)}</b> on the repo; on Jira, a scoped API token with <b>${escapeHtml(permissions.jira)}</b>. Nothing is written to the tracker; the token stays in this computer’s keychain.</p>
          <div class="actions">${skipButton(step)}
            <button type="submit" class="primary">${button}</button>
          </div>
        </form>`
}

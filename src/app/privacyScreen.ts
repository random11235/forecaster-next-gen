import { escapeHtml, htmlPage, type Sidebar } from './html.js'
import { FEEDBACK_REPO } from './feedbackRepo.js'
import { HOSTED_PAGE } from './signInSection.js'

/**
 * The privacy page (#544; spec #399's "Wording"), linked from the Connect step: what signing in with GitHub on the hosted
 * page keeps, where, for how long, what it never keeps, who runs it and how to reach them, for the EM or their org's
 * admin to check. Reached from the Inputs screen, which the sidebar shows as current.
 */
export function renderPrivacyScreen(sidebar: Sidebar): string {
  const repo = FEEDBACK_REPO && `https://github.com/${FEEDBACK_REPO}`
  const runs = repo ? `The Forecaster’s maintainer, from its GitHub repo, ${link(repo, FEEDBACK_REPO ?? '')}.` : 'The Forecaster’s maintainer.'
  const reach = repo
    ? `Open an issue on ${link(`${repo}/issues/new`, 'the Forecaster’s repo')}. For a security problem, report it privately: ${link(`${repo}/security/advisories/new`, 'report a vulnerability')}.`
    : 'Through the GitHub repo this Forecaster was built from: an issue, or for a security problem, a private security advisory.'
  const rows: [string, string][] = [
    [
      'What’s stored',
      'Your GitHub user ID, and your GitHub sign-in tokens, encrypted, with when they were last used. For each browser you sign in on, a hash of its session’s secret, with when it started and was last used.',
    ],
    [
      'Where',
      'In the Forecaster’s database on Cloudflare (D1), which only the Forecaster’s server reads. Your browser keeps a cookie for its session, and, while you sign in, one for 10 minutes that GitHub’s answer is checked against.',
    ],
    [
      'For how long',
      'Until you Disconnect, or until it goes 90 days unused: then it’s deleted and the Forecaster’s access revoked with GitHub. A browser’s session ends when you sign out, after 30 days unused, or 90 days after you signed in.',
    ],
    [
      'What’s never stored',
      'Your issues, repos, queries, reads and forecasts, or anyone else’s data: those stay in your browser. The server’s logs keep each request’s method, the first part of its path and its status, nothing else.',
    ],
    ['Who runs it', runs],
    ['How to reach them', reach],
  ]
  const main = `    <section aria-label="Privacy">
      <dl class="privacy">
${rows.map(([term, said]) => `        <dt>${term}</dt>\n        <dd>${said}</dd>`).join('\n')}
      </dl>
    </section>`
  return htmlPage(
    '/inputs',
    {
      heading: 'What signing in with GitHub keeps',
      lede: `On the Forecaster’s hosted page, ${escapeHtml(new URL(HOSTED_PAGE).host)}. Without signing in, nothing of yours leaves this browser.`,
    },
    main,
    { sidebar, title: 'Privacy' },
  )
}

const link = (href: string, label: string): string => `<a href="${escapeHtml(href)}" target="_blank" rel="noopener">${escapeHtml(label)}</a>`

/**
 * The GitHub endpoints the connector reads, and nothing else: it builds its URLs from them, and the web build's backend
 * forwards to GitHub only a request one of them lists (spec #399). Each is a GET; a request may give each listed
 * parameter at most once, and no other.
 */

export const GITHUB_API = 'https://api.github.com'

/** The headers every request to GitHub's REST API carries, beside the token. */
export const GITHUB_HEADERS = { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' }

/** The paths the connector reads, `repo` as `owner/name`. */
export const githubPaths = {
  repo: (repo: string) => `/repos/${repo}`,
  labels: (repo: string) => `/repos/${repo}/labels`,
  milestones: (repo: string) => `/repos/${repo}/milestones`,
  issue: (repo: string, issue: number) => `/repos/${repo}/issues/${issue}`,
  issueComments: (repo: string, issue: number) => `/repos/${repo}/issues/${issue}/comments`,
  searchIssues: '/search/issues',
  searchLabels: '/search/labels',
}

/** An owner or repo name as GitHub allows them: letters, digits, `.`, `_` and `-`. */
const NAME = '[A-Za-z0-9._-]+'
const REPO = `${NAME}/${NAME}`
const PAGING = ['per_page', 'page']

const LISTED: { path: RegExp; params: string[] }[] = [
  { path: new RegExp(`^/repos/${REPO}$`), params: [] },
  { path: new RegExp(`^/repos/${REPO}/labels$`), params: PAGING },
  { path: new RegExp(`^/repos/${REPO}/milestones$`), params: ['state', ...PAGING] },
  { path: new RegExp(`^/repos/${REPO}/issues/[0-9]+$`), params: [] },
  { path: new RegExp(`^/repos/${REPO}/issues/[0-9]+/comments$`), params: PAGING },
  { path: /^\/search\/issues$/, params: ['q', 'advanced_search', 'sort', 'order', ...PAGING] },
  { path: /^\/search\/labels$/, params: ['repository_id', 'q', 'per_page'] },
]

/** Whether a GET of `path` with `params` is one the connector makes: a listed path, with listed parameters, each once. */
export function githubEndpointListed(path: string, params: URLSearchParams): boolean {
  if (path.split('/').some((segment) => segment === '.' || segment === '..')) return false
  const endpoint = LISTED.find((listed) => listed.path.test(path))
  if (!endpoint) return false
  const names = [...params.keys()]
  return names.every((name) => endpoint.params.includes(name)) && new Set(names).size === names.length
}

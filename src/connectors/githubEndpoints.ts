// The GitHub connector's second entry point: the endpoints it reads, which the web build's backend forwards to GitHub
// and nothing else. It imports github/ only, never github.ts, so the backend reaches no connector code but the list.
export { GITHUB_API, GITHUB_HEADERS, githubEndpointListed } from './github/endpoints.js'

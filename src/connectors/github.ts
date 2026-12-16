// The GitHub connector's entry point: what code outside connectors/ uses of github/.
export { githubConnector, rateLimited as githubRateLimited } from './github/githubConnector.js'

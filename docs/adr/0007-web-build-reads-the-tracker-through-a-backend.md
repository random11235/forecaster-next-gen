---
status: proposed
---

# The web build reads the tracker through a backend that holds the tokens

The web build gets tracker access (#434) through a small backend of our own on Cloudflare Workers, so that no tracker token ever reaches the browser. The EM signs in with GitHub through a read-only GitHub App, and the backend keeps their GitHub tokens encrypted, in a D1 database, and forwards the GitHub connector's read-only requests with them. The cost: we run a deployed service for the first time, and we hold other people's access to their private repos. How the backend keeps the tokens, sessions and requests safe is [`architecture-security.md`](../design/architecture-security.md) item 7; the build is spec #399.

## Considered Options

- **The token in `localStorage`** (#399's first draft). Rejected: any script on the page can read it, every Pages site on `<owner>.github.io` shares its origin, and it sits unencrypted in the browser profile until Disconnect.
- **The token in page memory only, pasted each visit.** Rejected: the EM pastes a token on every reload, and a long-lived pasted token is still exposed to any script on the page.
- **A backend with no store, the encrypted tokens in the session cookie.** Rejected after a security review: GitHub's refresh tokens are single-use and each refresh issues a new 6-month one, so a stolen cookie could be refreshed indefinitely and would lock the real user out rather than the thief; and a cookie's expiry is enforced only by the browser it was set in. With nothing stored on the server, neither Sign out nor an expiry can end a stolen copy.
- **R2 (Cloudflare's object storage) as the token store.** Rejected: it bills past its free tier instead of stopping, and claiming a refresh needs conditional writes on etags where D1 needs one `UPDATE`.
- **AWS (Lambda, DynamoDB, KMS), Firebase, Supabase, Vercel or Netlify, or a VPS.** Rejected for now: Workers and D1 cover our scale on a free plan with no server to patch; KMS adds about $1 a month per key for protection a Workers secret already gives a single-service backend. The comparison is in #434.
- **A GitHub OAuth app, or fine-grained tokens pasted into the backend.** Rejected: an OAuth app's scopes can't be limited to reading issues, and a pasted token can't be refreshed or revoked by the app, and the EM has to make and paste it.

## Consequences

- **No tracker token in the browser.** It holds only a session cookie. An injected script on the page can still call `/api/github/*` with the EM's session while the page is open, so it can read what the EM's token can read, but it can't take the token away, and the page's Content-Security-Policy limits where it could send what it reads.
- **The tokens are only as safe as the Cloudflare account and `main`.** Whoever controls the account, or can deploy, can ship code that decrypts the store. A Cloudflare API token can't be limited to one Worker, so the Forecaster has a Cloudflare account of its own, holding nothing else, with two-factor sign-in. The backend's secrets are set there by hand and never stored in GitHub. The deploy token sits in a `cloudflare` GitHub environment open only to `main`, so no PR, fork or factory agent can read it. Merging stays the human check (ADR-0006).
- **Sessions end on the server**, so a stolen cookie can be ended: by Sign out, Disconnect, the idle and absolute limits, or retiring the encryption key. A breach of the backend itself is different: tokens a thief has already decrypted stay valid at GitHub until they're revoked there, so the breach plan revokes the grants and resets the App's client secret.
- **We hold other people's access.** A privacy page says what's stored, where, for how long, what's never stored, who runs it and how to reach them; `SECURITY.md` says how to report a vulnerability privately; a breach plan in `docs/` says what to revoke, rotate and tell people. No legal terms for now; they're revisited if the service is ever offered beyond teams we know.
- **Free plan, hard limits.** Per-user rate limits, a cap on token records, and Workers' free plan, which refuses requests past its daily allowance; D1 on the same plan refuses queries past its daily limits. So too much traffic costs us downtime, never a bill.
- **The page moves origin**, to the Worker's `workers.dev` address, so the session cookie is first-party. The Pages site hands each EM's saved data across once, then redirects. A custom domain comes later. The shared HTML file stays typed-inputs only and links to the hosted page to connect.
- **The installed app doesn't change:** its keychain, pasted read-only token and local server stay as they are.
- **Jira comes later, the same way:** Atlassian's OAuth 2.0 (3LO) with read scopes behind the same proxy. Until then the web build's Connect step says Jira needs the installed app.
- **Recording usage moves here later, under its own ADR.** Posting usage records (#489, #499) through a separate GitHub App with Issues: write, each machine holding only a credential that can submit records, replaces #489's keychain recording token and its `gh` sign-in. It is built after the read-only backend; its App's private key is a Workers secret too, and CI keeps its own `GITHUB_TOKEN`.
- **Docs changed:** `architecture-security.md` items 1, 3, 6 and 7; `architecture-v1-assumptions.md`; `architecture-dependency-rules.md` (the planned `backend/` module).

---
status: proposed
---

# The web build reads the tracker through a backend that holds the tokens

The web build gets tracker access (#434) through a small backend of our own, a backend-for-frontend on Cloudflare Workers, so that no tracker token ever reaches the browser. The EM signs in with GitHub through a read-only GitHub App (Issues: read, Metadata: read); nothing is pasted. The backend keeps the GitHub user ID, the user's refresh token encrypted with AES-GCM under a key held only as a Workers secret, and hashes of their session IDs, in R2. The browser holds only a random session ID in an `HttpOnly`, `Secure`, `SameSite=Strict` cookie. The page calls `/api/github/*` on its own origin, and the backend forwards only the GitHub connector's own read-only GET endpoints to `api.github.com` with the user's access token. Everything else (the connection, queries, reads, setup, the forecast and the ledger) stays in the browser, as now. The Worker serves the page too, at `forecaster.<account>.workers.dev`, so the cookie is first-party and the page and the API share one origin. The cost: we run a deployed service for the first time, and we hold other people's access to their private repos.

## Considered Options

- **The token in `localStorage`** (#399's first draft). Rejected: any script on the page can read it, every Pages site on `<owner>.github.io` shares its origin, and it sits unencrypted in the browser profile until Disconnect.
- **The token in page memory only, pasted each visit.** Rejected: the EM pastes a token on every reload, and a long-lived pasted token is still exposed to any script on the page.
- **No backend; the encrypted tokens in the session cookie** (stateless). Rejected after a security review: GitHub's refresh tokens are single-use and each refresh issues a new 6-month one, so a stolen cookie could be refreshed indefinitely and would lock the real user out rather than the thief; and a cookie's expiry is enforced only by the browser it was set in. With nothing stored on the server, neither Sign out nor an expiry can end a stolen copy.
- **AWS (Lambda, DynamoDB, KMS), Firebase, Supabase, Vercel or Netlify, or a VPS.** Rejected for now: Workers and R2 cover our scale on a free plan with no server to patch; KMS adds about $1 a month per key for protection a Workers secret already gives a single-service backend. The comparison is in #434.
- **A GitHub OAuth app, or fine-grained tokens pasted into the backend.** Rejected: an OAuth app's scopes can't be limited to reading issues, and a pasted token can't be refreshed, revoked by the app, or limited by an org admin's approval.

## Consequences

- **No tracker token in the browser.** An injected script on the page can still call `/api/github/*` with the EM's session while the page is open, so it can read what the EM's token can read, but it can't take the token away. A Content-Security-Policy that allows `connect-src 'self'` only limits where it could send what it reads.
- **The token is only as safe as the Cloudflare account and `main`.** Whoever controls the account, or can deploy, can ship code that decrypts the records. The backend's secrets live only in Workers secrets, set by hand, never in GitHub. The deploy token can deploy this one Worker and nothing else, and sits in a `cloudflare` GitHub environment open only to `main`, so no PR, fork or factory agent can read it. The account has two-factor sign-in. Merging stays the human check (ADR-0006).
- **Sessions end on the server.** Sign out ends one session; Disconnect deletes the token record, revokes the grant with GitHub and ends every session. Sessions also end after 30 days idle and 90 days from sign-in, checked on the server, and records unused for 90 days are deleted. Retiring an encryption key ends every session under it, so rotating the Workers secret is the emergency switch.
- **We hold other people's access.** A privacy page says what's stored, where, for how long and who runs it; `SECURITY.md` says how to report a vulnerability privately; a breach plan in `docs/` says what to rotate and revoke, and how to tell people.
- **Free plan, hard limits.** Per-user rate limits, a cap on token records and Cloudflare's free plan mean too much traffic costs us downtime, never a bill.
- **`architecture-security.md` item 1 gains a web-build branch, and item 6's "encrypt tokens at rest server-side" applies now.** `architecture-v1-assumptions.md`'s "no server" line no longer holds for the web build.
- **The installed app doesn't change:** its keychain, pasted read-only token and local server stay as they are.
- **Jira comes later, the same way:** Atlassian's OAuth 2.0 (3LO) with read scopes behind the same proxy. Until then the web build's Connect step says Jira needs the installed app.
- **Recording usage moves here later, under its own ADR.** Posting usage records (#489, #499) through a separate GitHub App with Issues: write, the machine holding only a credential that can submit records, replaces #489's keychain recording token. It will likely need per-machine revocation, which the token store can hold.
- **The page moves origin.** The Pages site hands each EM's saved data to the Worker's origin once, then redirects. The shared HTML file stays typed-inputs only and links to the hosted page to connect.

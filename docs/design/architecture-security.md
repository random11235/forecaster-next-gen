# Architecture: Security

Part of the architecture design; the index is [`architecture.md`](architecture.md).

v1 is a local, single-user tool, so items 1 to 3 are what matter. Items 4 and 5 still apply. Item 6 becomes relevant only with a hosted or multi-team version. Item 7 is the web build's backend, which holds tracker tokens for anyone who signs in ([ADR-0007](../adr/0007-web-build-reads-the-tracker-through-a-backend.md)).

1. **Ticketing credentials.**
   - Use read-only access: for Jira, a scoped API token with read-only scopes (`read:jira-work`) that expires, sent as basic auth with its account's email through Atlassian's gateway; OAuth 2.0 (3LO) with read scopes may replace it later. For GitHub, a GitHub App or fine-grained token with read-only issue access. A classic (unscoped) API token or PAT carries all of that user's permissions, including write access.
   - Store tokens in the OS keychain, through `secrets/`, keyed by team. Never put them in the browser, `localStorage`, the SQLite file, logs or error messages. Nothing but `secrets/` holds a token: it goes from there to the connector when the connector is built. A keychain failure drops the keychain's own error, which might quote the token.
   - **The web build** ([ADR-0007](../adr/0007-web-build-reads-the-tracker-through-a-backend.md)) never holds a token either. The EM signs in with GitHub through a read-only GitHub App (Issues: read, Metadata: read), and the backend (`backend/`, on Cloudflare Workers) keeps the refresh token, encrypted, and calls GitHub with it. The rule above still holds for the browser: no token in the page, `localStorage`, a URL, a log or an error. Item 7 says how the backend keeps it.
   - No webhooks in v1. Connectors poll on refresh.
2. **Data minimisation.** The model needs only IDs, types, parent links, labels, status timestamps and counts. Don't ingest titles (except epics', which name them on screen), descriptions, comments or assignee identities. Capacity is typed for the team as a whole, so there is no `Person` table. Usage records are the one exception for comments (built for GitHub, #461, and Jira, #462; spec [Cost forecasting](https://github.com/random11235/forecaster-next-gen/issues/451)): the app reads comments that open with the marker `Forecaster usage record v1` and keeps only the record's parsed fields, never the comment's text or its author.
   - **Prices come from outside.** Both builds fetch models.dev's public `api.json` for model prices, once the team has an agent setup (same spec). The fetch is a GET that sends nothing of the team's; the local server makes it server-side, the browser build from the page.
3. **The local server checks who is asking.** It listens on `127.0.0.1` only, but localhost is reachable from any page the EM's browser opens: a form on any site can POST to it (the port is fixed, so it needn't search), and a page on a domain re-pointed at `127.0.0.1` (DNS rebinding) is same-origin with it in the browser's eyes, so could read every page and run reads with the saved token. So `serve()` in `src/app/launch.ts`, before any route runs, refuses with a `403`:
   - any request whose `Host` isn't `127.0.0.1:<port>` or `localhost:<port>`, which stops DNS rebinding: the rebound request carries the attacker's domain as its `Host`;
   - any POST whose `Origin` isn't `http://127.0.0.1:<port>` or `http://localhost:<port>`, or has none: browsers send `Origin` on every POST, the app's own save-in-place `fetch` among them.

   `<port>` is the port the server actually bound, so a `PORT=0` launch works. GETs aren't `Origin`-checked, so links, bookmarks, typed URLs and `/live` keep working. There is no session token or cookie: with `Origin` checked it isn't needed, and a `SameSite=Strict` cookie would break links opened from other apps.

4. **Engine input limits.**
   - Cap `trials`, sample-array sizes, `maxPeriods` and the number of epics in `scope` (100, `MAX_EPICS`) in `forecast/buildCase.ts`, and check them again at the engine boundary. The epic cap is a memory guard: the engine keeps a finish period per epic per trial.
   - The PRNG does **not** need to be cryptographic. A fast seeded PRNG is correct.
5. **Dependencies.**
   - Keep `engine/` free of dependencies.
   - Commit a lockfile and run `npm audit` or Dependabot.
   - TypeScript and Rust/WASM are both memory-safe, so the language choice doesn't change the security picture.
6. **Later, for hosted or multi-team use:**
   - Scope every query by team. Aggregators and stakeholders see summaries only, never item-level data.
   - Verify webhook signatures. (Encrypting tokens at rest server-side applies now, to the web build's backend: item 7.)
   - The forecast ledger is append-only, with `createdBy` recorded. Calibration numbers mean nothing if old forecasts can be edited.
7. **The web build's backend** ([ADR-0007](../adr/0007-web-build-reads-the-tracker-through-a-backend.md); spec [#399](https://github.com/random11235/forecaster-next-gen/issues/399)). One Worker serves the page and `/api/*` on one origin.
   - **What it stores, in R2:** per GitHub user, their user ID, their access and refresh tokens encrypted, and their sessions (a hash of each session ID, when it was created and last used). Nothing of the team's: the connection, queries, reads, forecast and ledger stay in the browser.
   - **Encryption:** AES-GCM through `crypto.subtle`, a fresh random 96-bit IV per write, the key only as a Workers secret, the user ID, the record's kind and the key's version as additional data, and the key version stored with each record. A record or session under a retired key version is refused, so retiring a key ends every session under it.
   - **Sessions:** a cookie `__Host-session`, `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, holding the user ID and 256 random bits; only the random part's SHA-256 is stored. A session ends after 30 days idle or 90 days from sign-in, both checked on the server; at Sign out (that session); or at Disconnect (every session, the token record deleted and the grant revoked with GitHub). A scheduled Worker deletes records unused for 90 days and revokes their grants.
   - **Sign-in:** GitHub's web flow with `state` and PKCE, the verifier in a short-lived `__Host-oauth` cookie (`SameSite=Lax`, 10 minutes), checked and deleted at the callback.
   - **Requests:** every POST must carry the page's own `Origin`. The proxy at `/api/github/*` forwards only GETs whose path matches the GitHub connector's endpoints (`connectors/githubEndpoints.ts`), adds the user's access token, sends GitHub none of the browser's headers, and passes back only the body, the status and GitHub's rate-limit headers. It always answers with its own `Content-Type: application/json`, `X-Content-Type-Options: nosniff` and the page's Content-Security-Policy, never GitHub's `Content-Type`, so a browser never treats a proxied answer, whose issue text anyone can write, as a page.
   - **Refresh:** written back with R2's conditional write on the record's etag, so two requests refreshing at once can't lose the newer refresh token; the loser reads the record again.
   - **Limits:** about 600 proxied requests an hour per user, a cap of 500 token records (sign-in refused beyond it, saying so), and Cloudflare's free plan, so too much traffic stops the backend rather than billing us.
   - **Secrets:** the encryption key and the GitHub App's client secret are Workers secrets, set by hand, never in GitHub. The deploy token can deploy this Worker only, and is a secret of the `cloudflare` environment, open to `main` only.
   - **Never logged:** no token, cookie, session ID or authorisation code in a log, an error or a response.

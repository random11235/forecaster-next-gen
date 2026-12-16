# Architecture: Seam E, backend

Part of the test seams; see [`architecture-test-seams.md`](architecture-test-seams.md), whose index is [`architecture.md`](architecture.md).

**Being built: spec [#399](https://github.com/random11235/forecaster-next-gen/issues/399).** Signing in and out with GitHub (#543) opened the seam: the module, its token store, its sessions and the Worker. The proxy (#545) and refresh (#546) added to it. Disconnect and the clean-up (#547) and revoking every token (#548) add to it. The design is [ADR-0008](../adr/0008-web-build-reads-the-tracker-through-a-backend.md).

`test/backend/` tests `backend/` through its entry point, `backend/backend.ts`: `openBackend({ store, github, clock: { now, wait }, randomBytes, settings, rateLimit, log? })` gives a `Backend`, whose `fetch(request)` answers every `/api/*` request and whose `scheduled()` is the hourly clean-up. Each test opens it with `openBackendForTest` (`test/backend/backendForTest.ts`), which gives:

- an in-memory D1: `node:sqlite` behind D1's `prepare`/`bind`/`first`/`all`/`run`, with `src/backend/migrations/` applied, and failing on demand (`test/backend/memoryD1.ts`), so a test sees the tables only to check what is kept at rest;
- a canned GitHub (`CannedGitHub`): its authorize page stood in for by `authorised(authorizeUrl, userId)`, which gives the callback URL, and its token and user endpoints, which check the client secret, the redirect URI and the PKCE verifier, take each refresh token once, as GitHub does, refuse or go down on cue, hold a refresh request until the test releases it (`holdNextRefresh`), and list every token they gave and every refresh token offered; any other read of its API with a token it gave is answered by `reads`, which a test may replace, and every request it was sent is kept, headers and all;
- a clock the test can move (`later(ms)`), which a request's own `wait` also moves once every other request has run, so one request can wait out another's refresh claim; the proxy's rate limit on it (`minuteLimit`), standing in for Cloudflare's rate-limiting binding; and the backend opened again on the same D1 with other settings (`reopened`), for rotating keys;
- a cookie jar the test signs in with, and the log lines the backend wrote.

The backend reaches nothing but what it is given, so the same code runs in a test and in the Worker. `backend/worker.ts`, the Worker's own entry, only wires Cloudflare's to it: the D1 binding, the rate-limiting binding (`PROXY_LIMIT`), `fetch`, `Date.now` and `setTimeout`, `crypto.getRandomValues`, `console.log`, and the settings it reads from Cloudflare's environment (`settingsOf`, tested in `workerSettings.test.ts`). `worker.smoke.test.ts` runs the built Worker (`dist/backendWorker/worker.js`) in workerd through Miniflare, on a local D1 and the canned GitHub as its outbound fetch, and signs in, reads through the proxy and signs out, so the bundle, the bindings and the D1 dialect are checked once.

What a test checks is in the test: the sign-in's redirect, PKCE and cookies, the callback's refusals, the session's limits, the token store's encryption, rotation and cap, the proxy's allowlist, headers and rate limit (`proxy.test.ts`), and that no secret reaches a body, a header or the log.

`test/app/` checks only the page's side: `webPage.ts` answers `/api/auth/session` as the test's `backend` option says, and `signIn.test.ts` that the Connect step offers Sign in with GitHub, or Sign out, and leaves `/api/*` to the browser.

# Architecture: Seam E, backend

Part of the test seams; see [`architecture-test-seams.md`](architecture-test-seams.md), whose index is [`architecture.md`](architecture.md).

**Being built: spec [#399](https://github.com/random11235/forecaster-next-gen/issues/399).** The design is [ADR-0008](../adr/0008-web-build-reads-the-tracker-through-a-backend.md).

`test/backend/` tests `backend/` through its entry point, `backend/backend.ts`: `openBackend({ store, github, clock: { now, wait }, randomBytes, settings, rateLimit, log? })` gives a `Backend`, whose `fetch(request)` answers every `/api/*` request and whose `scheduled(schedule)` is the clean-up its `'hourly'` cron trigger runs, or in revoke-all mode its `'everyMinute'` one. Each test opens it with `openBackendForTest` (`test/backend/backendForTest.ts`), which gives:

- an in-memory D1: `node:sqlite` behind D1's `prepare`/`bind`/`first`/`all`/`run` and `batch` (one SQLite transaction), with `src/backend/migrations/` applied, and failing on demand (`test/backend/memoryD1.ts`), so a test sees the tables only to check what is kept at rest;
- a canned GitHub (`CannedGitHub`) that answers as GitHub does: its authorize page stood in for by `authorised(authorizeUrl, userId)`, which gives the callback URL; its OAuth endpoints, each refresh token taken once, refusing, going down or holding a refresh (`holdNextRefresh`) on cue; any other read of its API answered by `reads`, which a test may replace; and every request it was sent kept, headers and all;
- a clock the test can move (`later(ms)`), which a request's own `wait` also moves once every other request has run, so one request can wait out another's refresh claim; the proxy's rate limit on it (`minuteLimit`), standing in for Cloudflare's rate-limiting binding; and the backend opened again on the same D1 with other settings (`reopened`), for rotating keys;
- a cookie jar the test signs in with, and the log lines the backend wrote.

The backend reaches nothing but what it is given, so the same code runs in a test and in the Worker. `backend/worker.ts`, the Worker's own entry, only wires Cloudflare's to it: the D1 binding, the rate-limiting binding (`PROXY_LIMIT`), `fetch`, `Date.now` and `setTimeout`, `crypto.getRandomValues`, `console.log`, and the settings it reads from Cloudflare's environment (`settingsOf`, tested in `workerSettings.test.ts`). `worker.smoke.test.ts` runs the built Worker (`dist/backendWorker/worker.js`) in workerd through Miniflare, on a local D1 and the canned GitHub as its outbound fetch, so the bundle, the bindings and the D1 dialect are checked once.

`test/app/` tests only the page's side, at Seam B's app tests: `webPage.ts` answers `/api/auth/session` and the proxy's `/api/github/*` reads as the test's `backend` option says.

---
status: accepted
---

# The export pushes OTLP

An EM who turns on a team's **Export** wants its milestone's figures in the metrics platform the team already runs: Grafana, Datadog, New Relic or Honeycomb (spec [#627](https://github.com/random11235/forecaster-next-gen/issues/627)). The installed app sends them itself, as OpenTelemetry's protocol, OTLP over HTTP with JSON bodies, to the endpoint the EM types, posting to its `/v1/metrics`. We chose a push in OTLP over a scrape endpoint on the local server and over a sender for each platform. The owner accepted it with the spec's decisions on 2026-12-23, and #633 built it.

## Considered options

- **A scrape endpoint on the local server** (a Prometheus `/metrics`). Refused: a platform in the team's cloud can't reach an EM's `127.0.0.1`, and the local server's `Host` and `Origin` checks ([`architecture-security.md`](../design/architecture-security.md) item 3) are there to keep it unreachable. Opening it to the network to be scraped would undo them.
- **A sender per platform**, each in its own API (Datadog's series, New Relic's metric API, Grafana's Prometheus remote write). Refused: each is code to write, test and keep, for a feature one EM per team turns on. All four take OTLP in.
- **A push in OTLP over HTTP with JSON.** Chosen: one sender reaches every platform. JSON needs no protobuf code, so it is written against the protocol with no new dependency, inside `export/`, on a `fetch` it is handed, so tests read what it sends.

## Consequences

- **Every figure is a gauge**, named from `export/`'s one list, at the instant the forecast was made. The team and the milestone are resource attributes; confidence level, ticket key and agent setup are attributes on a figure; a finish date is sent as Unix seconds. [`export.md`](../design/export.md) gives the names.
- **Figures arrive only when the app sends them**, so a dashboard carries the last value forward. There is no queue: a failed send is sent again only by the next one.
- **The key is the `Authorization` header's value, as the EM types it.** Grafana Cloud takes a `Basic` one, and a local collector may take none. A platform that wants its key in a header of its own, as Datadog's `DD-API-KEY` or New Relic's `api-key` direct ingest do, is reached through a collector until the page asks for the header's name.
- **The key is a named secret of the team** (`exportKey`), kept in the OS keychain beside the tracker token, and turning the export off deletes it. The endpoint is kept with the export's settings. No redirect is followed, so the key goes to the endpoint typed and no other.
- **The installed app alone sends.** The hosted page's content security policy allows connections to its own origin only, and its backend keeps no tickets or forecasts ([ADR 0008](0008-web-build-reads-the-tracker-through-a-backend.md)), so it downloads the file and says sending needs the installed app.

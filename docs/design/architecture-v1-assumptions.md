# Architecture: v1 assumptions

Part of the architecture design; the index is [`architecture.md`](architecture.md).

- **Single team, data kept locally.** v1 ships two builds of the same app. The local server is a web app started with one command, holding its data in a local SQLite file. The web build (browser build) is one self-contained page, served by a small hosted backend that holds each signed-in user's GitHub tokens, encrypted in a D1 database, and nothing of their team's ([ADR-0007](../adr/0007-web-build-reads-the-tracker-through-a-backend.md)); it is also shared as a file, which connects nothing. Either way each viewer's data is held in their own browser. There is no aggregator and no access control over team data in v1: neither build shares data between people, and the web build's sign-in guards only each user's own GitHub tokens.
- **No risks or added-scope events** are modelled.
- **One reference class per team.** Growth and epic-size samples are pooled per team. The EM expresses how well each epic is understood through its ambiguity level (see [Settings](forecast-model.md#layer-3-settings)), not through separate reference classes.
- **Counts, not story points.** Throughput and scope are measured in tickets.
- **Pace counts comparable work, else the milestone's own.** Once the EM adds a comparable-work query, pace comes from its finished tickets alone, work picked to be like the milestone's; the milestone's own count only if the EM picks the milestone in it. With none, or one matching nothing finished, pace is the milestone's own finished tickets since its start date. KTLO and bugs count only if a query picks them out, so time spent on them shows up as slower pace, which is what the forecast needs.
- **Pace is earned, not assumed.** Nothing from before installation is used automatically. Pace starts as a manual range; see [Pace](forecast-model.md#pace) for when measured pace is offered.
- **Cost is AI spend only** (not built yet: spec [Cost forecasting](https://github.com/random11235/forecaster-next-gen/issues/451)). Every remaining ticket is costed as built with the costed agent setup, metered or by subscription, in US dollars. People cost, subscription limits, and spend over a period are left out.
- **Committing an epic is manual.** See [Committing](forecast-model-facts.md#committing).

The data model is designed so that each of these can be relaxed later without re-ingesting data (see [Deferred](architecture-deferred.md)).

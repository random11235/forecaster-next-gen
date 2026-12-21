# Usage accuracy: pricing, export and other harnesses

Part of the [usage accuracy register](usage-accuracy.md), which says how to read an entry. As of 2026-12-21.

## Pricing and cost

### P1. Measured tickets are priced at today's prices

- **Error:** wrong price.
- **When:** spent so far prices measured finished tickets from their records at today's prices, not the prices when the work was done.
- **Size:** the change in a model's price since the ticket finished.
- **Today:** accepted.
- **Source:** [cost-setups.md][setups], Spent so far.

### P2. Prices can be stale, delisted or typed

- **Error:** wrong price.
- **When:** a fetched price is stale 7 days after its last successful fetch. A model models.dev no longer lists keeps its last prices. A typed price outlasts every fetch and is never stale.
- **Size:** unknown.
- **Today:** shown. Stale prices, a delisted model and a typed price that differs from models.dev's are flagged ([#459][459]).
- **Source:** [cost-setups.md][setups], Prices.

### P3. Every model in a record is priced as the setup's model

- **Error:** wrong price.
- **When:** a run matches a setup when the setup's model is the one it used most tokens of. Every model in the record is then summed into the setup's model. An advisor, a fallback or a cheaper subagent model is priced as the main model.
- **Size:** unknown. It grows with how much of a run is on other models.
- **Today:** accepted.
- **Source:** [cost-setups.md][setups], Usage per ticket.

### P4. Fast mode and 1-hour cache writes aren't priced apart

- **Error:** wrong price.
- **When:** a transcript reader takes four counts from each response and ignores `speed`. Fast-mode responses and 1-hour cache writes cost more than the four counts priced at the model's usual rates.
- **Size:** unknown.
- **Today:** accepted ([ADR 0009][0009]). The ccusage notes list both as gaps.
- **Source:** [ADR 0009][0009], "What is read"; [the ccusage notes][ccusage].

### P5. Raw model ids don't match the catalogue

- **Error:** wrong model: the run matches no setup, so its ticket isn't measured.
- **When:** the recorder stores ids as Claude Code writes them, such as `claude-…-YYYYMMDD` or `…[1m]`. These never match a setup's catalogue id.
- **Size:** unknown.
- **Today:** accepted, until model-id normalisation ([#470][470]).
- **Source:** [#470][470].

### P6. Tickets worked with mixed setups are measured for none

- **Error:** undercount of measured usage.
- **When:** a ticket's comments span more than one harness, main model or effort. It counts toward no setup's measured usage. Spent so far's "4 of them measured" still counts it as measured, while Agent setups says it was "not counted for any".
- **Size:** unknown. Measured counts can drop where tickets were mixed.
- **Today:** shown on Agent setups ([#599][599]). The wording mismatch is open.
- **Source:** [#599's decision log][599log].

### P7. A subscription assumes usage fits the plan

- **Error:** wrong cost.
- **When:** a subscription is costed as seats × fee × months. It assumes usage fits the plan's limits. Tiers and caps are out of v1.
- **Size:** unknown.
- **Today:** shown: the forecast says it assumes usage fits.
- **Source:** [cost-screens.md][screens]; [cost-setups.md][setups].

## Export to tickets

### E1. An older app counts only `v1` comments

- **Error:** undercount.
- **When:** a copy of the app from before [#597][597] reads only `v1` usage comments. It counts too little, never twice.
- **Size:** every `v2` comment, on that copy.
- **Today:** accepted.
- **Source:** [cost-usage-records.md on spec/489][records].

### E2. Comments reach their tickets late

- **Error:** delayed. Until then, the ticket reads as unmeasured.
- **When:** the hook posts at session end, but comments wait when:
  - the recording token has expired, so the tracker refuses it;
  - the hook can't read the token from the keychain within 1 s;
  - the machine is offline;
  - the hook entry has no `timeout`, so only 1.5 s to post;
  - the developer stops using Claude Code on that machine and never opens the app, which leaves the queue unposted.
- **Size:** unknown.
- **Today:** shown on the Recording usage page where the app is opened ([ADR 0013][0013], [ADR 0014][0014]).
- **Source:** [ADR 0013][0013], Decision and Consequences; [ADR 0014][0014], Consequences.

### E3. A comment that is never posted never reaches its ticket

- **Error:** lost on the ticket. The tokens still count on the computer, until retention (L1).
- **When:** a queued comment is never posted, as in E2, and its month passes the retention.
- **Size:** unknown.
- **Today:** accepted.
- **Source:** [the ledger spec, Retention][retention].

## Other harnesses

### H1. Only Claude Code is recorded

- **Error:** undercount: other agents' tokens aren't recorded.
- **When:** a team uses another harness. A Codex setup can be added on Agent setups, but it can't be measured, as the record format knows only Claude Code.
- **Size:** all of that harness's usage.
- **Today:** accepted. Other harnesses are out of #489's scope ([#470][470]).
- **Source:** [#470][470]; [#489][489].

### H2. OpenTelemetry has no branch to find the ticket

- **Error:** wrong ticket, or none, for usage taken in that way.
- **When:** neither Claude Code nor Gemini puts the git branch on its OpenTelemetry usage.
- **Size:** unknown.
- **Today:** left to [#503][503], not planned in v1.
- **Source:** [#503][503].

[0009]: https://github.com/random11235/forecaster-next-gen/blob/54e40a42/docs/adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md
[0013]: https://github.com/random11235/forecaster-next-gen/blob/54e40a42/docs/adr/0013-the-hook-posts-the-outbox-when-a-session-ends.md
[0014]: https://github.com/random11235/forecaster-next-gen/blob/54e40a42/docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md
[setups]: cost-setups.md
[screens]: cost-screens.md
[records]: https://github.com/random11235/forecaster-next-gen/blob/54e40a42/docs/design/cost-usage-records.md
[retention]: https://github.com/random11235/forecaster-next-gen/blob/54e40a42/docs/specs/489-recording-usage-ledger.md#retention
[ccusage]: ../../.claude/ea-wiki/ccusage.md
[459]: https://github.com/random11235/forecaster-next-gen/issues/459
[470]: https://github.com/random11235/forecaster-next-gen/issues/470
[489]: https://github.com/random11235/forecaster-next-gen/issues/489
[503]: https://github.com/random11235/forecaster-next-gen/issues/503
[597]: https://github.com/random11235/forecaster-next-gen/issues/597
[599]: https://github.com/random11235/forecaster-next-gen/issues/599
[599log]: https://github.com/random11235/forecaster-next-gen/issues/489#issuecomment-7882168430

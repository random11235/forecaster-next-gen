# A usage record format independent of tickets

On 2026-12-20 Ralph said: "the costing data is independent of tickets themselves, they're merely a convenient receptacle", and "We need a format that is independent." He asked for a format that works for all five stages of [staged-token-costing](staged-token-costing.md). He had earlier recalled ccusage's JSON files as a model.

The idea tested here:

- Each machine keeps a usage **ledger** in JSON Lines, one line per model response. The ticket is an optional label.
- Posting to ticket comments becomes one export among others.
- A team store for stage 4 can be added later without changing the format.

Three subagents read the primary sources on 2026-12-20, and the EA spot-checked the OpenTelemetry registry and ccusage's types itself. Claims about Forecaster's code are as of `random11235/forecaster-next-gen@d4b1a1f3`.

## What Forecaster's costing needs from a record (2026-12-20)

- `cost/` prices four disjoint token kinds per model: `input`, `output`, `cacheWrite` and `cacheRead` (`src/cost/usageRecord.ts`, `src/cost/costStorage.ts`). Claude Code's `input` already excludes cache tokens. Thinking sits inside `output`.
- Agent setups match a record by harness, model and effort, with the harness version aside ([cost-usage-records.md](../../docs/design/cost-usage-records.md)).
- Monte Carlo draws per-ticket token totals of finished tickets (`src/cost/lib/costForecast.ts`, `measuredUsage.ts`). So per-ticket grouping is a read-time view. It doesn't have to be the stored grain.
- The record today is a ticket comment: marker line, fenced JSON, `version`, `runId`, `timestamp`, `harness`, `harnessVersion`, `effort`, and `models` with tokens. Its `timestamp` is when it was recorded, not when the tokens were used ([ADR 0009](../../docs/adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md)).
- The glossary defines a **Usage record** as "a comment on a ticket", and the **Outbox** as records "not yet posted to their tickets" (`GLOSSARY.md`).

## Findings

### 1. OpenTelemetry's GenAI conventions (checked 2026-12-20)

- They moved to their own repo, [open-telemetry/semantic-conventions-genai](https://github.com/open-telemetry/semantic-conventions-genai). Its only release is [v0.1.0](https://github.com/open-telemetry/semantic-conventions-genai/releases/tag/v0.1.0), of 2026-11-21, at `d0e74ba6`. The core repo's [v1.46.0](https://github.com/open-telemetry/semantic-conventions/releases) of 2026-12-14 carries only stub pages for gen-ai.
- **Every gen-ai attribute, metric and event is `development`.** The EA counted 139 `stability: development` entries and no `stable` ones in [`model/gen-ai/registry.yaml@v0.1.0`](https://github.com/open-telemetry/semantic-conventions-genai/blob/v0.1.0/model/gen-ai/registry.yaml).
- Usage attributes in that registry:
  - `gen_ai.usage.input_tokens`. It "SHOULD include cached tokens".
  - `gen_ai.usage.cache_read.input_tokens` and `gen_ai.usage.cache_write.input_tokens`. Each "SHOULD be included in `gen_ai.usage.input_tokens`". `cache_write` replaced `cache_creation` in v0.1.0.
  - `gen_ai.usage.output_tokens`. It "SHOULD include reasoning tokens".
  - `gen_ai.usage.reasoning.output_tokens`, part of output.
  - Per-modality variants such as `gen_ai.usage.text.input_tokens`.
- Other attributes that fit a usage line: `gen_ai.provider.name`, `gen_ai.request.model`, `gen_ai.response.model`, `gen_ai.response.id`, `gen_ai.conversation.id`, `gen_ai.request.reasoning.level`, `gen_ai.operation.name` and `gen_ai.agent.id`.
- `gen_ai.provider.name` has its own values, such as `anthropic`, `openai`, `gcp.gemini` and `x_ai`. models.dev, which Forecaster prices from, says `xai`.
- Metrics: v0.1.0 removed `gen_ai.client.token.usage` and `gen_ai.token.type`. In their place are counters such as `gen_ai.client.inference.usage.input_tokens` and `.cache_read.input_tokens`.
- The per-call event is `gen_ai.client.inference.operation.details`, at DEBUG severity.
- `OTEL_SEMCONV_STABILITY_OPT_IN=gen_ai_latest_experimental` opts instrumentations into the latest names ([v1.41.0 gen-ai README](https://github.com/open-telemetry/semantic-conventions/blob/v1.41.0/docs/gen-ai/README.md)).

So the names are a good vocabulary, and their meanings are precise. But they can still change, so a ledger shouldn't depend on an OTel library or schema URL.

### 2. Claude Code's own telemetry (docs read 2026-12-20)

Source: [Monitoring usage](https://code.claude.com/docs/en/monitoring-usage). The page is undated and covers Claude Code up to 2.1.349.

- **Turned on by** `CLAUDE_CODE_ENABLE_TELEMETRY=1`, with `OTEL_METRICS_EXPORTER` (`otlp`, `prometheus`, `console`) and `OTEL_LOGS_EXPORTER` (`otlp`, `console`). There is no file exporter. A local tool needs an OTLP receiver, a Prometheus scrape or console output.
- **Metrics.** `claude_code.token.usage` with `type` of `input`, `output`, `cacheRead` or `cacheCreation`, and `claude_code.cost.usage` in USD. Both carry `model`, and cost also carries `effort` and `speed`.
- **The `claude_code.api_request` event** is per API call. It carries `model`, `input_tokens` (excluding cache), `output_tokens`, `cache_read_tokens`, `cache_creation_tokens`, `cache_creation_5m_tokens`, `cache_creation_1h_tokens`, `cost_usd` (an estimate), `request_id` (the API's `req_…`), `client_request_id`, `effort`, `speed` and `query_source`.
- **Identity on every signal:** `session.id`, `user.account_uuid`, `user.account_id`, `user.email`, `organization.id`, and `user.id`, an anonymous id from `~/.claude.json`. `OTEL_METRICS_INCLUDE_ACCOUNT_UUID` is on by default.
- The docs say Claude Code doesn't set `gen_ai.usage.*` attributes. They map `cache_creation_tokens` to `gen_ai.usage.cache_write.input_tokens`.
- Since 2.1.349 it also logs cancelled, failed and background requests, so its counts can exceed a transcript's.

It can add to transcript reading but can't replace it. It has no history before it is turned on, no git branch on usage, and it needs a receiver running. It does carry a per-call `request_id`. Whether that equals the transcript's `requestId` wasn't checked. If it does, both sources can feed one ledger and dedupe on it.

### 3. Other agents' local usage data (read 2026-12-20)

| Agent | Where | Per-response usage | Dedupe key | Notes |
|---|---|---|---|---|
| Codex CLI | `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl`, older ones as `.jsonl.zst` | `token_usage_record` lines, since 2026-08-31, with `usage`, `turn_token_usage` and `thread_token_usage`; older `token_count` events have `last_token_usage` and a cumulative `total_token_usage` | `response_id`, in newer logs only | `TokenUsage` has `input_tokens`, `cached_input_tokens`, `cache_write_input_tokens`, `output_tokens`, `reasoning_output_tokens`. `session_meta` holds `cwd`, git branch and URL, and optional ChatGPT user and account ids. Forks copy history. |
| Gemini CLI | `~/.gemini/tmp/<projectId>/chats/session-*.jsonl` | Each `gemini` message has `tokens`: `input`, `output`, `cached`, `thoughts`, `tool`, `total` | Message `id`; the last line for an id wins | No API response id, no cwd, no user. `input` includes cached. Its OTel can write a local file (`GEMINI_TELEMETRY_OUTFILE`) and adds `user.email` when signed in. |
| Grok Build (xAI, official) | `~/.grok/sessions/<cwd>/<session>/updates.jsonl` | `turn_completed` per turn, with `inputTokens` (including cache), `outputTokens`, `cachedReadTokens`, `cacheCreationTokens`, `reasoningTokens`, `costUsdTicks` | `prompt_id` per turn; no request id | `grok usage <session>` prints it as JSON. |

Sources: Codex at `openai/codex@c5f1086a` (`codex-rs/protocol/src/protocol.rs`, `codex-rs/rollout/src/`); Gemini CLI at `google-gemini/gemini-cli@84cf74b1` (`packages/core/src/services/chatRecordingService.ts`, `docs/cli/telemetry.md`); Grok Build at [`xai-org/grok-build@2bdd1d6a`](https://github.com/xai-org/grok-build) (`crates/codegen/xai-grok-pager/docs/user-guide/17-sessions.md`, `crates/codegen/xai-grok-shell/src/extensions/notification.rs`). ccusage's guides for the three agree (`ccusage/ccusage@bbb3cafb`, `docs/guide/{codex,gemini,grok}/`).

Each agent needs its own dedupe key and its own token arithmetic. A shared format has to say what each count includes.

### 4. ccusage's normalised entry (read 2026-12-20)

At [`ccusage/ccusage@6186c0a7`](https://github.com/ccusage/ccusage/blob/6186c0a7bed381c590cf328e4630cc7d15d540a3/rust/crates/ccusage-core/src/types.rs), every adapter maps into `LoadedEntry`. The EA confirmed the type at line 261 and `TokenUsageRaw` at line 8.

- `LoadedEntry`: `usage`, `message_id?`, `version?`, `recorded_cost?`, `timestamp`, `date`, `project`, `session_id`, `project_path`, `cost`, `extra_total_tokens`, `credits?`, `message_count?`, `model?`, `usage_limit_reset_time?`, `missing_pricing_model?`, `estimated_pricing`, `stored_cost?`.
- `TokenUsageRaw`: `input_tokens`, `output_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`, `speed?`, and `cache_creation?` split into 5-minute and 1-hour writes.
- It is in memory only and never written to disk. It carries project paths, and it has no work-item field.
- Claude dedupe (`rust/adapters/claude/src/dedupe.rs`) hashes `message_id` with `request_id`, across sessions. Of duplicates it keeps the fullest copy.

So ccusage confirms the grain (one entry per response) and the token kinds. It also shows the extra price inputs (speed, the cache-write split). It isn't a file format to adopt.

### 5. Existing formats for usage and cost (read 2026-12-20)

- **LiteLLM `LiteLLM_SpendLogs`** ([`schema.prisma`](https://github.com/BerriAI/litellm/blob/35cdf1251fd25a6d40a9da1f7651eae14fdc390e/litellm/proxy/schema.prisma)) is one row per request. It keys on `request_id`, with `prompt_tokens`, `completion_tokens`, `spend`, `model`, `session_id`, `team_id`, `end_user`, `request_tags` and `metadata`. The API key is stored hashed. Prompts and responses are stored only when `store_prompts_in_spend_logs` is on, and it's off by default. It is a database table for a proxy, not a file format.
- **Anthropic's Admin usage and cost reports** ([guide](https://platform.claude.com/docs/en/manage-claude/usage-cost-api)) are time buckets. Their fields are `uncached_input_tokens`, `cache_read_input_tokens`, `cache_creation.ephemeral_5m_input_tokens` and `ephemeral_1h_input_tokens`, `output_tokens`, grouped by `model`, `speed`, `service_tier`, `context_window` and more. Both are now marked Legacy, beside a beta Analytics API. The [Claude Code Analytics API](https://platform.claude.com/docs/en/manage-claude/claude-code-analytics-api) gives a daily record per actor, by email or API key name, with `model_breakdown` tokens.
- **OpenAI's Usage and Costs APIs** ([reference](https://developers.openai.com/api/reference/resources/organization/subresources/usage)) are buckets too: `input_tokens`, `input_cached_tokens`, `input_uncached_tokens`, `input_cache_write_tokens`, `output_tokens`, `num_model_requests`, grouped by `project_id`, `user_id`, `api_key_id` and `model`.
- **FinOps FOCUS** [v1.5](https://github.com/FinOps-Open-Cost-and-Usage-Spec/FOCUS_Spec) of 2026-12-03 now covers LLM tokens with its existing columns. The token count goes in `ConsumedQuantity`, and `SkuPriceDetails` gains `TokenDirection` and `TokenCacheAction`. Its grain is a billing row per SKU price per charge period, with no request id.

None of them has a ticket or work-item field. Where they attribute work, they use tags or metadata. Per-response formats key on a provider request id. The aggregate ones suit checking a ledger against the provider's bill, not storing it.

### 6. The two related issues (read 2026-12-20)

- [#503](https://github.com/random11235/forecaster-next-gen/issues/503), "Record usage from any agent through OpenTelemetry", stalled on "Which ticket is it?", because no agent puts the branch on its usage. It also asks who receives the data, and how to count a session once when both the hook and OTel see it.
- [#470](https://github.com/random11235/forecaster-next-gen/issues/470), "A harness adapter per harness for usage records and the recorder", wants `usageRecord.ts` to hold only the format, with each harness's knowledge in an adapter. It notes the recorder stores raw model ids, such as `…[1m]`, that never match a setup's catalogue id.

## Recommendation (2026-12-20)

This is the EA's view, not a decision.

### The ledger

- Each machine keeps an append-only ledger under the app's data folder, outside any repo and outside Claude Code's folder. One file per month, such as `usage/2026-12.jsonl`, keeps files small and lets old months be deleted.
- One line per model response. One JSON object per line, UTF-8, keys in a fixed order, so the same response is the same bytes.
- Keys follow OTel's attribute names where the meaning matches, as flat dotted keys, so a line reads like an OTel log record's attributes. Forecaster's own keys sit under `forecaster.`, as OTel asks of custom attributes.
- The token counts follow OTel's meanings exactly. `input_tokens` includes both cache kinds, and `output_tokens` includes reasoning. `cost/` takes uncached input as `input_tokens - cache_read - cache_write`. Each adapter does this arithmetic once, where it knows its agent's rules.

### The fields

| Key | Type | Required | Meaning |
|---|---|---|---|
| `forecaster.record.version` | integer | yes | The line format's version, `1`. |
| `forecaster.record.id` | string | yes | The dedupe key: `<harness>:` plus the sha256 hex of the harness's response key. |
| `forecaster.record.kind` | `"response"` or `"run"` | yes | `run` is a whole run from a `result` event, which has no per-response ids. |
| `forecaster.recorder` | `"hook"`, `"sweep"`, `"ci"`, `"cli"` or `"otel"` | yes | Which recorder wrote it. |
| `time` | UTC instant | yes | When the response happened, from the agent's own data. Trends and plan windows need this. |
| `forecaster.recorded_at` | UTC instant | yes | When the line was written. |
| `forecaster.harness.name` | string | yes | As setups name it: `claudeCode`, `codex`. |
| `forecaster.harness.version` | string | yes | The agent's version. |
| `gen_ai.provider.name` | string | yes | OTel's value, such as `anthropic` or `x_ai`. A fixed table maps it to models.dev when pricing. |
| `gen_ai.response.model` | string | yes | The model id exactly as the agent wrote it. It is normalised when read, so a better normaliser fixes old lines too ([#470](https://github.com/random11235/forecaster-next-gen/issues/470)). |
| `gen_ai.request.reasoning.level` | string or `null` | yes | The effort, `null` when none is named ([ADR 0009](../../docs/adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md)). |
| `gen_ai.conversation.id` | string | yes | The agent's session id. It groups lines into a run, and it carries [ADR 0011](../../docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md)'s session rule. |
| `gen_ai.usage.input_tokens` | integer ≥ 0 | yes | All input, cache included. |
| `gen_ai.usage.cache_read.input_tokens` | integer ≥ 0 | yes | Part of input. |
| `gen_ai.usage.cache_write.input_tokens` | integer ≥ 0 | yes | Part of input. |
| `gen_ai.usage.output_tokens` | integer ≥ 0 | yes | All output, reasoning included. |
| `gen_ai.usage.reasoning.output_tokens` | integer ≥ 0 | no | Part of output, where the agent reports it. |
| `forecaster.usage.cache_write_1h.input_tokens` | integer ≥ 0 | no | Part of cache write, where the agent splits 1-hour writes from 5-minute ones. They're priced differently. |
| `forecaster.speed` | string | no | `fast` or `normal`, where the agent reports it. It changes the price. |
| `forecaster.ticket` | object or absent | no | The optional label: `{"tracker": "github", "project": "<owner>/<repo>", "ref": "214"}`, or Jira's site, project key and issue key. Absent when the branch names none. |

Stage 2 needs `time`, the cache-write split and speed, to reprice the same lines under other plans and their windows. Stage 3 needs the provider-neutral token kinds and the raw model id. Monte Carlo and setup matching need nothing more than the record has today.

### Ids and deduplication

[ADR 0011](../../docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md)'s guarantee stays: each response is counted once.

- **The id names the response, not the recorder.** For Claude Code the response key is `requestId`, as ADR 0011 has it now. Draft ticket 1 is still to check ccusage's finding that `/btw` files replay a response under a new `requestId`. If they do, the key becomes `message.id` with `requestId`. Codex uses `response_id`, Gemini CLI the message `id`, and Grok Build `prompt_id`. Each adapter owns its key ([#470](https://github.com/random11235/forecaster-next-gen/issues/470)).
- **The ledger is the memory.** A writer skips a response whose id is already in the ledger. This replaces the outbox's `requestId` set. A lost export queue then loses nothing, and a lost ledger can be rebuilt from the transcripts still on disk, with the same ids.
- **Tokens are the last line's**, as ADR 0011 says. A response already in the ledger isn't rewritten.
- **Run lines give way to response lines.** A `run` line for conversation `S` counts only where no `response` line names `S`. This is ADR 0011's `S` against `S/…` rule, moved into the ledger.
- **Across machines** (stage 4), the store takes the union of lines by id. A response copied between machines then counts once. This closes a gap ADR 0011 leaves open.
- **The hook and OTel** ([#503](https://github.com/random11235/forecaster-next-gen/issues/503)) dedupe on the same id, if Claude Code's OTel `request_id` turns out to equal the transcript's `requestId`.

### Versioning

- Every line carries `forecaster.record.version`. A reader reads strictly, as ADR 0009 does, and knows every version up to its own.
- A line of a version newer than the reader knows is held, not dropped, and counted on the Recording usage page. That's ADR 0009's rule for transcripts, applied to the ledger.
- Adding a field is a new version. A field's meaning never changes within a version.
- The repo publishes a JSON Schema per version beside `cost-usage-records.md`, so other tools can read the ledger.
- If OTel renames a gen-ai attribute, the ledger keeps its own key until a new version adopts the new one.

### Ticket comments as one export

- The exporter groups ledger lines that carry the same ticket into a comment, as today. It sums tokens per model, keeps harness and effort, and gives the comment a run id of `<conversation id>/<uuid>`, as [ADR 0011](../../docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md) has it.
- The comment format stays `Forecaster usage record v2`. Older copies of the app keep reading what they read today, and comments stay well under GitHub's 65,536-character limit.
- The machine keeps an export log: each comment's run id and the ledger ids it summed. When the app reads comments back, a run id it exported itself is skipped, since its lines already count. This replaces the outbox's "waiting records".
- Lines with no ticket are never exported to a tracker. They count locally from the start, so nothing is lost when the export queue is.
- Other exports can follow the same pattern without touching the ledger: a CSV or FOCUS-shaped file for checking against a bill, an OTLP push, or a stage 4 team store.

### Privacy

- **Never on a line:** prompt or response content, tool names and arguments, file paths, `cwd`, the git branch, the remote URL, hostnames, OS user names, `user.email`, account or organisation ids. ADR 0014 already keeps the hook to usage fields, and the ledger keeps that rule.
- **The branch is read, never kept.** Only the ticket it names is kept, so a branch called after a customer or an incident stays on the machine's git.
- **The ticket's project** (repo or Jira project) is on the line, because a ticket number alone is ambiguous across a person's repos. It's exported only to that project's own tracker.
- **Ids are hashed on export.** `forecaster.record.id` is already a hash of the provider's id. `gen_ai.conversation.id` is replaced with a hash when a line leaves the machine. Dedupe still works, but the export doesn't hand over the session id that names the transcript file.
- **Who and which machine** stay off the line. In stage 4 the store knows who sent a batch from how they signed in. A random machine id, made when recording is turned on, can be added to the batch, not the line, if the store needs one.
- **Times** show when someone works. The ticket export already sums them away. A team store could keep days, not instants.
- **Retention.** The ledger is local, and old months are one file each to delete. The app should say how long it keeps them.

### How each stage uses it

1. **Local, current plan.** The app reads the ledger, groups by ticket for Monte Carlo, and by time for trends.
2. **Other plans.** The same lines, repriced. `time` places each response in a plan's usage windows.
3. **Other providers.** Each agent's adapter writes the same line. Repricing across providers maps the model, a choice the line doesn't make.
4. **A team.** Each machine exports its lines, without local-only fields and with ids hashed, to a store. The store takes the union by id.
5. **Several teams.** A store per team, or a team field on the batch. The line doesn't change.

### How it relates to #503 and #470

- [#503](https://github.com/random11235/forecaster-next-gen/issues/503): the ticket is an optional label, so a line from OTel can be recorded without a branch. That removes its first blocker for stages 1 to 3. A local OTLP receiver becomes one more writer into the ledger, with the same ids. The other open questions remain: history before OTel is turned on, whether its `request_id` joins the transcript's, and setup.
- [#470](https://github.com/random11235/forecaster-next-gen/issues/470): the ledger line is the format `usageRecord.ts` would keep. Each harness adapter maps its agent's data into lines, owning the response key, the token arithmetic and the raw model id. Model-id normalisation moves to read time.

## What would need to change (2026-12-20)

ADRs:

- [0009](../../docs/adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md): read each turn's `timestamp` too, and write one ledger line per response instead of a record per run past the cursor.
- [0010](../../docs/adr/0010-a-turn-finds-its-ticket-from-what-is-on-disk.md): a turn with no ticket is recorded, and the ticket becomes a label. The rule for finding it stays.
- [0011](../../docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md): the ledger's ids replace the outbox's `requestId` set, the `S` against `S/…` rule moves to run lines against response lines, and cross-machine copies dedupe in a team store.
- [0012](../../docs/adr/0012-shared-usage-is-spread-over-its-parents-finished-leaves.md): the rule stands. It applies to lines grouped by ticket rather than comments.
- [0013](../../docs/adr/0013-the-hook-posts-the-outbox-when-a-session-ends.md): the hook writes the ledger, then runs the ticket export. The outbox narrows to the export log and `problems.json`.
- [0014](../../docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md): the hook may write the ledger. Add the list of what never goes on a line, and the hashing on export.

Also `GLOSSARY.md` (Usage record, Outbox) and [cost-usage-records.md](../../docs/design/cost-usage-records.md).

[Draft tickets](489-ticket-drafts.md):

- 1: also check whether `/btw` copies change the Claude Code response key from `requestId` to `message.id` with `requestId`.
- 2: becomes the ledger line format and its JSON Schema, with `v2` as its ticket export.
- 6: the hook writes ledger lines, not outbox records. The outbox layout changes.
- 7: once-only counting checks ledger ids across sessions and files.
- 9: the sweep writes the ledger, and the costing port reads ledger lines plus comments, skipping exported run ids.
- 11: posting becomes the ticket export from the ledger, with an export log.
- 12: "outbox out of date" becomes the ledger and the export log.
- 13: lines with no ticket are counted from the ledger.
- 14: CI writes a temporary ledger. Lines with no ticket could leave as a job artifact rather than be lost.
- 16: parity is checked per response, by id, against ccusage.

The drafts' Open questions on records with no ticket (how they leave, CI loss, reading order) are mostly answered by this. The question of unconnected repos stays open.

## Decisions for Ralph (2026-12-20)

1. **Grain.** One line per response (recommended), or one per run as today.
2. **Token meanings.** OTel's, with input including cache (recommended), or Forecaster's disjoint kinds under its own names.
3. **Ticket export.** Summed `v2` comments (recommended), or the ledger lines themselves in the comment.
4. **Privacy defaults.** Hash conversation ids on export (recommended). Decide whether a machine id exists before stage 4, and how long the ledger is kept.
5. **Unconnected repos.** Record their sessions with no ticket and no project, now that it's cheap, or keep user story 15's "writes nothing".

~~Publishing the #489 tickets is parked until Ralph picks a format: see [489-design-review](489-design-review.md#costing-without-tickets-2026-12-20).~~ Superseded below.

## Decisions (2026-12-20)

On 2026-12-20 Ralph accepted all five recommendations above:

1. **Grain.** One ledger line per response.
2. **Token meanings.** OpenTelemetry's. Input includes both cache kinds, and output includes reasoning.
3. **Ticket export.** One summed `v2` comment per ticket.
4. **Privacy defaults.** Session ids are hashed on export. There is no machine id before stage 4.
5. **Unconnected repos.** Sessions in repos no team connects to are recorded with no ticket and no project. This narrows #489 user story 15, which said they write nothing.

On retention he said: "Unsure on time, but can start with 6 months. I'm assuming that will be easy to change and/or make user selectable in the future". Later the same day he changed it to a year. So:

- ~~The ledger keeps 6 months by default.~~ Superseded the same day: the ledger keeps 12 months by default. The app deletes whole month files older than that.
- Retention never deletes a line that names a ticket but isn't exported yet. That line stays until it's exported, or until someone removes it from the page. A month file holding one is kept.
- The number of months is one setting. A later ticket can let the user choose it. That choice isn't built now.
- Shortening the setting deletes months for good. Lengthening it can't bring back months already deleted.
- Ticket comments already posted aren't touched by the ledger's retention.
- Claude Code keeps transcripts 30 days by default (`cleanupPeriodDays`). So the ledger is the only long-term local history.
- Reference sets come from comments posted on tickets, so ledger retention doesn't limit them. It does limit usage with no ticket, and developers who record but never post.

The format is chosen, so publishing the #489 tickets no longer waits on it. The EA had a subagent revise the [draft tickets](489-ticket-drafts.md) to use the ledger.

Related: [index](index.md), [staged-token-costing](staged-token-costing.md), [ccusage](ccusage.md).

## Filtering usage by milestone (2026-12-20)

On 2026-12-20 Ralph asked whether usage could later be filtered by milestone, epic or label. The EA's answer was yes, by joining at read time. A ledger line names its ticket (`forecaster.ticket`), and a tracker query such as the milestone query lists the tickets in a milestone, so the join is by ticket. The EA advised against storing the milestone on the line, because a ticket can move between milestones and the line would go stale. Ralph noted that reading usage from ticket comments is far less efficient than reading a local store. The EA agreed: your own machine's usage comes from the ledger, which is fast, but teammates' usage only arrives as ticket comments until [stage 4](staged-token-costing.md) chooses a team store.

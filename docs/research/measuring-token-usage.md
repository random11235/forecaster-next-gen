# Measuring the tokens an agent used on one ticket

Research date: 2026-12-03. Scope: where the tokens an AI coding agent used on one ticket can be measured, for each harness, and how a run can be tied to the ticket it built. It covers Claude Code's local session transcripts, its `claude -p` JSON and stream-json result, `/usage` (formerly `/cost`), its effort settings, its OpenTelemetry export, Anthropic's Admin APIs (Usage and Cost, Usage and Cost Analytics, Claude Code Analytics), OpenAI Codex CLI's rollout files, `codex exec --json` and OpenTelemetry, and OpenAI's Usage and Costs APIs. It ends with what this repo's factory already sees. The Forecaster needs, per ticket: tokens by kind (input, output, cache write, cache read; thinking is billed as output), the model, the harness and the reasoning effort. Later it wants a run-rate: a team's historical spend per period.

Citation convention: bracketed numbers such as [4] refer to the **Sources** list at the end. Every web source was read on 2026-12-03. Where a primary source could not confirm a claim, the text says "**Unverified**". Sections marked **Synthesis** are my own reasoning from those sources. No session logs on this machine were read; everything about file contents comes from documentation or from official source code.

---

## 1. Claude Code: local transcripts, `claude -p` results, `/usage`, effort

### 1.1 Session transcripts (JSONL)

- Location: "By default, Claude Code stores transcripts as JSONL at `~/.claude/projects/<project>/<session-id>.jsonl`, where `<project>` is your working directory path with non-alphanumeric characters replaced by `-`." [4]
- Content: "Each line is a JSON object: a message, a tool use or result, a record of a request Claude Code sent the model, or a metadata entry." [4]
- Stability: "The entry format is internal to Claude Code and changes between versions, so scripts that parse these files directly can break on any release." Anthropic points scripts to `/export` or the script interfaces instead [4].
- Retention: 30 days by default, changed with `cleanupPeriodDays` [4][5].
- Per-message fields such as `usage`, `model`, `cwd`, `gitBranch` and `sessionId` are **Unverified**. The docs do not list the fields. One documented trap carries over to anything built from assistant messages: per-step `output_tokens` "is a placeholder", the count "the API had reported at `message_start`" [2]. Summing assistant messages from a transcript would therefore undercount output, and thinking with it. That the transcript stores the same placeholder is **Unverified**, but likely, since the SDK builds its messages the same way [2].
- Hooks get `transcript_path`, `session_id` and `cwd` as common input. A `Stop` hook also gets `effort.level` on models that support effort [8]. A `SessionEnd` hook "can archive the transcript when a session ends" [4].

### 1.2 `claude -p --output-format json | stream-json`: the `result` message

- `json` gives "structured JSON with result, session ID, and metadata". With it, "the response payload includes `total_cost_usd` and a per-model cost breakdown" [3].
- `stream-json` emits one JSON object per line. The `system/init` event "reports session metadata including the model, tools, MCP servers, and loaded plugins" [3] and carries `claude_code_version` and `apiKeySource` [7]. Whether `init` carries `cwd` was not found in the pages read: **Unverified**.
- The `result` message carries `total_cost_usd`, cumulative `usage`, `modelUsage`, `num_turns` and `session_id` [2][3]. The three totals count different things [2]:

  | Field | Subagent activity |
  | - | - |
  | `usage` | Excluded: "Counts only the top-level agent loop" |
  | `total_cost_usd` | Included |
  | `modelUsage` | Included, "broken down by model" |

  So: "Use `modelUsage` ... for whole-tree token accounting; the `usage` field undercounts as soon as nesting occurs." [2]
- `ModelUsage` is keyed by model name, and each entry has [7]: `inputTokens`, `outputTokens`, `thinkingTokens?`, `cacheReadInputTokens`, `cacheCreationInputTokens`, `cacheCreationEphemeral5mInputTokens?`, `cacheCreationEphemeral1hInputTokens?`, `webSearchRequests`, `costUSD`, `contextWindow`, `maxOutputTokens`, `canonicalModel?`, `provider?`, `costBasis?` (`list`, `managed` or `unknown`). Whether `outputTokens` includes `thinkingTokens` is not stated: **Unverified**.
- Cost is an estimate: "The `total_cost_usd` and `costUSD` fields are client-side estimates, not authoritative billing data. The SDK computes them locally from a price table bundled at build time." "Don't bill end users or trigger financial decisions from these fields." [2]
- Failed runs still report: "Both success and error result messages include `usage` and `total_cost_usd`". On `error_max_budget_usd`, "`usage` leaves out the response that crossed the budget, while `total_cost_usd` and `modelUsage` include it". After a crash, `error_during_execution` "may carry zeroed `usage`, `total_cost_usd`, and `modelUsage`" [2].
- Resumed sessions: "A resumed call's results report the session's whole spend, not just that call's own." Summing results of one resumed session double-counts [2].
- Subscription: the result works the same under a subscription login, but its dollars are list-price equivalents, not a bill (see 1.3).

### 1.3 `/usage` (the old `/cost`)

- The Session block shows estimated cost, durations and "Usage by model" with input, output, cache read and cache write per model [5].
- "Claude Pro, Max, and Ultra subscribers have usage included in their subscription, so the session cost figure isn't relevant for billing purposes." [5]
- It is interactive only. It is not a source a script can collect per ticket.

### 1.4 Effort

- Set by, in order of precedence: `CLAUDE_CODE_EFFORT_LEVEL`, a level picked in the session (`/effort`, `/model`), `--effort`, the `effortLevel` or per-model `modelSettings` setting, then the model's default [6].
- Values on current models: `low`, `medium`, `high`, `xhigh`, `max`. Opus 5.5 defaults to `medium` [6].
- Plans do not set effort, but an organization can cap it with `maxEffortLevel` [6].
- Where effort is recorded: OpenTelemetry's `effort` attribute on token, cost and `api_request` data [1], and `effort.level` in some hook inputs [8]. It is not among the `ModelUsage` fields [7]. That the `result` message or the transcript records effort was not found: **Unverified**, assume not.

---

## 2. Claude Code OpenTelemetry export

- Enable with `CLAUDE_CODE_ENABLE_TELEMETRY=1` plus `OTEL_METRICS_EXPORTER` and/or `OTEL_LOGS_EXPORTER` and an OTLP endpoint [1].
- Metrics [1]:
  - `claude_code.token.usage` (tokens), attribute `type` = `input`, `output`, `cacheRead` or `cacheCreation`. "The `"input"` type excludes tokens read from or written to the prompt cache." `cacheCreation` "counts cache writes with the five-minute and one-hour cache lifetimes together."
  - `claude_code.cost.usage` (USD).
  - Both carry `model`, `query_source` (`main`, `subagent`, ...), `speed`, `effort`, and agent, skill, plugin and MCP attribution.
- Event `claude_code.api_request`, one per model request [1]: `model`, `cost_usd` ("Estimated cost in USD"), `cost_usd_micros`, `duration_ms`, `input_tokens`, `output_tokens`, `cache_read_tokens`, `cache_creation_tokens`, `cache_creation_5m_tokens`, `cache_creation_1h_tokens` (v2.1.300+, `0` when the API does not report them), `request_id`, `speed`, `query_source`, and `effort` ("Absent when Claude Code sends no effort level").
- No separate thinking-token field was found in the part of the page read [1]. Thinking is billed as output [5].
- Standard attributes [1]: `session.id`, `organization.id`, `user.account_uuid`, `user.account_id`, `user.id` (anonymous), `user.email`, `terminal.type`. Off by default: `app.version`, `app.entrypoint` (e.g. `cli`, `sdk-cli`) and `vcs.*` repository attributes.
- Events, not metrics, also carry `prompt.id`, `workspace.host_paths`, `workflow.run_id`, `workflow.name`, `agent_id` and `parent_agent_id` [1]. What `workflow.run_id` names is **Unverified**. It most likely refers to Claude Code's own workflows, not GitHub Actions.
- Git branch: `vcs.ref.head.name` on `tool_result` events, with `OTEL_LOG_TOOL_DETAILS=1` [1]. It is not a standard attribute.
- Custom attributes: `OTEL_RESOURCE_ATTRIBUTES` takes "comma-separated key=value pairs", for example `department=engineering,team.id=platform,cost_center=eng-123`. Values cannot contain spaces, commas or quotes unless percent-encoded. Custom keys "never override the standard attributes such as `user.id` or `session.id`" [1]. So `OTEL_RESOURCE_ATTRIBUTES=ticket=432` is a documented way to tag every metric and event of a run.
- Plans: OpenTelemetry export "works on every setup" [5]. It is the documented route for subscription usage on any plan [12].
- Cost here is still Claude Code's list-price estimate unless a managed `modelPricing` table is set [5].
- You need a collector to receive it. Nothing is kept unless something listens.

---

## 3. Anthropic Admin APIs

### 3.1 Usage and Cost API (legacy): `/v1/organizations/usage_report/messages`, `/v1/organizations/cost_report`

- Marked legacy; new integrations should use the Usage and Cost Analytics API (3.2) [9].
- Auth: an Admin API key (`sk-ant-admin01-...`) or an `org:admin` OAuth token. "The Admin API isn't available to organizations on the claude.ai Team plan, and an individual Claude Console account can't create an Admin API key." An individual must first set up an organization [9].
- Usage buckets: `1m` (max 1,440), `1h` (max 168), `1d` (max 31) [10].
- `group_by`: `account_id`, `api_key_id`, `context_window`, `inference_geo`, `model`, `service_account_id`, `service_tier`, `speed`, `workspace_id` [10].
- Token fields per row: `uncached_input_tokens`, `cache_creation.ephemeral_5m_input_tokens`, `cache_creation.ephemeral_1h_input_tokens`, `cache_read_input_tokens`, `output_tokens`, `server_tool_use.web_search_requests` [10]. No separate reasoning field.
- Cost report: USD "as decimal strings in lowest units (cents)", daily buckets only, grouped by workspace or description. Priority Tier costs are left out [9].
- Freshness: usage "typically appears within about 30 minutes"; cost is daily [9].
- Billed data: this is the source for "Cost reconciliation: Match internal records with Anthropic billing" [9]. It covers API usage of a Console organization, not claude.ai subscriptions.

### 3.2 Usage and Cost Analytics API (beta): `/v1/organizations/analytics/usage` and `/cost`

- Needs the `anthropic-beta: analytics-usage-cost-2026-08-24` header and "an API key with the `read:analytics` scope, or an Admin API key" [11].
- `group_by` (up to 5) includes `actor`, `api_key_id`, `model`, `product` (`claude_code`, `messages_api`, `chat`, ...), `workspace_id`, `rbac_group_id`, `service_tier`, `speed`, and `session_id`. `session_id` here is a Claude Managed Agents session (`sesn_...`), not a Claude Code session [11].
- Token fields are the same kinds as 3.1 plus `requests` and `total_tokens` [11].
- Range: within the last 365 days, at most 31 days per request; buckets `1m`, `1h`, `1d`. Data "is typically refreshed every 4 hours" and can be revised until about 7 days after the month ends [11].
- It covers Console organizations and Claude Enterprise organizations (with an Analytics API key) [9][11]. Nothing in it is a free-form tag, so it cannot carry a ticket number.

### 3.3 Claude Code Analytics API: `/v1/organizations/usage_report/claude_code`

- One UTC day per request. Records per actor (user email or API key name) per day, split by `terminal_type`, `customer_type`, `subscription_type` and `is_remote` [12].
- `model_breakdown` gives `tokens.input`, `tokens.output`, `tokens.cache_read`, `tokens.cache_creation` and `estimated_cost.amount` in cents [12]. No 5m/1h split, no effort, no session or branch.
- Freshness: up to 1 hour delay. No stated deletion period [12].
- Subscriptions: "No. When someone signs in to Claude Code with a Claude subscription plan, such as Pro, Max, Team, or Enterprise, their usage is attributed to their claude.ai organization, and this API doesn't return it." Enterprise uses the Enterprise Analytics API; any plan can use OpenTelemetry [12].

---

## 4. OpenAI Codex CLI

### 4.1 Rollout files

- Stored under `$CODEX_HOME/sessions` (`SESSIONS_SUBDIR = "sessions"`, archived ones under `archived_sessions`) [18]. `CODEX_HOME` defaults to `~/.codex` [14].
- File name: `rollout-{timestamp}-{thread_id}.jsonl` [18]. Date subfolders (`YYYY/MM/DD`) are described only in an issue [19]: **Unverified** from code.
- What is persisted: `SessionMeta`, `TurnContext`, `TokenUsageRecord` and `EventMsg::TokenCount`, among others [18].
- `SessionMeta` has `id`, `timestamp`, `cwd`, `originator`, `cli_version`, `model_provider`. Its line adds `git` with `commit_hash`, `branch` and `repository_url` [17].
- `TurnContextItem` has `cwd`, `model`, `effort` and `summary` [17]. So model and reasoning effort are recorded per turn.
- `TokenCountEvent` has `info` and `rate_limits`. `info` holds `total_token_usage` and `last_token_usage`, each a `TokenUsage` with `input_tokens`, `cached_input_tokens`, `cache_write_input_tokens`, `output_tokens`, `reasoning_output_tokens` and `total_tokens` [17]. Whether `output_tokens` includes `reasoning_output_tokens` is **Unverified**.
- No cost field. The files are an internal format, like Claude Code's.
- `--ephemeral` stops `codex exec` writing rollout files [13].

### 4.2 `codex exec --json`

- JSONL events: `thread.started` (with `thread_id`), `turn.started`, `turn.completed`, `turn.failed`, `item.*`, `error` [13].
- `turn.completed` carries `usage` with `input_tokens`, `cached_input_tokens`, `output_tokens`, `reasoning_output_tokens` [13]. No cache-write count, model or cost appears in the documented sample.
- Model and effort are not in the documented events. A wrapper must record what it passed (`-m`, `model_reasoning_effort`) or read the rollout.

### 4.3 OpenTelemetry

- Off by default; `[otel]` with `exporter`, `trace_exporter`, `metrics_exporter`, `environment`, `log_user_prompt` [14][15].
- Token counts are on `codex.sse_event` "on `response.completed`". Events carry "a conversation ID, model, and sandbox/approval settings" [14]. Exact field names were not found: **Unverified**.
- Custom tags: only `otel.span_attributes`, "Add string attributes to every exported trace span" [15]. No documented equivalent of `OTEL_RESOURCE_ATTRIBUTES` for logs or metrics.

### 4.4 Effort and plans

- `model_reasoning_effort`: "Reasoning effort advertised by the selected model, such as `low`, `medium`, `high`, `xhigh`, `max`, or `ultra`" [15].
- Sign in with ChatGPT draws on the ChatGPT plan. An API key is billed "through your OpenAI Platform account at standard API rates" [16].

---

## 5. OpenAI Usage API and Costs API

- Completions usage: `GET /v1/organization/usage/completions`, with an admin key [20].
- Buckets `1m` (max 1,440), `1h` (max 168), `1d` (max 31) [20].
- `group_by`: `project_id`, `user_id`, `api_key_id`, `model`, `batch`, `service_tier`, `api_source` (`agents_api` or `unlabeled`) [20].
- Fields: `input_tokens` (includes cached and cache-write tokens), `input_cached_tokens`, `input_cache_write_30m_tokens`, `input_cache_write_12h_tokens`, `output_tokens`, text, image and audio splits, `num_model_requests` [20]. No reasoning-token field was found [20].
- Costs: `GET /v1/organization/costs`, daily only, `group_by` `project_id`, `user_id`, `line_item`, `api_key_id`, `api_source`; `amount` has `value` and `currency` [20].
- Codex is not mentioned [20]. **Synthesis:** since ChatGPT sign-in draws on the plan and only API-key use is billed on the Platform [16], Codex run under a ChatGPT plan most likely does not show here. That exact claim is **Unverified**.
- A ticket link is possible only by giving each project or run its own API key or project.

---

## 6. This repo's factory

From the repo's files, as of this research date:

- One ticket per GitHub Actions run. The factory runs Claude Code headless (`claude -p`) through `@ai-hero/sandcastle` 0.14.0's `claudeCode()` provider, which emits stream-json [21][22].
- `MODEL: opus` (an alias) and `BUDGET_USD: 25`, passed as `--max-budget-usd` [22][24]. The `opus` alias is Opus 5.5 on the Anthropic API [6]; the real model id shows up as a key of `modelUsage`.
- Auth is `CLAUDE_CODE_OAUTH_TOKEN`, a subscription OAuth token, not an API key [24].
- No effort flag is set [22][24]. **Synthesis:** so effort is the model default (`medium` for Opus 5.5 [6]) unless a setting or env var on the runner says otherwise.
- `factoryBuild.ts` appends every stream-json line to `transcript.jsonl` and copies Claude Code's session file as `session-<n>.jsonl` into `LOG_DIR` [21].
- The workflow uploads `LOG_DIR` as artifact `factory-logs` with `retention-days: 14` [24]. The repo is public, so these logs are public; the OAuth token is scrubbed.
- `factoryOutcome.ts` already parses the `result` event. It reads `subtype`, `num_turns` and `total_cost_usd` only to report a budget stop [23].
- Ticket link: the branch is `agent/<issue>-<run_id>` for a lone ticket or `spec/<n>` for a spec's ticket. The issue number is in the prompt's `<ticket>` block, and the run URL is commented on the issue and carried in the PR body and decision log.
- Artifact retention: the default is 90 days; for public repositories it can be set "anywhere between 1 day or 90 days" [25][26], and `retention-days` must be "between 1 and 90 inclusive" [27]. So even at the maximum, artifacts are not a durable store.

**Synthesis:** the factory sees each ticket's usage today, at the run level, keyed by the issue number. It throws it away after 14 days.

---

## 7. Comparison

**Synthesis.** "Covers subscription" means whether usage from a subscription login (Claude Pro/Max/Team, ChatGPT plan) appears.

| Source | Token kinds | Model | Harness | Effort | Cost (USD) | Ticket link | Covers subscription |
| - | - | - | - | - | - | - | - |
| Claude Code transcript JSONL | Likely per message, format internal; output is a placeholder (**Unverified**) | **Unverified** | Implied | Not documented | No | Session id, path by cwd; `gitBranch` **Unverified** | Yes (local) |
| `claude -p` `result` | Input, output, cache read, cache write (5m/1h optional), thinking (optional), per model | Yes (`modelUsage` keys) | Implied; `init` has version | No (**Unverified**) | Estimate, list price | Whatever the caller knows (issue, run id); `session_id` | Yes, as list-price equivalent |
| Claude Code OTel | Input, output, cacheRead, cacheCreation; 5m/1h on events | Yes | `app.entrypoint` (opt-in) | Yes (`effort`) | Estimate | `OTEL_RESOURCE_ATTRIBUTES` (e.g. `ticket=432`), `session.id`, `vcs.ref.head.name` | Yes, any plan |
| Anthropic Usage and Cost API | Uncached input, cache write 5m/1h, cache read, output | Yes | No | No | Billed, daily | Only via API key or workspace per project | No (Console API only) |
| Usage and Cost Analytics API | Same, plus requests | Yes | `product=claude_code` | No | Billed, daily | API key, workspace, actor | Console and Enterprise only |
| Claude Code Analytics API | Input, output, cache read, cache write | Yes | Claude Code only | No | Estimate, per user per day | User or API key per day | No |
| Codex rollout | Input, cached input, cache write, output, reasoning | Yes (per turn) | `originator`, `cli_version` | Yes (per turn) | No | `cwd`, git branch, commit, repo URL | Yes (local) |
| `codex exec --json` | Input, cached input, output, reasoning | No | Implied | No | No | `thread_id`; whatever the caller knows | Yes (local) |
| Codex OTel | Token counts (names **Unverified**) | Yes | Implied | **Unverified** | No | `otel.span_attributes` on spans only | Yes (local export) |
| OpenAI Usage / Costs API | Input (incl. cached), cached, cache write 30m/12h, output; no reasoning field | Yes | No | No | Billed, daily | Project or API key per project | Most likely no (**Unverified**) |

---

## 8. Most promising path

**Synthesis.**

### 8.1 Measured usage per ticket

1. **Factory runs: keep the `result` message.** It is already parsed. Write one durable record per run, keyed by issue number: `modelUsage` (all token kinds per model, including 5m/1h writes and thinking where present), `total_cost_usd` as an estimate, `num_turns`, `subtype`, `session_id`, the run id, the branch, the Claude Code version from `init`, and the harness, model alias and effort the factory set. Read the whole tree from `modelUsage`, not `usage` [2]. Store it somewhere that outlives artifacts: a comment on the issue or a committed file. Logs are public already, so a public record adds no new exposure.
2. **Record effort explicitly.** Neither the `result` nor `ModelUsage` carries it. Either set `--effort` in the factory and record that value, or turn on OTel, whose `effort` attribute reports what was actually sent [1].
3. **Interactive human runs: OpenTelemetry with a ticket tag.** Set `OTEL_RESOURCE_ATTRIBUTES=ticket=<n>` (and perhaps `harness=claude-code`) before starting Claude Code [1]. It works on any plan and reports effort and 5m/1h cache writes. It needs a collector. A lighter fallback is a `Stop` or `SessionEnd` hook that records `session_id`, `cwd`, `transcript_path` and `effort.level` [8], with the branch name giving the ticket.
4. **Codex runs:** the rollout file already has model, effort, cwd, git branch and token counts per turn [17]. Read the last `token_count` event's `total_token_usage`. Price it from a table, since Codex reports no cost.
5. Keep tokens as the measurement and price them separately. Every dollar figure from a harness is a list-price estimate [2][5], and for subscription runs it is not what was paid.

### 8.2 Run-rate spend per period

- **API-key or Console usage:** use the Usage and Cost Analytics API (or the legacy Cost API) for billed spend per day, grouped by `model`, `api_key_id` or `workspace_id` [10][11]. Give the team its own key or workspace to separate its spend. These cannot reach a single ticket.
- **OpenAI API keys:** the Costs API per day, grouped by `project_id` or `api_key_id` [20].
- **Subscriptions (as the factory uses):** none of the Admin APIs see Pro or Max usage [12]. The real spend per period is the flat plan fee plus any usage credits [5]. For a token-based run-rate, sum the per-ticket records from 8.1 by period, or the OTel metrics.

### 8.3 Gaps

- Effort is not in the `result` message or `ModelUsage`; only OTel and some hooks report it.
- `total_cost_usd` and `costUSD` are client-side estimates from a bundled price table [2].
- `result.usage` leaves out subagents; `modelUsage` does not [2].
- A crashed run may report zeros [2]; the per-step fallback cannot recover output tokens.
- Transcript and rollout formats are internal and change between versions [4].
- The Admin APIs do not cover individual subscriptions and carry no ticket tag.
- Codex's `--json` events carry no model, effort or cache-write count.
- Factory logs vanish after 14 days (at most 90) [24][27].

---

## Sources

All web sources accessed 2026-12-03.

1. Claude Code Docs, "Monitoring" (OpenTelemetry). https://code.claude.com/docs/en/monitoring-usage
2. Claude Code Docs, Agent SDK, "Track cost and usage". https://code.claude.com/docs/en/agent-sdk/cost-tracking
3. Claude Code Docs, "Run Claude Code programmatically". https://code.claude.com/docs/en/headless
4. Claude Code Docs, "Manage sessions". https://code.claude.com/docs/en/sessions
5. Claude Code Docs, "Manage costs effectively". https://code.claude.com/docs/en/costs
6. Claude Code Docs, "Model configuration" (effort, aliases). https://code.claude.com/docs/en/model-config
7. Claude Code Docs, Agent SDK, "TypeScript reference" (`ModelUsage`, `SDKSystemMessage`). https://code.claude.com/docs/en/agent-sdk/typescript
8. Claude Code Docs, "Hooks reference". https://code.claude.com/docs/en/hooks
9. Claude Platform Docs, "Usage and Cost API". https://platform.claude.com/docs/en/manage-claude/usage-cost-api
10. Claude Platform API reference, "Get Messages Usage Report". https://platform.claude.com/docs/en/api/beta/organization/usage_report/retrieve_messages
11. Claude Platform API reference, "Get Token Usage By Dimension" (Usage and Cost Analytics API). https://platform.claude.com/docs/en/api/beta/organization/analytics/usage/list
12. Claude Platform Docs, "Claude Code Analytics API". https://platform.claude.com/docs/en/manage-claude/claude-code-analytics-api
13. OpenAI Codex docs, "Non-interactive mode". https://learn.chatgpt.com/docs/non-interactive-mode
14. OpenAI Codex docs, "Advanced configuration". https://learn.chatgpt.com/docs/config-file/config-advanced
15. OpenAI Codex docs, "Configuration reference". https://learn.chatgpt.com/docs/config-file/config-reference
16. OpenAI Codex docs, "Authentication". https://learn.chatgpt.com/docs/auth
17. openai/codex source, `codex-rs/protocol/src/protocol.rs` (`TokenUsage`, `TokenUsageInfo`, `TokenCountEvent`, `SessionMeta`, `GitInfo`, `TurnContextItem`). https://github.com/openai/codex/blob/main/codex-rs/protocol/src/protocol.rs
18. openai/codex source, `codex-rs/rollout/src/lib.rs`, `rollout_file_name.rs`, `policy.rs`. https://github.com/openai/codex/tree/main/codex-rs/rollout/src
19. openai/codex issue #2288 (user report of `$CODEX_HOME/sessions/YYYY/MM/DD/`; not authoritative). https://github.com/openai/codex/issues/2288
20. OpenAI API reference, Usage and Costs (`/v1/organization/usage/completions`, `/v1/organization/costs`). https://developers.openai.com/api/reference/resources/organization/subresources/audit_logs/subresources/usage
21. This repo, `factory/factoryBuild.ts`.
22. This repo, `factory/factorySandcastle.ts`.
23. This repo, `factory/factoryOutcome.ts`.
24. This repo, `.github/workflows/factory.yml`.
25. GitHub Docs, "Removing workflow artifacts". https://docs.github.com/en/actions/how-tos/manage-workflow-runs/remove-workflow-artifacts
26. GitHub Docs, "Managing GitHub Actions settings for a repository" (artifact and log retention). https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository
27. actions/upload-artifact, README (`retention-days`). https://github.com/actions/upload-artifact

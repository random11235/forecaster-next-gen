# Where to fetch current model prices

Research date: 2026-12-03. Scope: which public source can give the Forecaster current per-token prices for any model, split by token kind (input, output, cache write, cache read), in a form both the local server build and the single-file browser build can fetch and parse. The candidates are LiteLLM's model price file, OpenRouter's models API, models.dev, and the providers' own pricing pages. It also asks whether subscription fees (Claude Max, ChatGPT Pro, Cursor) can be discovered, or whether the EM must type them. Ticket: #436, under map #435 "Map: Cost forecasting".

Citation convention: bracketed numbers such as [3] refer to the **Sources** list at the end. Every source was read on 2026-12-03. Sources [1], [4] and [7] are `curl` downloads and header probes I ran that day (sent with `Origin: https://example.com`). They show how the servers behaved that day, not a documented promise. Sections marked **Synthesis** are my own reasoning from the sources.

---

## Answer

- **Recommended: models.dev** (`https://models.dev/api.json`). It is the widest (326 providers, 9,812 models), MIT-licensed, updated several times a day, sends `Access-Control-Allow-Origin: *`, and uses the same four token kinds the Forecaster prices: `input`, `output`, `cache_read`, `cache_write`, in USD per million tokens. Model ids are keyed by provider, then by the provider's own model id (`anthropic` → `claude-opus-5-5`), which is the string a harness passes to the API.
- **Runner-up: LiteLLM's `model_prices_and_context_window.json`.** Same four kinds (as USD per token), 4,556 chat entries, MIT, committed to several times an hour, served from `raw.githubusercontent.com` with `Access-Control-Allow-Origin: *`. It is 5.3 MB, its keys mix bare and `provider/` prefixed ids, and only 812 chat entries carry a cache-write price.
- **OpenRouter's `/api/v1/models`** is a good cross-check but prices OpenRouter's resale (469 models, `vendor/model` slugs with dots: `anthropic/claude-opus-5.5`), and only 116 models carry a cache-write price.
- **Providers' pricing pages are not fetchable data.** They are HTML, and only OpenAI's sends a CORS header. Use them by hand to check a price, not as a feed.
- **CORS verdict for the browser build: yes.** All three data sources send `Access-Control-Allow-Origin: *` on a simple GET [1][4][7], so a page can fetch them directly with no proxy.
- **Subscription fees: not discoverable.** No source carries a monthly fee. models.dev lists subscription-backed routes (ChatGPT plan via Codex, GitHub Copilot, several "coding plan" providers) but prices their tokens at 0 and records no fee [6][7]. The EM must type subscription fees.

---

## 1. models.dev

- **What it is.** "An open-source database of AI models" [5], maintained in the `anomalyco/models.dev` repo (formerly `sst/models.dev`; GitHub redirects). The README documents `curl https://models.dev/api.json` as the API [6].
- **Coverage** [7]. 326 providers, 9,812 models. 9,381 have `cost.input` and `cost.output`; 7,420 have `cost.cache_read`; 2,431 have `cost.cache_write`. 1,017 also carry `tiers` (for example a higher price above a 272k-token context), and 823 carry `context_over_200k`.
- **Shape** [6]. "`cost.input`: Number — Cost per million input tokens (USD)", likewise `cost.output`, `cost.cache_read` ("Cost per million cached read tokens"), `cost.cache_write` ("Cost per million cached write tokens"), and optional `cost.reasoning`. Each model also has `release_date` and `last_updated`.
- **Example** [7]. `anthropic.models["claude-opus-5-5"].cost` = `{input: 4, output: 20, cache_read: 0.2, cache_write: 5}`, `last_updated` 2026-09-22. The same figures appear in LiteLLM and OpenRouter (§4).
- **Stable id** [6][7]. The top-level key is the provider id (`anthropic`, `openai`, `amazon-bedrock`, …) and each model key is that provider's API model id (`claude-opus-5-5`, `gpt-5.6`). The README says generated provider models expose `canonical_model_id` "to attribute a provider-specific model ID to its originating lab without guessing from the model name" [6]. Dated aliases appear as separate entries (`claude-opus-4-5` and `claude-opus-4-5-20251101`).
- **Freshness** [5]. The five latest commits on 2026-12-03 all landed between 01:10 and 01:11 UTC, and the repo was pushed at 04:16 UTC. The newest `last_updated` in the file was 2026-12-02 [7]. `api.json` is served with `cache-control: public, max-age=0, must-revalidate` and an `ETag` [7], so a conditional GET is cheap.
- **Licence** [5]. MIT.
- **CORS** [7]. `access-control-allow-origin: *` on both HEAD and GET. `content-type: application/json`. Size 6.7 MB. There is also `?type=` filtering (`type=decision`, `type=all`) [6].
- **Caveat.** Model ids name the provider's API id, not a harness's display name. A harness that reports "Opus 5.5" needs a mapping; one that logs the API model id (Claude Code, Codex) can match directly. **Synthesis.**

## 2. LiteLLM `model_prices_and_context_window.json`

- **Where.** `https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json` [1][2].
- **Coverage** [1]. 7,259 entries across 165 `litellm_provider` values. 4,556 are `mode: "chat"`; of those, 4,367 have both `input_cost_per_token` and `output_cost_per_token`, 2,038 have `cache_read_input_token_cost`, and 812 have `cache_creation_input_token_cost`.
- **Shape** [1]. USD **per token** (not per million). Fields include `input_cost_per_token`, `output_cost_per_token`, `cache_read_input_token_cost`, `cache_creation_input_token_cost`, plus variants such as `cache_creation_input_token_cost_above_1hr`, `*_batches`, `*_flex`, `*_priority` and `*_above_200k_tokens`. The `sample_spec` entry documents the field list.
- **Example** [1]. `claude-opus-5-5`: input 4e-06, output 2e-05, cache read 2e-07, cache creation 5e-06.
- **Stable id** [1]. Keys are the model id as LiteLLM routes it. First-party models are bare (`claude-opus-5-5`, `gpt-5.6`); others carry a provider prefix (`gemini/gemini-2.5-pro`). `anthropic/claude-opus-4-5` is **not** a key. A matcher must try both forms.
- **Freshness** [2]. The five latest commits touching the file on 2026-12-03 landed between 01:34 and 03:25 UTC. `raw.githubusercontent.com` serves it with `cache-control: max-age=300` and an `ETag` [1].
- **Licence** [3]. The repo's GitHub licence shows `NOASSERTION` because the LICENSE file is split: content under `litellm/enterprise/` has its own licence; "Content outside of the above mentioned directories … is available under the MIT license". The price file is at the repo root, so it is MIT.
- **CORS** [1]. `access-control-allow-origin: *`, but `content-type: text/plain`, so the app must `JSON.parse` the text. Size 5.3 MB.

## 3. OpenRouter `GET /api/v1/models`

- **Where.** `https://openrouter.ai/api/v1/models`, no key needed [4].
- **Coverage** [4]. 469 models. Every one has `pricing.prompt` and `pricing.completion`; 345 have `input_cache_read`, 116 `input_cache_write`, and 35 `input_cache_write_1h`. 85 carry `overrides` (for example a higher price from `min_prompt_tokens: 200000`).
- **Shape** [4]. Prices are **strings** of USD per token: `anthropic/claude-opus-5.5` → `{prompt: "0.000004", completion: "0.00002", input_cache_read: "0.0000002", input_cache_write: "0.000005", input_cache_write_1h: "0.000008"}`.
- **Stable id** [4]. `id` is a `vendor/model` slug using dots (`anthropic/claude-opus-5.5`, `openai/gpt-5.5`), and `canonical_slug` pins a dated version (`anthropic/claude-4.5-opus-20251124`). Neither equals the provider's API id (`claude-opus-5-5`), so matching a harness's model name needs normalising. `:batch` variants are separate ids.
- **What the price means. Synthesis.** These are the prices OpenRouter charges for routing through it. For first-party models in the sample they matched the provider's list price (§4), but nothing promises that for every model.
- **Freshness** [4]. Live: `cache-control: public, max-age=120, stale-while-revalidate=3600`. Each model has a `created` Unix time but no price-updated date.
- **Licence / terms** [8]. The API is free and unauthenticated, but it is OpenRouter's service, not open data under a licence. Its Terms of Service, searched for clauses on scraping or automated access, had none that addressed the models list. **Unverified** whether redistribution of the prices is allowed; reading them for in-app forecasting is plainly what the open endpoint is for.
- **CORS** [4]. `access-control-allow-origin: *`, `content-type: application/json`, 0.9 MB.

## 4. Providers' own pricing pages

Probed with `Origin: https://example.com` [7]:

| Page | Final URL | Content | `Access-Control-Allow-Origin` |
|---|---|---|---|
| Anthropic | `platform.claude.com/docs/en/about-claude/pricing` (redirected from `docs.claude.com`) | HTML | none |
| OpenAI | `developers.openai.com/api/docs/pricing` (redirected from `platform.openai.com/docs/pricing`) | HTML | `*` |
| Google Gemini | `aistudio.google.com/docs/pricing` (redirected from `ai.google.dev`) | HTML | none |

- They are the owners' truth but are HTML meant for people. Parsing them would break whenever the page layout changes, and two of three block a browser page by CORS. The model-list APIs (for example `api.anthropic.com/v1/models`) need an API key (401 without) and do not return prices [7].
- **Synthesis.** Use them by hand to spot-check, and as the "as-of" source an EM cites when they override a price.

**Cross-check** [1][4][7]. For `claude-opus-5-5` all three data sources agreed: input $4, output $20, cache read $0.20, cache write $5 per million tokens. For `gpt-5.5`, all three agreed on $5 / $30 / $0.50 (no cache-write price; OpenAI caches implicitly), and OpenRouter and models.dev both carried the over-272k-token tier.

## 5. Subscription fees

- **No source carries a subscription fee.** [1][4][7]
- models.dev models subscription access as providers: `openai-codex` ("OpenAI Codex (ChatGPT plan)"), `openai-chatgpt`, `google-ai-plan` (experimental v2 API), and in `api.json` `github-copilot` plus many "coding plan" / "token plan" providers (Alibaba, Zhipu, Kimi, MiniMax, Tencent, Volcengine…) [6][7]. Their models are priced at 0 per token, and provider objects have only `id`, `name`, `env`, `npm`, `api`, `doc`: no fee field [7].
- LiteLLM has no subscription entries [1]. OpenRouter is pay-per-token only [4].
- **Synthesis.** Claude Max, ChatGPT Pro and Cursor fees must be typed by the EM (seat count × monthly fee). models.dev's zero-priced plan providers do tell the app that a route is subscription-backed, which could prompt the EM for the fee.

## 6. Implications for the Forecaster (Synthesis)

- Fetch models.dev `api.json` from both builds; store the response with its fetch time as the price list's as-of date (the file has no single published-at date; per-model `last_updated` is the nearest thing).
- Fall back to LiteLLM when a model is missing from models.dev, converting per-token to per-million.
- Keep EM overrides on top of either, and require a typed fee for any subscription route.
- 6.7 MB is large for a page; fetch once and cache, and send `If-None-Match` with the stored `ETag`.

---

## Sources

1. LiteLLM price file, downloaded and probed with `curl` on 2026-12-03: `https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json` (ETag `612ae7da…`).
2. LiteLLM commit history for the file: <https://github.com/BerriAI/litellm/commits/main/model_prices_and_context_window.json>
3. LiteLLM LICENSE: <https://github.com/BerriAI/litellm/blob/main/LICENSE>
4. OpenRouter models API, downloaded and probed with `curl` on 2026-12-03: `https://openrouter.ai/api/v1/models`. API reference: <https://openrouter.ai/docs/api-reference/models/get-models>
5. models.dev repository (licence, commits): <https://github.com/anomalyco/models.dev>
6. models.dev README (API, schema, plan providers): <https://github.com/anomalyco/models.dev/blob/dev/README.md>
7. models.dev `https://models.dev/api.json` and `https://models.dev/experimental/v2.0/api.json?include=openai-codex`, plus the providers' pricing pages and `api.anthropic.com/v1/models`, downloaded and probed with `curl` on 2026-12-03 (`api.json` ETag `d6ade7bb…`).
8. OpenRouter Terms of Service: <https://openrouter.ai/terms>

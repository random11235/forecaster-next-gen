# Benchmark usage ranges: can public coding-agent benchmarks seed "usage per ticket"?

Research date: 2026-12-03. Scope: public coding-agent benchmarks that publish tokens or cost per task, by model and effort level. The question is whether their data is current enough, and close enough to ticket-sized work, to seed default "usage per ticket" ranges for common agent setups. An agent setup is harness + model + effort. A ticket's usage is a low-high range for each token kind: input (uncached), output, cache write and cache read.

Citation convention: bracketed numbers such as [4] refer to the **Sources** list at the end. Every source was read on 2026-12-03. Where a primary source could not confirm a claim, the text says "**Unverified**". Sections marked **Synthesis** are my own reasoning, not a source's claim. Percentiles (p10/p50/p90) are my own computation over downloaded per-task data. Where I computed them, the text says so. Token counts use "k" for thousands and "M" for millions.

---

## 1. Short answer

**Short answer: partly.** Two public datasets publish per-task token counts for real harnesses, by model and effort. They are current to within a few months. One of them splits tokens into the four kinds the Forecaster needs. None of them is a perfect match for a ticket.

- **Best source: SWE-rebench leaderboard trajectories** [1][2]. CC-BY-4.0. Last modified 2026-11-16. Each run records input, cache creation (cache write), cached input (cache read), output, reasoning tokens and cost. It covers Claude Code and Codex on real GitHub issues. That is the closest thing to a ticket.
- **Second: DeepSWE trials.json** [3]. 31,617 trials, many models, effort levels low to max. One harness only (mini-swe-agent). Tasks are long-horizon, so larger than a typical ticket. The full four-way split exists only for one model.
- **Third: Terminal-Bench 4.1** [5] and **Artificial Analysis coding agents** [8]. Current (November and December 2026) and they cover many harnesses. But they publish aggregates or means, not downloadable per-task data, and the tasks are terminal chores, not tickets.

### Example ranges (p10 / p50 / p90 per task)

All values are my computation from per-run data. "Uncached input" for Claude Code is the tiny fresh-input count Anthropic reports outside the cache. "Cache write" marked * is estimated from the cost residual (see section 4.2).

| Agent setup | Source | Uncached input | Cache write | Cache read | Output | Cost (USD) |
|---|---|---|---|---|---|---|
| Claude Code + Opus 4.8, low | SWE-rebench [2] | 24 / 50 / 126 | 8k / 22k / 54k * | 186k / 572k / 2.09M | 3k / 8k / 21k | 0.23 / 0.65 / 1.93 |
| Claude Code + Opus 4.8, medium | SWE-rebench [2] | 34 / 68 / 767 | 13k / 34k / 68k * | 295k / 1.05M / 2.60M | 5k / 13k / 29k | 0.37 / 1.08 / 2.33 |
| Claude Code + Opus 4.8, high | SWE-rebench [2] | 35 / 72 / 352 | 13k / 37k / 73k * | 354k / 1.18M / 3.56M | 6k / 16k / 35k | 0.44 / 1.26 / 3.04 |
| Claude Code + Opus 4.8, xhigh | SWE-rebench [2] | 52 / 114 / 2k | 29k / 66k / 139k * | 739k / 2.43M / 7.50M | 12k / 31k / 67k | 0.89 / 2.52 / 5.91 |
| Claude Code + Fable 5, high | SWE-rebench [2] | 32 / 102 / 5k | 21k / 61k / 150k | 343k / 1.77M / 7.61M | 2k / 19k / 47k | 0.80 / 2.26 / 7.92 |
| Codex + GPT-5.6 Sol, medium | SWE-rebench [2] | 37k / 61k / 110k | not recorded | 481k / 1.28M / 3.75M | 4k / 8k / 13k | not recorded |
| Codex + GPT-5.5, medium | SWE-rebench [2] | 57k / 100k / 175k | none (no write charge) | 649k / 1.46M / 3.26M | 6k / 10k / 16k | not recorded |
| mini-swe-agent + GPT-6 Astra, medium | DeepSWE [3] | 48 / 78 / 1k | 41k / 74k / 161k | 304k / 704k / 1.7M | 14k / 19k / 29k | 1.69 / 2.62 / 5.07 |
| mini-swe-agent + GPT-6 Astra, high | DeepSWE [3] | 54 / 81 / 1k | 56k / 93k / 189k | 489k / 913k / 2.2M | 19k / 25k / 35k | 2.30 / 3.46 / 5.99 |

DeepSWE reference bands for Anthropic and OpenAI models (larger tasks, input not split by kind). Input total includes cached tokens.

| Agent setup | Input total | Output | Cost (USD) |
|---|---|---|---|
| mini-swe-agent + Opus 5, medium | 778k / 2.2M / 7.6M | 22k / 33k / 55k | 1.32 / 2.48 / 5.89 |
| mini-swe-agent + Opus 5, high | 2.1M / 5.2M / 14.2M | 41k / 60k / 95k | 2.74 / 4.97 / 10.23 |
| mini-swe-agent + Sonnet 5, high | 5.6M / 13.8M / 36.5M | 53k / 78k / 132k | 2.93 / 5.83 / 13.59 |
| mini-swe-agent + GPT-5.6 Sol, medium | 529k / 1.1M / 2.9M | 14k / 18k / 24k | 0.99 / 1.55 / 2.99 |
| mini-swe-agent + GPT-5.6 Sol, high | 956k / 2.0M / 5.4M | 21k / 28k / 36k | 1.88 / 2.98 / 5.79 |

### Caveats

- **Task size.** SWE-rebench issues are single-issue bug fixes or small features. Median Claude Code wall time is 2 to 8 minutes. DeepSWE tasks have about 5.5 times more solution code than SWE-bench Pro [3]. A real ticket can sit on either side.
- **No human in the loop.** Every benchmark run is one autonomous attempt. Real tickets add clarifying turns, review rounds and reruns. Each of these re-reads the context.
- **Different token semantics.** Anthropic reports uncached input, cache write and cache read as separate fields. OpenAI's input count includes cached tokens, so uncached = input − cached. OpenAI output includes reasoning tokens. SWE-rebench warns: "Token counter semantics are provider- and harness-specific" [2].
- **Missing cache writes.** The Opus 4.8 subset of SWE-rebench has no cache-creation count. I estimated it from cost. Codex runs have no cost and no cache write.
- **Cost bases differ from list prices.** SWE-rebench priced Fable 5 at Opus-tier rates ($5 / $6.25 / $0.50 / $25 per MTok), not Fable list prices ($10 / $12.50 / $1 / $50) [9]. Recompute dollars from tokens; do not reuse a leaderboard's cost.
- **Tokenizer.** Anthropic says the tokenizer from Opus 4.7 onward produces about 30% more tokens for the same text [9]. Token ranges do not carry across that boundary.
- **Shelf life.** Model versions change every few months. The newest SWE-rebench Claude Code runs use Fable 5 and Opus 4.8. No public per-task data was found yet for Opus 5.5, Sonnet 5.5, GPT-6.1 or GPT-6.2 in Claude Code or Codex.

---

## 2. Comparison of sources

| Source | Last updated | Reports | Split by kind | Per task or aggregate | Harnesses | Models and effort | Task type vs a ticket | Cadence | Licence |
|---|---|---|---|---|---|---|---|---|---|
| SWE-rebench leaderboard [1] and trajectories [2] | Leaderboard news 2026-07-01; dataset 2026-11-16 | Tokens and USD | Yes: input, cache creation, cached input, output, reasoning | Per task (download); per-problem means on the site | Claude Code, Codex, a common scaffold | Opus 4.7, 4.8 (low to xhigh), Fable 5 high, Opus 5, Sonnet 5, GPT-5.5 (medium, xhigh), GPT-5.6 Sol medium | Fresh GitHub issues. Closest to a ticket | New task window every 1 to 2 months | CC-BY-4.0 |
| DeepSWE [3][4] | Page v1.1, 2026-09-22; runs to 2026-09-01 | Tokens and USD | Full split only for GPT-6 Astra; others give input total, cache, output | Per task (download) | mini-swe-agent only | Opus 5, Sonnet 5, GPT-5.5, GPT-5.6 Sol, GPT-6 Astra and more; low to max | Long-horizon tasks, larger than most tickets | Versioned releases (v1.1) | Tasks Apache-2.0; leaderboard data has no stated licence |
| Terminal-Bench 4.1 [5] | Latest entry 2026-11-18 | Tokens and USD | Input total, cached input, output. No cache write | Aggregate per entry (330 trials) | Claude Code, Codex, Copilot, Antigravity, mini-swe-agent and others | Opus 5 (low to max), Opus 5.5, Sonnet 5, GPT-6 Astra, GPT-6.2 Sol and more | Terminal and sysadmin tasks. Not ticket-like | Rolling submissions | None seen |
| Artificial Analysis coding agents [8] | Embedded data materialised 2026-12-03 | Tokens and USD | Input, cache, output. No cache write | Mean per task plus p05 to p95 for cost and total tokens | Claude Code, Codex, Copilot CLI, Devin CLI, OpenCode and others | Many; effort shown in the label (for example "GPT-6.2 Sol (Medium)") | FrontierCode-AA 2.0, Terminal-Bench 4.1, SWE-Atlas-QnA | Rolling | No download or licence seen |
| SWE-bench Verified bash-only [6] | Newest entry 2026-02-26 | USD and API calls | No tokens | Per task | mini-SWE-agent | Claude 4.5/4.6 Opus, 4.5 Sonnet, GPT 5.2 | Small fixes in 12 Python repos | Stalled | **Unverified** for the data |
| OpenHands Index [7] | Repo pushed 2026-07-08; HF 2026-06-30 | USD per instance | No tokens per task | Per task | OpenHands, plus ACP Claude Code and Codex | Opus 4.5 to 4.8, Fable 5, GPT-5.2 to 5.5 and others | SWE-bench Verified and four other suites | Irregular | HF dataset Apache-2.0; repo none stated |
| Aider polyglot [10] | 2025-11-20 | USD per run; some token totals | No | Aggregate | Aider | Old models | Exercism exercises. Not tickets | Stalled | n/a |
| SWE-bench Pro [11], Epoch AI Hub [12], METR [13] | Various | No per-task tokens or cost | n/a | n/a | n/a | n/a | n/a | n/a | n/a |

---

## 3. Source details

### 3.1 SWE-rebench (Nebius)

**Leaderboard** [1]. It covers tasks created from 2025-01-01 to 2026-07-01. The default view is the window 15/05/2026 to 01/07/2026: 111 problems from 65 repositories. The newest news entry is dated 2026-07-01. The table shows, per problem: resolved rate, cost, total tokens and the share of cached tokens. Cost and token columns were added on 2025-09-04. Cached tokens were added on 2025-12-05. The methodology text says "Token consumption varies by more than 30×" across models.

Rows in the current window:

| Row | Resolved | Cost per problem | Tokens per problem | Cached |
|---|---|---|---|---|
| Claude Opus 5 [high] | 63.4% | $3.47 | 4.32M | 95.7% |
| Sonnet 5 [high] | n/a | $1.43 | 4.65M | 96.4% |
| Claude Code (Fable 5, --effort=high) | 60.4% | $3.39 | 3.34M | 93.4% |
| GPT-5.6 Sol [medium] | 62.3% | $0.85 | 605k | 84.7% |
| Codex (GPT-5.6 Sol, medium) | 58.0% | $1.59 | 2.07M | 94.6% |

**Trajectories dataset** [2]. This is `nebius/SWE-rebench-leaderboard-trajectories` on Hugging Face. CC-BY-4.0. Last modified 2026-11-16. 27,348 trajectories in parquet. Each row has `usage.tokens` with `input`, `cache_creation`, `cached_input`, `output`, `reasoning` and `total`. It also has `cost_usd`, steps and wall time. The card says: "Token counter semantics are provider- and harness-specific."

Two subsets matter here:

- **python_spring2026.** 110 Python tasks created March to May 2026. Claude Code CLI 2.1.160 with Opus 4.8 at low, medium, high and xhigh, two runs per task. Codex 0.98.0 with GPT-5.5 medium. `cache_creation` is empty for these Claude Code runs.
- **multilingual_2026_07.** 111 tasks in Go, Java, Python, Rust and TypeScript, run in July 2026. Claude Code with Fable 5 at high, with recorded cache writes. Codex with GPT-5.6 Sol at medium.

Per-run percentiles (my computation, non-errored runs):

| Setup | Uncached input | Cache write | Cache read | Output | Cost | Resolved |
|---|---|---|---|---|---|---|
| Claude Code + Opus 4.8 low | 24 / 50 / 126 | 8k / 22k / 54k * | 186k / 572k / 2.09M | 3k / 8k / 21k | $0.23 / 0.65 / 1.93 | 54% |
| Claude Code + Opus 4.8 medium | 34 / 68 / 767 | 13k / 34k / 68k * | 295k / 1.05M / 2.60M | 5k / 13k / 29k | $0.37 / 1.08 / 2.33 | 56% |
| Claude Code + Opus 4.8 high | 35 / 72 / 352 | 13k / 37k / 73k * | 354k / 1.18M / 3.56M | 6k / 16k / 35k | $0.44 / 1.26 / 3.04 | 59% |
| Claude Code + Opus 4.8 xhigh | 52 / 114 / 2k | 29k / 66k / 139k * | 739k / 2.43M / 7.50M | 12k / 31k / 67k | $0.89 / 2.52 / 5.91 | 63% |
| Claude Code + Opus 4.7 (no effort flag) | n/a | 18k / 42k / 91k * | 171k / 930k / 4.23M | 6k / 15k / 35k | $0.42 / 1.17 / 3.56 | n/a |
| Claude Code + Fable 5 high | 32 / 102 / 5k | 21k / 61k / 150k | 343k / 1.77M / 7.61M | 2k / 19k / 47k | $0.80 / 2.26 / 7.92 | 60% |
| Codex + GPT-5.6 Sol medium | 37k / 61k / 110k | not recorded | 481k / 1.28M / 3.75M | 4k / 8k / 13k | not recorded | 58% |
| Codex + GPT-5.5 medium | 57k / 100k / 175k | n/a | 649k / 1.46M / 3.26M | 6k / 10k / 16k | not recorded | 60% |

\* Estimated from the cost residual. See section 4.2.

Median steps: 136 for Opus 4.8 high and 40 for Fable 5 high. Median wall time for Opus 4.8 runs is 2 to 8 minutes.

The common "swelike" scaffold rows record input including cached, with no cache-write split. Uncached here means input − cached input:

| Setup | Uncached input | Cache read | Output |
|---|---|---|---|
| Opus 5 | 35k / 83k / 167k | (total 650k / 2.96M / 9.76M) | 11k / 26k / 58k |
| Sonnet 5 | 39k / 79k / 165k | 895k / 2.92M / 10.63M | 10k / 22k / 57k |
| GPT-5.6 Sol medium | 27k / 57k / 138k | 157k / 412k / 1.05M | 4k / 7k / 12k |
| GPT-5.5 medium | 37k / 77k / 142k | 144k / 456k / 1.23M | 4k / 8k / 12k |
| GPT-5.5 xhigh | 66k / 133k / 226k | 446k / 1.63M / 4.09M | 10k / 18k / 29k |

The Opus 5 rows in the Python swelike subset record a cost of 0. Use their tokens, not their cost.

### 3.2 DeepSWE (Datacurve)

The leaderboard is at [3]. Page version v1.1, dated 2026-09-22. The data file is `artifacts/v1.1/trials.json` (51 MB). It holds "Every DeepSWE rollout ... after fairness filtering": 31,617 trials. Every trial uses mini-swe-agent. Runs started between 2026-06-12 and 2026-09-01.

Fields per trial: `n_input_tokens`, `n_uncached_input_tokens`, `n_cache_tokens`, `n_cache_read_tokens`, `n_cache_write_tokens`, `n_output_tokens`, `n_reasoning_tokens`, `cost_usd`, `n_agent_steps` and durations. A `cost_basis` field states the prices used. The split by kind is filled only for GPT-6 Astra. Other models give input total, cache tokens and output.

Tasks: 113 tasks from 91 repositories in five languages. The site calls them "long-horizon". Their reference solutions are about 5.5 times larger than SWE-bench Pro's. The task repository `datacurve-ai/deep-swe` is Apache-2.0 [4], last pushed 2026-08-26. It holds tasks only. No licence is stated for the leaderboard data.

Percentiles per trial (my computation, non-errored):

| Setup | Input total | Non-cached input | Output | Cost | Steps p50 |
|---|---|---|---|---|---|
| Opus 5 low | 280k / 872k / 3.1M | n/a | 12k / 18k / 31k | $0.68 / 1.22 / 2.80 | n/a |
| Opus 5 medium | 778k / 2.2M / 7.6M | 59k / 93k / 149k | 22k / 33k / 55k | $1.32 / 2.48 / 5.89 | n/a |
| Opus 5 high | 2.1M / 5.2M / 14.2M | 92k / 138k / 213k | 41k / 60k / 95k | $2.74 / 4.97 / 10.23 | 64 |
| Opus 5 xhigh | 3.9M / 8.9M / 21.8M | n/a | 62k / 87k / 123k | $4.52 / 7.93 / 15.35 | n/a |
| Opus 5 max | 6.3M / 12.2M / 27.2M | n/a | 85k / 113k / 156k | $6.31 / 10.50 / 18.86 | n/a |
| Sonnet 5 medium | 2.7M / 7.1M / 17.9M | n/a | 34k / 50k / 84k | $1.66 / 3.36 / 7.11 | n/a |
| Sonnet 5 high | 5.6M / 13.8M / 36.5M | 112k / 173k / 283k | 53k / 78k / 132k | $2.93 / 5.83 / 13.59 | n/a |
| Sonnet 5 max | 30.7M / 62.5M / 119.4M | n/a | 152k / 204k / 282k | $12.87 / 23.25 / 42.15 | n/a |
| GPT-5.5 medium | 886k / 2.0M / 4.8M | 82k / 161k / 426k | 15k / 19k / 26k | $1.41 / 2.44 / 4.53 | n/a |
| GPT-5.5 high | 1.7M / 3.9M / 8.5M | 216k / 380k / 638k | 24k / 30k / 39k | $2.75 / 4.59 / 8.27 | n/a |
| GPT-5.6 Sol medium | 529k / 1.1M / 2.9M | 61k / 105k / 210k | 14k / 18k / 24k | $0.99 / 1.55 / 2.99 | n/a |
| GPT-5.6 Sol high | 956k / 2.0M / 5.4M | 137k / 256k / 447k | 21k / 28k / 36k | $1.88 / 2.98 / 5.79 | n/a |

Pass rates: Opus 5 high 73%, Sonnet 5 high 48%, GPT-5.6 Sol medium 61%.

For GPT-6 Astra the full split is in the short-answer table (section 1).

Non-cached input for Anthropic models here is input total minus cache tokens. It mixes fresh input and cache writes, because DeepSWE does not split them for those models.

### 3.3 Terminal-Bench 4.1

The leaderboard is at [5]. The newest entry is dated 2026-11-18. Each entry embeds aggregate metrics over its trials (330 per entry): `total_tokens`, `output_tokens`, `cached_input_tokens`, a field named `uncached_input_tokens` and `total_cost_usd`.

The field named `uncached_input_tokens` is in fact all input, including cached: `total_tokens` equals it plus output. There is no cache-write count. I saw no download link and no licence.

Means per trial (my division of totals by trial count):

| Setup | Input total | Non-cached input | Output | Cost |
|---|---|---|---|---|
| Claude Code + Opus 5 low | 8.2M | 237k | 72k | $7.25 |
| Claude Code + Opus 5 medium | 11.0M | 283k | 101k | $9.67 |
| Claude Code + Opus 5 high | 16.5M | 398k | 144k | $14.13 |
| Claude Code + Opus 5 xhigh | 20.7M | 626k | 179k | $18.44 |
| Claude Code + Opus 5 max | 19.6M | 573k | 200k | $18.09 |
| Claude Code + Opus 5.5 max | 24.1M | 744k | 269k | $14.30 |
| Claude Code + Sonnet 5 max | 65.0M | n/a | 353k | $29.10 |
| Codex + GPT-6 Astra medium | 3.15M | 113k | 33k | $5.80 |
| Codex + GPT-6 Astra high | 3.62M | n/a | 42k | $6.88 |
| Codex + GPT-6.2 Sol max | 3.24M | n/a | 49k | $1.06 |
| Codex + GPT-5.6 Sol max | 13.3M | n/a | 71k | $7.70 |

These tasks are terminal and sysadmin chores. They use much more context than SWE-rebench issues. They are useful for comparing harnesses, not for sizing tickets.

### 3.4 Artificial Analysis coding agents

The page is at [8]. It shows "Average pay-per-token API cost per task (USD)" and "Average input, cache, and output tokens per task". The embedded page data holds, per agent setup: mean cost, wall time, steps, input tokens, output tokens, cache tokens, cache hit rate and total tokens. It also holds p05, p25, p50, p75 and p95 for cost and total tokens. The data was materialised on 2026-12-03. The suites are FrontierCode-AA 2.0 (132 tasks), Terminal-Bench 4.1 (66 tasks) and SWE-Atlas-QnA-AA (124 tasks).

Examples (mean per task; p05 / p50 / p95 cost):

| Setup | Input (incl. cache) | Cache hit | Output | Cost mean | Cost p05 / p50 / p95 |
|---|---|---|---|---|---|
| Codex + GPT-6.2 Sol (Medium) | 2.27M | 94% | 14k | $0.57 | $0.17 / 0.44 / 1.18 |
| Codex + GPT-6.2 Sol (Xhigh) | 3.24M | 94% | 26k | $0.90 | $0.29 / 0.79 / 1.86 |
| Codex + GPT-6.2 Astra (Medium) | 1.01M | 92% | 7k | $1.20 | $0.34 / 0.93 / 2.74 |
| Codex + GPT-6.2 Astra (High) | 2.25M | 94% | 15k | $2.37 | $0.64 / 2.14 / 5.15 |
| Codex + GPT-6 Astra (Max) | 3.43M | 93% | 44k | $7.63 | $1.88 / 5.79 / 13.57 |

The page lists Claude Code with several models. I could not tie the Anthropic-model rows in the embedded data to their labels with confidence. Claude Code + Anthropic-model figures from this source are **Unverified**. There is no cache-write split and no download. No licence was seen. Methodology says costs come from provider token counts and cache hit rates [8].

### 3.5 SWE-bench Verified, bash-only

The leaderboard data is the JSON embedded in swebench.com [6]. The repository was last committed 2026-09-01, but the newest bash-only entries are dated 2026-02-26. `per_instance_details` holds only `api_calls`, `cost` and `resolved`. There are no tokens.

Instance cost, p10 / p50 / p90 (my computation): Claude 4.5 Opus high $0.29 / 0.57 / 1.43 (76.8% resolved, 29 calls median). Claude 4.6 Opus $0.16 / 0.31 / 1.36. GPT 5.2 high $0.15 / 0.35 / 0.94. Claude 4.5 Sonnet high $0.31 / 0.57 / 1.07. These models are about a year old.

### 3.6 OpenHands Index

Results are in the GitHub repository `OpenHands/openhands-index-results` [7], last pushed 2026-07-08, with no licence stated. A Hugging Face mirror `OpenHands/openhands-index` is Apache-2.0, last modified 2026-06-30. Per-instance files hold only `cost` and `resolved`. Model metadata states the prices used (for Opus 4.8: $5 input, $25 output, $0.50 cache read, $6.25 cache write). Results exist for OpenHands v1.18.1 and for Claude Code and Codex run through ACP.

OpenHands + Opus 4.8 on SWE-bench Verified, cost p10 / p50 / p90 (my computation, 500 instances): $0.17 / 0.39 / 1.75. The ACP Codex GPT-5.5 file records cost 0 for every instance, so it is unusable for cost. No tokens per task.

### 3.7 Aider polyglot

The leaderboard [10] was last updated 2025-11-20. Its newest run is from 2025-10-03. It reports cost per full run and, for some entries, prompt and completion tokens. Tasks are Exercism exercises. Stale and not ticket-like.

### 3.8 Sources without per-task usage

- **SWE-bench Pro** (Scale) [11]: resolve rates only. No cost or tokens. Uses the SWE-Agent scaffold.
- **Epoch AI Benchmarking Hub** [12]: "Updated Dec. 3, 2026". CSV download, CC-BY. The CSV has no tokens or cost per task. Its log viewer shows token counts per sample, but not as a dataset.
- **METR** [13]: time-horizon reports. The 2026-11-20 update discusses cost against task length. I found no per-task token table. **Unverified** whether METR publishes one.
- **LiveSWEBench**: not checked.

### 3.9 Pricing used for conversions

Anthropic [9], per MTok (input / 5-minute cache write / cache read / output):

| Model | Input | 5m write | Read | Output |
|---|---|---|---|---|
| Opus 5, 4.8, 4.7 | $5 | $6.25 | $0.50 | $25 |
| Fable 5 | $10 | $12.50 | $1 | $50 |
| Sonnet 5 | $2 | $2.50 | $0.20 | $10 |

Multipliers on most models: 5-minute write 1.25x input, 1-hour write 2x, read 0.1x [9].

OpenAI [14], per MTok (input / cached input / output): GPT-5.5 $5 / $0.50 / $30. GPT-5.6 Sol $5 / $0.50 / $30, with a 30-minute cache write listed at $6.25. GPT-6 Astra $10 / $1 / $50, with a 30-minute write at $12.50. The page does not explain when the write charge applies. **Unverified.**

---

## 4. Synthesis: how the Forecaster could seed defaults

**Synthesis.** This section is my reasoning from the data above.

### 4.1 Which source

- Seed defaults from **SWE-rebench trajectories** [2]. It is the only source with all of: per-task data, a download, an open licence, the real Claude Code and Codex harnesses, effort levels, and ticket-like tasks.
- Use the **p25 to p75** band as the default "typical ticket" range, and keep p10 and p90 as the outer range. The p90 is three to six times the p50 for cache read. A single low-high pair loses that tail.
- Use **DeepSWE** [3] as a "large ticket" band. Its medians sit roughly two to four times above SWE-rebench for the same model. It also covers Opus 5, Sonnet 5 and the max effort level, which SWE-rebench lacks in Claude Code.
- Use **Terminal-Bench** [5] and **Artificial Analysis** [8] only to scale a harness or model that SWE-rebench lacks. For example: the ratio of Codex + GPT-6.2 Sol to Codex + GPT-5.6 Sol on Artificial Analysis, applied to the SWE-rebench Codex + GPT-5.6 Sol band.
- For a setup no source covers, fall back to the nearest model in the same harness and effort, and flag the range as borrowed.

### 4.2 Splitting into the four token kinds

- **Anthropic in Claude Code.** Map the fields directly: `input` to uncached input, `cache_creation` to cache write, `cached_input` to cache read, `output` to output.
- **Where cache write is missing** (Opus 4.8 and 4.7 subsets), back it out of cost. Cache write = (cost − input × p_in − read × p_read − output × p_out) / p_write. I checked this on the Fable 5 runs, which record cache writes. With the Opus-tier prices that SWE-rebench used, the median ratio of estimate to recorded value was 1.003. The p90 overshoots: 377k estimated against 150k recorded. Some runs likely include 1-hour writes (2x) or extra calls. So trust the estimate at the median, not in the tail.
- **A cheaper rule of thumb:** cache write is about 3% of cache read for Claude Code at p50 (Opus 4.8, 37k against 1.18M at high; Fable 5 is about 3.5%). Use 3 to 5%.
- **OpenAI in Codex.** Uncached input = input − cached input. Cache read = cached input. Output already includes reasoning. Set cache write to 0 for GPT-5.5 and older, which have no write charge. For GPT-5.6 and GPT-6 models the price page lists a write price, but no Codex run records it. Leave cache write as **Unverified**. If needed, set it equal to uncached input as an upper bound.
- **From dollars only** (sources with cost but no tokens): do not split. There is not enough information to split one number into four. Use those sources only to check a token-based band's dollar total.
- Always recompute dollars from tokens with current list prices. Leaderboard costs use their own bases (section 1, caveats).

### 4.3 Refreshing

- SWE-rebench publishes a new task window every one to two months, and the dataset was updated in November 2026. Check it **monthly**. Reseed when a new subset adds a Claude Code or Codex model.
- Re-check prices on every reseed. Prices and cache multipliers change with new models (Opus 5.5 reads at 0.05x, for example [9]).
- Reseed on any tokenizer change. Ranges do not carry across one.
- Mark each default with its source subset and date, so a user can see how old it is.
- **Synthesis:** benchmark ranges are a prior, not a forecast. Once a team has its own ticket history, its observed usage should replace these defaults.

---

## Sources

1. SWE-rebench leaderboard, Nebius. https://swe-rebench.com
2. SWE-rebench leaderboard trajectories, Hugging Face dataset `nebius/SWE-rebench-leaderboard-trajectories` (CC-BY-4.0, last modified 2026-11-16). https://huggingface.co/datasets/nebius/SWE-rebench-leaderboard-trajectories
3. DeepSWE leaderboard v1.1, Datacurve, and its data file. https://deepswe.datacurve.ai and https://deepswe.datacurve.ai/artifacts/v1.1/trials.json
4. DeepSWE task repository (Apache-2.0). https://github.com/datacurve-ai/deep-swe
5. Terminal-Bench leaderboard. https://www.tbench.ai/leaderboard
6. SWE-bench leaderboards, embedded `leaderboard-data` JSON. https://www.swebench.com
7. OpenHands Index results. https://github.com/OpenHands/openhands-index-results and https://huggingface.co/datasets/OpenHands/openhands-index
8. Artificial Analysis, coding agents. https://artificialanalysis.ai/agents/coding-agents
9. Anthropic, pricing. https://platform.claude.com/docs/en/about-claude/pricing
10. Aider LLM leaderboards. https://aider.chat/docs/leaderboards/
11. Scale, SWE-bench Pro public leaderboard. https://labs.scale.com/leaderboard/swe_bench_pro_public
12. Epoch AI Benchmarking Hub. https://epoch.ai/benchmarks
13. METR, Q4 2026 capability update. https://metr.org/blog/2026-11-20-q4-2026-capability-update/
14. OpenAI, API pricing. https://developers.openai.com/api/docs/pricing

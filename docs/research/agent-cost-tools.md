# Who else records coding agents' token usage, costs it per ticket, or compares plans

Research date: 2026-12-19 to 2026-12-21. Scope: tools that record AI coding agents' token usage and cost, then summarise it, keep its history, attribute it to tickets, or compare what it would cost on other models or price plans. They are compared with the coster, `cost/` ([`cost.md`](../design/cost.md)). This note does not cover tools that forecast dates; for those see [competitor-analysis.md](competitor-analysis.md).

Citation convention: bracketed numbers such as [3] refer to the **Sources** list at the end. Each claim is tagged with how it was checked:

- **[R]** read in the tool's own README or docs, or in Anthropic's docs, on the research date.
- **[S]** taken from a web search's summary of the page, or from a secondary source such as a blog or a vendor's comparison. Not read at source: treat it as **unverified**.
- **[O]** observed on this machine.

Sections marked **Synthesis** are my reasoning from the evidence, not claims made by any source.

---

## How tools were found

1. Six web searches: Claude Code cost-tracking tools and ccusage alternatives; per-issue cost attribution; Claude Code's OpenTelemetry metrics; per-ticket attribution in Jira and GitHub; plan-versus-API comparisons; and repricing usage history across models.
2. Two more searches on the engineering-intelligence platforms (Jellyfish, LinearB, Swarmia, DX) and on "is Max worth it" calculators.
3. The READMEs of the four closest tools, read through the GitHub API, with their stars and last push.
4. Anthropic's prompt caching page, for cache-write prices.

The searches were US-only web searches. Tools that are known only on Reddit, Discord or a vendor's marketplace may be missing.

---

## Summary

- **Recording and summarising usage is a crowded space.** Local tools such as ccusage and codeburn read agents' logs, and Claude Code's OpenTelemetry metrics feed ready-made Grafana dashboards. A tool that only records, summarises and keeps history would duplicate them.
- **Cost per ticket is wanted but poorly served.** claude-cost-trail guesses tickets from one developer's logs. AgentMeter covers CI runs only. Commercial platforms stop at pull requests, teams or initiatives.
- **Comparing models and plans on your own history is solved for one developer.** codeburn compares models on the same kind of work. llm-usage-metrics compares API-priced usage with a plan's fee. Neither does it per milestone or across a team.
- **Nothing found forecasts the cost of the remaining work.**
- **Forecaster prices every cache write at the 5-minute rate,** but Claude Code writes much of its cache with a 1-hour TTL, which costs more. See [Findings that bear on Forecaster](#findings-that-bear-on-forecaster).

---

## Local tools that read agents' logs

These read the session logs on one developer's machine (for Claude Code, `~/.claude/projects/*.jsonl`) and report tokens and estimated cost.

- **ccusage** [1]: the best known. Daily, monthly and per-session reports for Claude Code. [S] Its own docs say its costs are estimates that may not match billing. [S] One write-up found its price table still held Fable 5's old cache-read price of $1.00 per million, not Fable 5.1's $0.25, which raised one developer's 38 days from $3,657 to $5,308 [14].
- **Smaller alternatives** [2][3][4]: ccost (Go), cc-token-usage (Rust, with a trend view) and ccusage-rs. [S] All local and offline.
- **Claude Code Usage Monitor** [5]: [S] real-time burn rate and how much of a plan's 5-hour and weekly windows is left.
- **codeburn** [6] and **llm-usage-metrics** [7] cover many agents and compare models and plans; see [Comparing models and plans](#comparing-models-and-plans-on-your-own-history).

**Limits** (Synthesis): each covers one developer, with no team totals. History lasts only as long as the logs, which Claude Code deletes after 30 days by default (`cleanupPeriodDays`). Costs are at API list prices.

---

## Claude Code's OpenTelemetry metrics

- [S] Claude Code exports `claude_code.token.usage` (by model and token type) and `claude_code.cost.usage` once telemetry is turned on with `CLAUDE_CODE_ENABLE_TELEMETRY=1` [8].
- [S] Grafana has a ready-made dashboard (25255) and a Grafana Cloud integration [9][10]. AWS describes the same with CloudWatch [11].
- [S] The cost metric is worked out on the client from token counts and published prices, so it is an estimate too.

**Synthesis:** this already gives a team history and trends in a database. It names no ticket, so attributing it needs the session matched to a ticket afterwards, as LangWatch does for pull requests.

---

## Cost per ticket

| Tool | What it attributes to | How it finds the ticket | Checked | State |
|---|---|---|---|---|
| claude-cost-trail [12] | Jira, GitHub and Linear issues, PRs, repos, Confluence pages. Parents include their children | Guesses from local logs: issue keys in MCP calls, links, `gh … --repo`. Shows the same spend under four attribution models, because they disagree | [R] | One developer, 0 stars, last push 2026-10-12. Claude Code only, at API list prices |
| AgentMeter [13] | The issue or PR that triggered a GitHub Actions agent run | Exact: the trigger names it. Posts a summary comment on the issue or PR | [R] | 3 stars, last push 2026-10-28. CI runs only. Reports tokens, not dollars: "Seat plans, subscriptions, and negotiated rates make list-price cost estimates wrong for most teams, so we don't show them." |
| LangWatch [15] | Pull requests | Claude Code's OpenTelemetry export, joined to GitHub | [S] | Commercial |
| Dash0 [16] | Merged pull requests | Its GitHub integration links a PR to its sessions | [S] | Commercial |
| peiris/token-cost [17] | Tasks in a session, not tracker tickets | A Stop hook | [S] | Claude Code plugin |
| Jellyfish, LinearB, Swarmia, DX [18][19] | Teams, tools, models, initiatives (Jellyfish through Jira and Linear); LinearB PRs by label | Billing APIs or OpenTelemetry | [S] | Commercial. The comparisons found say none attributes cost to a single ticket. They are written by competitors, so this is unverified |
| claude-skills #447 [20], claude-code-config #134 [21] | Issues | — | [S] | Proposals, not tools |

**Synthesis:** the attribution is either a guess (claude-cost-trail), limited to CI (AgentMeter), or coarser than a ticket. None found rolls cost up through the tracker's own epics and milestones for a whole team, as usage records on tickets do.

---

## Comparing models and plans on your own history

- **codeburn** [6], [R], about 12,000 stars, pushed 2026-12-19:
  - Reads 37 agents' logs, with the whole history by tool, model, project and task (what the agent was doing, such as coding or debugging).
  - `codeburn compare` puts two models side by side on your own history: one-shot rate, retry rate, cost per call and per edit, cache hit rate. Its cohorts mode compares only the same kind of work, with median and P90 cost per edit turn.
  - `codeburn optimize` recommends a cheaper model where its one-shot rate held up.
  - `codeburn plan set claude-max` tracks how much of a subscription is used and whether the month is on pace to run past it.
  - Per developer. No tickets.
- **llm-usage-metrics** [7], [R], 39 stars, pushed 2026-12-16:
  - Reads 17 agents' logs, on this machine and others over ssh, into one SQLite history.
  - `llm-usage value --plan claude-max-5x` compares API-priced usage with a plan's price. `llm-usage compare` compares periods. It also correlates usage with local git activity.
- **Calculators** [22][23][24]: [S] plan-versus-API maths on figures typed in, or synthetic sessions. None reads real usage.
- **Measured comparisons:**
  - [R] One Max 20x seat over 30 days: 33.28B tokens, 96.4% of them cache reads, $26,187 at Opus 5 list prices against a $200 fee [25]. The page carries no publication date.
  - [R] A solo contractor on Max 20x over 38 days: $3,203 at list prices with cache writes at the 5-minute rate, $3,657 at the 1-hour rate, and $5,308 as ccusage reported it [14]. Published September 2026.

**Synthesis:** for one developer, "is a plan worth it?" and "is a cheaper model good enough?" are answered from real logs. Neither tool prices one piece of work, such as a milestone, on several setups and plans at once.

---

## Findings that bear on Forecaster

1. **Cache writes are priced at the 5-minute rate, but Claude Code writes more than half its cache at the 1-hour rate.**
   - [R] Anthropic bills 5-minute cache writes at 1.25 times the input price and 1-hour cache writes at 2 times [26].
   - [R] models.dev gives one `cache_write` price, which `cost/modelsDev.ts` reads for every cache write. For Claude Opus 5.5 it is $5 per million against $4 input, the 5-minute rate.
   - [R] The recorder can't tell them apart. Claude Code's `modelUsage` sums both into `cacheCreationInputTokens` ([`cost-usage-records.md`](../design/cost-usage-records.md#usage-records)).
   - [O] In this machine's transcripts (69,227 responses, usage fields only), 1-hour writes were 55.4% of 284.4M cache-write tokens. [S] One developer reports 80% to 98% [14].
   - **So:** at 55% the effective cache-write rate for Opus 5.5 is about $6.66 per million, not $5, so cache writes are under-priced by about a quarter. On issue #500's run (213,400 cache-write tokens, about $2.76 in all), that is about $0.35, or 13% of the run's cost. The transcripts give the split per response (`cache_creation.ephemeral_5m_input_tokens` and `ephemeral_1h_input_tokens`), so the planned recording hook ([spec #489](https://github.com/random11235/forecaster-next-gen/issues/489)) could record the two kinds apart.
2. **Storing tokens, not dollars, is what others have converged on.** AgentMeter dropped dollars for the same reason. ccusage's stale price table shows the cost of fixing prices at write time.
3. **Other tools' logs could feed the coster** (Synthesis). codeburn and llm-usage-metrics already normalise 17 to 37 agents' logs. Reading their output, or Claude Code's OpenTelemetry metrics, could replace writing a recorder for each harness. That would answer the coster's "Claude Code only" limit.
4. **The open niche is the coster's own** (Synthesis): cost per ticket from records on the tickets, rolled up through the tracker's epics and milestones, priced on every setup and plan at once, and forecast as a range for the work left.

---

## Sources

Read or searched on 2026-12-19, except [26], read on 2026-12-21.

1. ccusage. https://npmjs.com/package/ccusage
2. ccost. https://pkg.go.dev/github.com/zulerne/ccost
3. cc-token-usage. https://docs.rs/crate/cc-token-usage/1.2.1
4. ccusage-rs. https://docs.rs/crate/ccusage-rs/0.2.1/source/README.md
5. How to track Claude Code usage in 2026 (DEV Community). https://dev.to/pederaa/how-to-track-claude-code-usage-in-2026-built-in-commands-ccusage-and-desktop-dashboards-compared-1kk1
6. codeburn. https://github.com/getagentseal/codeburn
7. llm-usage-metrics. https://github.com/ayagmar/llm-usage-metrics
8. Claude Code: monitoring usage. https://docs.anthropic.com/en/docs/claude-code/monitoring-usage
9. Grafana dashboard 25255, Claude Code Metrics (Prometheus). https://grafana.com/grafana/dashboards/25255-claude-code-metrics-prometheus/
10. Grafana Cloud Claude Code integration. https://grafana.com/docs/grafana-cloud/monitor-infrastructure/integrations/integration-reference/integration-claude-code/
11. Analyzing Claude Code usage with CloudWatch and OpenTelemetry (AWS). https://aws.amazon.com/blogs/mt/analyzing-claude-code-usage-with-cloudwatch-and-opentelemetry/
12. claude-cost-trail. https://github.com/cameroniharris/claude-cost-trail
13. AgentMeter action. https://github.com/AgentMeter/agentmeter-action
14. I pay $200 a month for Claude. Here is what it would cost at API prices (TEN INVENT, September 2026). https://teninvent.ai/en/blog/claude-max-vs-api-what-200-dollars-really-buys
15. Track Claude Code usage and spend across your company (LangWatch). https://langwatch.ai/blog/track-claude-code-usage-and-spend-across-your-company
16. Dash0: track cost. https://www.dash0.com/docs/dash0/darkplane/insights/track-cost
17. peiris/token-cost. https://github.com/peiris/token-cost
18. LinearB alternatives: what each ties AI spend to (Navigara). https://navigara.com/blog/linearb-ai-cost-alternatives
19. Jellyfish alternatives and pricing in 2026 (Quesma). https://quesma.com/blog/jellyfish-alternatives/
20. tehw0lf/claude-skills #447. https://github.com/tehw0lf/claude-skills/issues/447
21. JoeCotellese/claude-code-config #134. https://github.com/JoeCotellese/claude-code-config/issues/134
22. ByteCosts agent cost simulator. https://bytecosts.com/tools/agent-cost-simulator/
23. tokendiet-mcp. https://glama.ai/mcp/servers/z121245017-ai/tokendiet-mcp/tools/simulate_agent_session_cost
24. Claude cost calculator (gradually.ai). https://www.gradually.ai/en/claude-cost-calculator/
25. What $200 of Claude Max actually buys (ml0x). https://ml0x.com/research/claude-max-vs-api-cost.html
26. Prompt caching (Claude API docs). https://platform.claude.com/docs/en/build-with-claude/prompt-caching

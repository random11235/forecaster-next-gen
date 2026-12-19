# Staged token-usage costing extension

On 2026-12-19 Ralph opened a discussion (no code changes, no issues) about a private plug-in repo that would extend Forecaster's costing in stages:

1. Accurate costing of local token usage on the current plan, from history, with trends from the Monte Carlo simulations.
2. The same for the provider's other plans (e.g. other Anthropic plans).
3. Other providers (e.g. Grok, OpenAI).
4. A team's computers: aggregated usage with history, trends and cross-provider costing.
5. Possibly many teams.

Privacy matters most to him: usage metadata is still PII and needs real effort to secure. He also wants good, accessible visualisations and accuracy.

He asked how hard it is (answer first), the next steps, and whether there are significant competitors.

## Codebase findings (2026-12-19)

Source: codebase subagent report, 2026-12-19, with key claims spot-checked. Every claim below is as of `random11235/forecaster-next-gen@1ee44649`.

- Costing was optional and sat in `src/cost/`. It was reached only through the types-only port `src/forecast/costingPort.ts`, which only `src/app/costing.ts` opened. `FORECASTER_COST=off` and `buildWeb --no-cost` switched it off.
- Cost was a Monte Carlo distribution drawn per kept engine trial (`src/cost/lib/costForecast.ts`), not a point figure. The engine forecast a finish date and had no spend-over-time series, so trends would be new.
- Plans (`src/cost/lib/plans.ts`) were only metered or subscription (seats × fee). Tiers, caps and limits were out of v1 scope (`docs/design/architecture-v1-assumptions.md`). Costs were in USD only.
- Prices came from models.dev for every provider. The harnesses were `claudeCode` and `codex`.
- The only recording was `scripts/recordUsage.ts`, which turned a headless `claude -p` result into a tracker comment. The hook, transcripts and outbox were specced in `docs/specs/489-recording-usage.md` and ADRs 0009–0014 but not built. A `grep outbox|SessionEnd` over `src` and `scripts` found nothing.
- There was no notion of work stage or phase. Usage was attributed per ticket through the branch name (ADR 0010) and spread over finished leaves (ADR 0012).
- There was no runtime plugin mechanism and no published package. `package.json` was `private` and `UNLICENSED`, with no `exports`. `LICENSE` reserved all rights, though the repo was public (ADR 0005).
- The CSP allowed only hashed inline scripts and styles, with `connect-src 'self'` (`src/app/contentSecurity.ts`). Plugin UI would therefore have to be compiled in.
- Multi-team support was deferred (`docs/design/architecture-deferred.md`) and out of the v1 PRD. There was no server-side usage store. Multi-machine deduplication was not handled: ADR 0011 says copies from different machines are counted twice.
- Charts were hand-rolled inline SVG with `role="img"` and `aria-label`, with no charting library.

### Stage mapping (subagent's view, 2026-12-19)

| Stage | State | Natural side |
|---|---|---|
| 1 Local, current plan, trends | Extends existing; needs #489 built; trends new | Recording public; analytics private |
| 2 Alternative plans | Mostly new (plan tiers/caps) | Private |
| 3 Other providers | Prices done; recorders Claude-only | Private, or OpenTelemetry (#503) |
| 4 Team, many machines | Partly designed; aggregator new | Server-side, private |
| 5 Many teams | New; deferred in v1 | Private or platform |

The subagent's opinion was that the plugin boundary (moderate to hard) is the larger risk. It rated stages 1–3 moderate. It rated stages 4–5 hard, because a hosted PII aggregator reverses v1's stance of keeping no team data server-side.

## Competitor findings (2026-12-19)

Source: web subagent report, 2026-12-19. It drew mostly on vendor pages and READMEs and trialled none of the tools. It extends `docs/research/competitor-analysis.md` (2026-11-07), which covered delivery forecasters only.

| Competitor | Stages it covers | Ticket attribution | Forecast |
|---|---|---|---|
| ccusage (MIT) | 1, 3 | Project only | No |
| Claude-Code-Usage-Monitor (MIT) | 1, plan presets | No | Quota hours (P90) |
| Tally, Teamtally, Toard (self-hosted, tiny) | 1, 3, 4 | Project only | No |
| Anthropic analytics and Claude Code Analytics API | 4 (Anthropic only) | No | No |
| Vantage | 3, 4, 5 | Spend ÷ tickets | Unclear |
| Jellyfish AI Impact | 3, 4, 5 | PR, work category | Run-rate (method unclear) |
| Faros AI | 3, 4, 5 | PR, ticket, initiative | Chart (method unclear) |
| LinearB, DX | 3, 4, 5 | PR, or spend ÷ PRs | No |
| Tempo Workforce Intelligence | 3, 4, 5 | Ticket and epic | No |
| devagent (open source, unshipped) | 1 planned | Issue (planned) | Monte Carlo token budget (planned, issue #941) |

The subagent's verdict:
- Stages 1 and 3 were crowded with free MIT tools.
- Stage 2, a probabilistic answer to "which plan?", was thin.
- Stages 4 and 5 were crowded by enterprise SaaS.
- No one it found paired a Monte Carlo delivery forecast with a probabilistic cost of the remaining work.

The risks it named:
- Faros or Jellyfish could add Monte Carlo cost forecasting.
- Anthropic could add plan advice.

## EA synthesis (2026-12-19)

This is not a decision. The call is Ralph's.

- **Difficulty.**
  - Stage 1 is moderate. It is mostly finishing spec #489, plus a new spend-over-time series.
  - Stages 2 and 3 are moderate.
  - Stages 4 and 5 are hard. They need a hosted store of PII-grade usage metadata, which v1 deliberately avoids.
  - The private-repo boundary adds a moderate-to-hard cost to every stage. As of `@1ee44649`, Forecaster had no runtime plugin mechanism or published contract.
- **Differentiation.** It comes from pairing the delivery forecast with the cost of the remaining work, plus probabilistic plan comparison and local-first privacy. Stage 1 alone won't set it apart.
- **Open questions for Ralph.**
  - Which pieces must be private (commercial), and which can stay in the public core?
  - Is stage 4 self-hosted or a hosted service?
  - Does a "stage" also mean a work stage (spec, implement, review)? No competitor attributes cost that way.

Related: [index](index.md).

On 2026-12-19 the EA looked at ccusage as a dependency for recording and charts: see [ccusage](ccusage.md).

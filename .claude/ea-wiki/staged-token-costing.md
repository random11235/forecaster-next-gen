# Staged token-usage costing extension

On 2026-12-19, Ralph opened a discussion (no code changes, no issues) about extending Forecaster's costing feature with a private plug-in repo, staged as:

1. Accurate costing of token usage on the local computer for the current plan, from history, with trends from the built-in Monte Carlo simulations.
2. The same for the provider's alternative plans (e.g. other Anthropic plans).
3. Other providers (e.g. Grok, OpenAI).
4. Multiple computers in a team: aggregated usage with history, trends and cross-provider costing.
5. Possibly multiple teams.

Requirements he named: good, accessible visualisations; accuracy; and above all privacy. Usage metadata is still PII and needs real effort to secure.

He asked: how hard is it (answer first), what the next steps are, and whether there are significant competitors.

## Codebase findings (2026-12-19)

Source: codebase subagent report, 2026-12-19; key claims spot-checked. All claims as of `random11235/forecaster-next-gen@1ee44649`.

- Costing is optional and sits in `src/cost/`, reached only through the types-only port `src/forecast/costingPort.ts`, opened only by `src/app/costing.ts`. `FORECASTER_COST=off` and `buildWeb --no-cost` switch it off.
- Cost is a Monte Carlo distribution drawn per kept engine trial (`src/cost/lib/costForecast.ts`), not a point figure. The engine forecasts a finish date; it has no spend-over-time series, so "trends" would be new.
- Plans (`src/cost/lib/plans.ts`) are only metered or subscription (seats × fee). Tiers, caps and limits are out of v1 scope (`docs/design/architecture-v1-assumptions.md`). USD only.
- Prices come from models.dev for every provider; harnesses are `claudeCode` and `codex`.
- Recording today is only `scripts/recordUsage.ts` (headless `claude -p` result → tracker comment). The hook, transcripts and outbox are specced in `docs/specs/489-recording-usage.md` and ADRs 0009–0014 but not built; `grep outbox|SessionEnd` over `src`/`scripts` found nothing.
- No notion of work stage or phase exists; attribution is per ticket via branch name (ADR 0010), spread over finished leaves (ADR 0012).
- No runtime plugin mechanism, no published package: `package.json` is `private`, `UNLICENSED`, no `exports`. `LICENSE` is all rights reserved, though the repo is public (ADR 0005).
- CSP allows only hashed inline scripts and styles, `connect-src 'self'` (`src/app/contentSecurity.ts`), so plugin UI must be compiled in.
- Multi-team is deferred (`docs/design/architecture-deferred.md`) and out of the v1 PRD; no server-side usage store exists; multi-machine dedup is not handled (ADR 0011 says machine copies double-count).
- Charts are hand-rolled inline SVG with `role="img"` and `aria-label`; no charting library.

### Stage mapping (subagent's view, 2026-12-19)

| Stage | State | Natural side |
|---|---|---|
| 1 Local, current plan, trends | Extends existing; needs #489 built; trends new | Recording public; analytics private |
| 2 Alternative plans | Mostly new (plan tiers/caps) | Private |
| 3 Other providers | Prices done; recorders Claude-only | Private, or OpenTelemetry (#503) |
| 4 Team, many machines | Partly designed; aggregator new | Server-side, private |
| 5 Many teams | New; deferred in v1 | Private or platform |

Subagent's opinion: the plugin boundary (moderate to hard) is the larger risk; stages 1–3 moderate; 4–5 hard because a hosted PII aggregator reverses v1's no-server-side-team-data stance.

## Competitor findings

Pending (2026-12-19).

Related: [index](index.md).

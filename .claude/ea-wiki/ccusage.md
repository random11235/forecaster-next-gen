# ccusage as a dependency for recording

On 2026-12-19 Ralph asked whether Forecaster could use [ccusage](https://github.com/ccusage/ccusage) to simplify recording and the token-usage charts. A subagent read ccusage 20.1.3 (npm, MIT, released 2026-12-09) at `ccusage/ccusage@6186c0a7`, without installing it.

## Verdict (2026-12-19)

The subagent found that ccusage can't serve as a dependency, but works well as a reference and test oracle.

- Since v20 (May 2026) ccusage has been a Rust binary behind a 7 KB npm launcher. It has no JS library API. v17 exported `./data-loader` and `./calculate-cost`, and v20 exports nothing.
- Its Claude adapter never reads `gitBranch`, `cwd` or `effort`, so it can't find the ticket the way [ADR 0010](../../docs/adr/0010-a-turn-finds-its-ticket-from-what-is-on-disk.md) needs. Its session JSON has totals only, nothing per response.
- It skips malformed lines, where [ADR 0009](../../docs/adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md) holds them.
- It dedupes on message id plus `requestId` but keeps the copy with the most tokens. [ADR 0011](../../docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md) takes the last line's tokens.
- It has no charts, only tables and JSON.
- By default it sends a daily usage ping (`docs/guide/telemetry.md`), and `--offline` or `DO_NOT_TRACK=1` turns that off. A 5.8 MB auto-updating native binary can't meet [ADR 0014](../../docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md)'s rule that the hook reads only usage fields from a sha256-checked script.
- It reads 20 agents, including Claude Code, Codex, Gemini, Copilot, Grok and OpenCode. Its adapter rules are a useful map for [#470](https://github.com/random11235/forecaster-next-gen/issues/470) and stage 3 of [staged-token-costing](staged-token-costing.md).

The subagent recommended citing its adapter README beside Forecaster's reading rules, taking its edge cases as fixtures, and cross-checking per-session totals against `ccusage claude session --json --offline` by hand in the PR.

## Possible gaps in the recording ADRs (2026-12-19)

The subagent took these from ccusage's README and issues. None has been checked against the transcripts in `docs/research/claude-code-recording-hook.md` yet.

- `/btw` side-question files replay parent responses with the same message id and a new `requestId` (ccusage #913). Deduping on `requestId` alone would count them twice. This bears on ADR 0011.
- Advisor usage sits in `message.usage.iterations` under its own model, and after auto-compact Claude Code copies a response with zeroed top-level counts. Both bear on ADR 0009.
- Agent SDK forks mark copied entries with `forkedFrom.sessionId`.
- Pricing may need fast-mode `speed` and the split between 1-hour and 5-minute cache writes.

These feed the breakdown of [#489](https://github.com/random11235/forecaster-next-gen/issues/489).

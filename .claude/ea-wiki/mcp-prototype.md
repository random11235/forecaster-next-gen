# An MCP server for an EM's questions, prototyped

A record, started on 2026-12-24, of the prototype for [#623](https://github.com/random11235/forecaster-next-gen/issues/623): whether an MCP server would answer an EM's questions better than more screens. Related: [forecast-page-look](forecast-page-look.md), [factory-coverage-parks](factory-coverage-parks.md), [index](index.md).

## Sources

- [#623](https://github.com/random11235/forecaster-next-gen/issues/623), "Prototype: would an MCP server answer an EM's questions better than more screens?".
- The EA's conversation with Ralph on 2026-12-24.
- The subagent's results, posted on 2026-12-24: [the results comment](https://github.com/random11235/forecaster-next-gen/issues/623#issuecomment-8019767340). Every figure under "The prototype" and "What it found" below is that subagent's, as of 2026-12-24.
- The branch `prototype/623-mcp-server`, at `random11235/forecaster-next-gen@70c37e30` on 2026-12-24.

## What Ralph asked (2026-12-24)

- On 2026-12-24 Ralph asked how hard the MCP server was and what the prototype bought. He then asked about security, and then said to start the prototype locally.

## The EA's answers (2026-12-24)

- The server was cheap to build. The open question was the quality of the answers, which was what the prototype would test.
- The mitigations the EA gave for security:
  - read-only;
  - stdio, so no network listener;
  - figures only, with no free text from the tracker;
  - no token;
  - opt-in.
- The residue the EA named: the figures reach the client's model provider, and the client may hold other tools.

## The prototype (2026-12-24)

- A subagent built it on 2026-12-24 on the branch `prototype/623-mcp-server`. The branch was pushed with no PR, and its worktree was left at `.claude/worktrees/prototype-623-mcp-server`.
- It used demo data only.
- It wrote the stdio protocol by hand, because no MCP SDK was installed on that date.
- It exposed two tools.
- The test: 12 questions, 11 committed before building and one follow-up after. Each ran in a fresh `claude -p` session holding only the two tools, on two models, `claude-fable-5-2` and `claude-haiku-5-5`. Answers were marked against direct `simulateCase` runs.

## What it found (2026-12-24)

| Of 12 answers | `claude-fable-5-2` | `claude-haiku-5-5` |
| --- | --- | --- |
| Right against direct `simulateCase` runs | 12 | 12 |
| Kept the confidence level | 12 | 12 |
| Kept the warnings | 12 | 5 |

- Haiku garbled or lost the start-date warning in 7 answers. The demo's fixed day of 17 Nov, set against the client's real date, made it worse.
- Both models went round the thin-data refusal: refused three typed counts, each ran a 5–7 range unasked.
- The app, on 2026-12-24, answered 9 of the 12 questions, one of them partly, and two not at all. Five of the six what-ifs needed the saved inputs overwritten.
- The gains over screens that the subagent recorded:
  - comparing without saving;
  - searching for the cut;
  - turning "two of six people" into 67%.

## The recommendation (2026-12-24)

- Offer both the server and the screens, and build a `whatIf` way in to `forecast/` first, which a screen would need too.
- The estimate was four or five tickets, two of them in `forecast/`. As of 2026-12-24, on the subagent's reading of the code:
  - `submit` saved, and could re-read the tracker with the token.
  - `milestoneForecastView` always logged to the forecast ledger, so working the forecast out needed splitting from logging it.
- The rest of the estimate: a read-only storage open, a `src/mcp/` module, the README and an ADR.

## Friction recorded on 2026-12-24

- The `prototype` skill had only a logic branch and a UI branch.
- The hooks ran Prettier and the full suite on prototype files.
- On the real date, the demo fixture forecast beyond the horizon.

## Left open on 2026-12-24

- Ralph had not decided on the recommendation when this was written on 2026-12-24.
- [#623](https://github.com/random11235/forecaster-next-gen/issues/623) stayed open that day, labelled `enhancement`, `ready-for-human` and `in-progress`.
- The worktree at `.claude/worktrees/prototype-623-mcp-server` was still in place when this was written.

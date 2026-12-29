# An MCP server for an EM's questions, prototyped

A record, started on 2026-12-24, of the prototype for [#623](https://github.com/random11235/forecaster-next-gen/issues/623): whether an MCP server would answer an EM's questions better than more screens. Related: [forecast-page-look](forecast-page-look.md), [factory-coverage-parks](factory-coverage-parks.md), [clean-worktrees](clean-worktrees.md), [waiting-on-ralph](waiting-on-ralph.md), [index](index.md).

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

- A subagent built it on 2026-12-24 on the branch `prototype/623-mcp-server`. The branch was pushed with no PR, and its worktree was left at `.claude/worktrees/prototype-623-mcp-server`. (Superseded on 2026-12-29: the EA removed the worktree and kept the branch. See "The worktree removed, and what stayed open" below.)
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

- Ralph had not decided on the recommendation when this was written on 2026-12-24. (Superseded later on 2026-12-24: he said to write the spec for the what-if way in, and it was published as [#666](https://github.com/random11235/forecaster-next-gen/issues/666). See "The what-if way in specced (2026-12-24)" below.)
- [#623](https://github.com/random11235/forecaster-next-gen/issues/623) stayed open that day, labelled `enhancement`, `ready-for-human` and `in-progress`.
- The worktree at `.claude/worktrees/prototype-623-mcp-server` was still in place when this was written. (Superseded on 2026-12-29: the EA removed it. See "The worktree removed, and what stayed open" below.)

## The what-if way in specced (2026-12-24)

### What Ralph asked

- Later on 2026-12-24 Ralph asked three things:
  - What an MCP server costs to run. The EA's answer: nothing for the server; the cost was the client's model tokens, which the EA estimated and did not measure.
  - What its non-functional limits are.
  - What the what-if entry point was, and why it came next.
- He then said to write its spec with the `to-spec` skill and to review it.

### The draft and its review

- A subagent drafted the spec on 2026-12-24. An independent reviewer then ran three rounds on it under `docs/agents/review.md`:

| Round | High | Medium | Low |
| --- | --- | --- | --- |
| 1 | 1 | 5 | 7 |
| 2 | 0 | 2 | 2 |
| 3 | none unconditional | | |

- The reviewer read code and ran none.
- The high finding: free text from the tracker reached the result, as the pick names of comparable work in `PaceSaid.fellBack`.

### The eight decisions Ralph confirmed

On 2026-12-24 Ralph confirmed:

1. Seam B only: the team's handle through `forecastingForTest`, plus a write-refusing storage and a count of token reads.
2. It goes ahead though scenarios are a v1 non-goal, as an internal way in with no screen.
3. A supplied pace range, where the counted pace was refused, forecasts with an assumed-range warning.
4. Start date and cadence are excluded.
5. It is not costed.
6. An empty change set is allowed.
7. It is stricter than the forms.
8. Warnings and refusals come back as named kinds. He accepted the refactor this needs of the note-building code the screens share.

### Published as #666

- The EA published the spec on 2026-12-24 as [#666](https://github.com/random11235/forecaster-next-gen/issues/666), labelled `enhancement` only.
- The `to-spec` skill says to label a spec `ready-for-agent`. The EA withheld that label, because it starts the factory and no tickets existed.
- The spec suggested five tickets:
  1. A three-step split, with no change in behaviour.
  2. Notes built as kinds, with the screens' sentences unchanged.
  3. `whatIf` for tickets remaining, with the side-effect proofs. After 1 and 2.
  4. Pace. After 3.
  5. Growth and capacity. After 3.
- `to-tickets` had not been run when this section was written on 2026-12-24.

### Open after the spec (2026-12-24)

- "What-if" and the too-few-periods rule lacked glossary entries.
- A tokenless MCP server would need a handle opened on saved reads alone.

## The worktree removed, and what stayed open (2026-12-29)

- On 2026-12-29 the EA removed the worktree `.claude/worktrees/prototype-623-mcp-server`, under [clean-worktrees](clean-worktrees.md). It was clean, and the branch `prototype/623-mcp-server` equalled `origin`'s at `random11235/forecaster-next-gen@70c37e30`. The branch was kept, locally and on `origin`.
- [#623](https://github.com/random11235/forecaster-next-gen/issues/623) was still open and labelled `in-progress` on 2026-12-29, as it had been since 2026-12-24, with work on it stopped.
- Spec [#666](https://github.com/random11235/forecaster-next-gen/issues/666) was not yet ticketed on 2026-12-29: `to-tickets` had not been run, and the issue carried `enhancement` only. The EA left it without a triage label that day, since a spec's label starts its chain.
- The EA put both to Ralph on 2026-12-29, among nine items. He had decided neither when this was written. See [waiting-on-ralph](waiting-on-ralph.md).

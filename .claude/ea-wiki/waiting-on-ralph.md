# What was waiting on Ralph

A record, started on 2026-12-29, of what the EA found when a session opened after days away, and of the decisions it put to Ralph in one list. Related: [static-mutants-run](static-mutants-run.md), [factory-coverage-parks](factory-coverage-parks.md), [factory-mutation-tickets](factory-mutation-tickets.md), [factory-review](factory-review.md), [forecast-page-look](forecast-page-look.md), [mcp-prototype](mcp-prototype.md), [browser-check-flake](browser-check-flake.md), [skills-lock-rollback](skills-lock-rollback.md), [retros](retros.md), [index](index.md).

## Sources

- GitHub's state of each issue, PR and run, as read with `gh` on 2026-12-29.
- A read-only subagent's survey of 2026-12-29, as the EA put it to Ralph that day.
- The EA's session `5d0b3d65-220a-4de3-a913-3f788c0bf530` of 2026-12-29.

## What the session opened on (2026-12-29)

The session of 2026-12-29 opened four days after the last, of 2026-12-24. The EA found:

- The wiki's [PR #667](https://github.com/random11235/forecaster-next-gen/pull/667), open since 2026-12-24, green and unmerged.
- A first red scheduled run of "Mutation testing, static mutants" on `main`, [run 52100554363](https://github.com/random11235/forecaster-next-gen/actions/runs/52100554363) of 2026-12-27. See [static-mutants-run](static-mutants-run.md).
- Open issues with no triage label. The EA counted twelve. GitHub's label events, read later that day, gave fourteen: the seven labelled and the seven left under "Labels" in [factory-coverage-parks](factory-coverage-parks.md).

## The nine items put to Ralph (2026-12-29)

On 2026-12-29 a read-only subagent surveyed what was waiting on Ralph, and the EA put nine items to him:

1. **[#672](https://github.com/random11235/forecaster-next-gen/issues/672), spec tickets closed early.** The survey named the cause [factory-review](factory-review.md) had not found: the project board's built-in "Auto-close issue" workflow. It was still on that day. To decide: turn it off, and reopen the tickets it closed.
2. **Spec [#641](https://github.com/random11235/forecaster-next-gen/issues/641), the jitter check.** Its chain stood behind [#645](https://github.com/random11235/forecaster-next-gen/issues/645), still `parked` that day, though [PR #664](https://github.com/random11235/forecaster-next-gen/pull/664) had fixed the park's recorded cause on 2026-12-24. To decide: restart it.
3. **[#474](https://github.com/random11235/forecaster-next-gen/issues/474).** Still `parked` that day; the three options in [factory-mutation-tickets](factory-mutation-tickets.md) stood unchosen.
4. **[#660](https://github.com/random11235/forecaster-next-gen/issues/660) gating draft [PR #653](https://github.com/random11235/forecaster-next-gen/pull/653).** The PR conflicted with `main` that day. See [forecast-page-look](forecast-page-look.md).
5. **Spec [#666](https://github.com/random11235/forecaster-next-gen/issues/666), the what-if way in.** Not yet ticketed: `to-tickets` had not been run. See [mcp-prototype](mcp-prototype.md).
6. **[#623](https://github.com/random11235/forecaster-next-gen/issues/623).** Labelled `in-progress` since 2026-12-24, with work on it stopped.
7. **The `browser` job's flake.** The EA's offer of 2026-12-24 to diagnose it stood unanswered. See [browser-check-flake](browser-check-flake.md).
8. **The `.agents/skills` rebuild.** Undecided since 2026-12-24. See [skills-lock-rollback](skills-lock-rollback.md).
9. **[PR #667](https://github.com/random11235/forecaster-next-gen/pull/667).** Green and unmerged.

## What Ralph decided (2026-12-29)

- Item 9: Ralph merged [PR #667](https://github.com/random11235/forecaster-next-gen/pull/667) on 2026-12-29 at 04:56 UTC. He merged [PR #674](https://github.com/random11235/forecaster-next-gen/pull/674), the static-mutants fix, a minute later; it was not on the list.
- Items 1 to 8: none decided when this was written on 2026-12-29.
- Also before him and unanswered that day: the EA's call on the retro's four candidates, in [retros](retros.md).

## For the next session

- When Ralph decides an item, add the date and what he chose under "What Ralph decided", and record the detail on the item's own page.
- When a session next opens after days away, add a dated section here with what it found.

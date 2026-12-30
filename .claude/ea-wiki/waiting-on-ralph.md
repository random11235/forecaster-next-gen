# What was waiting on Ralph

A record, started on 2026-12-29, of what the EA found when a session opened after days away, and of the decisions it put to Ralph in one list. Related: [static-mutants-run](static-mutants-run.md), [factory-coverage-parks](factory-coverage-parks.md), [factory-mutation-tickets](factory-mutation-tickets.md), [factory-review](factory-review.md), [forecast-page-look](forecast-page-look.md), [mcp-prototype](mcp-prototype.md), [browser-check-flake](browser-check-flake.md), [skills-lock-rollback](skills-lock-rollback.md), [retros](retros.md), [spec-641-build](spec-641-build.md), [board-auto-close](board-auto-close.md), [handoff-2026-12-30](handoff-2026-12-30.md), [index](index.md).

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
- Items 1 to 8: none decided when this was written on 2026-12-29. (Superseded later on 2026-12-29: he decided items 1 and 2. See "What Ralph decided later (2026-12-29 and 2026-12-30)" below.)
- Also before him and unanswered that day: the EA's call on the retro's four candidates, in [retros](retros.md). (Superseded later on 2026-12-29: he said yes at 05:06 UTC, and [#675](https://github.com/random11235/forecaster-next-gen/issues/675), [#676](https://github.com/random11235/forecaster-next-gen/issues/676) and the comment on [#669](https://github.com/random11235/forecaster-next-gen/issues/669) followed. See [retros](retros.md).)

## What Ralph decided later (2026-12-29 and 2026-12-30)

- **Item 1, settled in part.** By 05:53 UTC on 2026-12-29 Ralph had turned the board's "Auto-close issue" workflow off, and he said to reopen [#628](https://github.com/random11235/forecaster-next-gen/issues/628) to [#635](https://github.com/random11235/forecaster-next-gen/issues/635). The EA reopened [#632](https://github.com/random11235/forecaster-next-gen/issues/632) to [#635](https://github.com/random11235/forecaster-next-gen/issues/635) and left [#628](https://github.com/random11235/forecaster-next-gen/issues/628) to [#631](https://github.com/random11235/forecaster-next-gen/issues/631) closed, as their work was on `main`. [#672](https://github.com/random11235/forecaster-next-gen/issues/672) was still open on 2026-12-30. See [board-auto-close](board-auto-close.md).
- **Item 2, settled.** On 2026-12-29 at 05:24 UTC Ralph said "restart spec 641". The factory built it with no park, and he merged [PR #678](https://github.com/random11235/forecaster-next-gen/pull/678) on 2026-12-30 at 01:29 UTC; version 6.4.0 was released. See [spec-641-build](spec-641-build.md).
- **Items 3 to 8, not decided** by 2026-12-30, when the session ended. Their state that day, as read with `gh`:
  - 3: [#474](https://github.com/random11235/forecaster-next-gen/issues/474) open and `parked`; [#668](https://github.com/random11235/forecaster-next-gen/issues/668) open and `ready-for-human`.
  - 4: [#660](https://github.com/random11235/forecaster-next-gen/issues/660) open and `ready-for-human`; [PR #653](https://github.com/random11235/forecaster-next-gen/pull/653) a draft, conflicting with `main`.
  - 5: [#666](https://github.com/random11235/forecaster-next-gen/issues/666) open, with no triage label and no tickets.
  - 6: [#623](https://github.com/random11235/forecaster-next-gen/issues/623) open, labelled `in-progress` and `ready-for-human`.
  - 7: the flake failed once more, on [PR #678](https://github.com/random11235/forecaster-next-gen/pull/678) on 2026-12-29, and a likely cause was inferred. No issue. See [browser-check-flake](browser-check-flake.md).
  - 8: the `.agents/skills` rebuild was not raised again in the session.
- **Not on the list**, and decided by Ralph in the same session: the second static-mutants fix, [PR #680](https://github.com/random11235/forecaster-next-gen/pull/680), merged on 2026-12-30 at 01:30 UTC with its proof running ([static-mutants-run](static-mutants-run.md)); and [#681](https://github.com/random11235/forecaster-next-gen/issues/681), the price chip, raised and put into the factory on 2026-12-30 ([spec-641-build](spec-641-build.md)).
- On 2026-12-30 Ralph said he wanted to wrap this EA agent up and start a new EA session, by the EA's account in its brief for this record. What was open at that point is in [handoff-2026-12-30](handoff-2026-12-30.md).

## What the session of 2026-12-30 put to Ralph (03:19 to 03:21 UTC)

- The next EA session began on 2026-12-30 at 03:17 UTC (log `7b9b42be-1f82-47d0-8527-2bf634e29b6c`), read every item of [handoff-2026-12-30](handoff-2026-12-30.md) again with `gh` at 03:18, and reported to Ralph at 03:19. What had moved is marked on that page.
- Ralph had sent no message in that session by 03:24 UTC on 2026-12-30. So every question below was unanswered when this was written. Where the EA gave a lean, it is the EA's and not a decision.
- From the opening message, 03:19 UTC:
  - [#686](https://github.com/random11235/forecaster-next-gen/issues/686): does the command live in `factory/` or `scripts/`?
  - [#688](https://github.com/random11235/forecaster-next-gen/issues/688): build it locally? The EA would wait for the proof run's result first.
  - [Alert 10](https://github.com/random11235/forecaster-next-gen/security/dependabot/10), `minimatch`: raise a ticket for the update? The EA leaned yes. At 03:24 UTC the alert was open and Dependabot had opened no PR for it.
  - `npm run worktree` refusing a branch that exists: raise an issue? The EA leaned yes.
  - [#672](https://github.com/random11235/forecaster-next-gen/issues/672): close it? And the empty [project 2](https://github.com/users/random11235/projects/2), with "Auto-close issue" still on.
  - The older decisions, put again: [#474](https://github.com/random11235/forecaster-next-gen/issues/474) and the gate in [#668](https://github.com/random11235/forecaster-next-gen/issues/668); [#660](https://github.com/random11235/forecaster-next-gen/issues/660)'s two decisions; `to-tickets` on [#666](https://github.com/random11235/forecaster-next-gen/issues/666); [#623](https://github.com/random11235/forecaster-next-gen/issues/623), close or relabel; the `.agents/skills` rebuild; who builds [#675](https://github.com/random11235/forecaster-next-gen/issues/675) and [#676](https://github.com/random11235/forecaster-next-gen/issues/676); and findings 2a and 2b of [PR #678](https://github.com/random11235/forecaster-next-gen/pull/678)'s review.
- After the assessment of [PR #690](https://github.com/random11235/forecaster-next-gen/pull/690), 03:19 UTC: merge it, and raise a follow-up ticket for the routine's closing step and its "follow up" wording? See "PR #690 assessed" in [retros](retros.md).
- After the park diagnosis, 03:20 UTC: raise a factory ticket so that a finished build keeps its commits when the step times out, and the park comment names the real cause? The EA leaned yes. See [factory-timeout-park](factory-timeout-park.md).
- After the retros, 03:21 UTC: raise the two issues of retro 1 and post the two comments (on [#675](https://github.com/random11235/forecaster-next-gen/issues/675) and [#672](https://github.com/random11235/forecaster-next-gen/issues/672)), and raise the docs-only pre-push skip and the 1x screenshot line as issues? See "The two retros of subagents" in [retros](retros.md).
- Not asked of Ralph: the local rebuild of [#684](https://github.com/random11235/forecaster-next-gen/issues/684), which the EA started at 03:20 UTC and told him of. See [browser-check-flake](browser-check-flake.md).

## What Ralph decided after 03:39 UTC on 2026-12-30

By the EA's account of the session, with the states read with `gh` between 07:49 and 08:27 UTC that day:

- He merged [PR #690](https://github.com/random11235/forecaster-next-gen/pull/690) and the wiki's [PR #691](https://github.com/random11235/forecaster-next-gen/pull/691) at 03:39 UTC.
- He said to raise the follow-up to [PR #690](https://github.com/random11235/forecaster-next-gen/pull/690) and the factory ticket: [#692](https://github.com/random11235/forecaster-next-gen/issues/692) and [#693](https://github.com/random11235/forecaster-next-gen/issues/693). He then said to label [#692](https://github.com/random11235/forecaster-next-gen/issues/692) `ready-for-agent`, and to build [#693](https://github.com/random11235/forecaster-next-gen/issues/693) locally after [#684](https://github.com/random11235/forecaster-next-gen/issues/684). He merged [PR #694](https://github.com/random11235/forecaster-next-gen/pull/694), the factory's build of [#692](https://github.com/random11235/forecaster-next-gen/issues/692), at 04:17 UTC. See [retros](retros.md) and [factory-timeout-park](factory-timeout-park.md).
- He asked the EA to "update to latest tixflow". The EA asked what he meant and had no answer. See [tixflow](tixflow.md).
- Every other question in the section above was unanswered when this was written, at 09:30 UTC on 2026-12-30: the items of the opening message and the candidates of the retros. [handoff-2026-12-31](handoff-2026-12-31.md) lists them with what the session added.

## For the next session

- When Ralph decides an item, add the date and what he chose under "What Ralph decided", and record the detail on the item's own page.
- When a session next opens after days away, add a dated section here with what it found.
- From 2026-12-30, start from [handoff-2026-12-30](handoff-2026-12-30.md): it lists what the session of 2026-12-29 left open, these items among them. (Superseded on 2026-12-30: start from [handoff-2026-12-31](handoff-2026-12-31.md).)

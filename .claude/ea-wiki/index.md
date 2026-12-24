# EA wiki: Forecaster

The EA keeps what it learns about this project here, as a record. Each page dates its claims. A claim about code cites its commit in `random11235/forecaster-next-gen`.

## Preferences

- [wiki-location](wiki-location.md): where the wiki lives, and why.
- [clean-worktrees](clean-worktrees.md): remove stale worktrees without asking first.
- [link-references](link-references.md): give every issue, PR or other numbered item as a link.

## Discussions

- [staged-token-costing](staged-token-costing.md): the five-stage token-usage costing extension in a private plug-in repo. It covers how hard it is, the code it touches, competitors and the EA's view (2026-12-19).
- [ccusage](ccusage.md): whether ccusage could replace Forecaster's recording or charts. The finding was no as a dependency and yes as a test oracle, plus possible gaps in ADRs 0009 and 0011 (2026-12-19).
- [usage-record-format](usage-record-format.md): a usage record format independent of tickets, a per-machine JSON Lines ledger with OTel-aligned names, checked against OpenTelemetry, Claude Code's telemetry, other agents' files, ccusage and open cost formats. Ralph accepted its five recommendations and a 12-month retention (2026-12-20).
- [forecast-page-look](forecast-page-look.md): forecast page or metrics dashboard, and how cost sits beside the date. Ralph chose a date-first page, naming the figure "agent cost", and no costing of the agent-built share yet (2026-12-22). On 2026-12-23 he chose export over an in-app dashboard, and the EA drafted spec [#627](https://github.com/random11235/forecaster-next-gen/issues/627). Later that day the factory built it as [PR #653](https://github.com/random11235/forecaster-next-gen/pull/653); the EA's assessment found a one-way migration and leaned towards merging the download half only. Ralph then said to split it, and the download half went up as [PR #656](https://github.com/random11235/forecaster-next-gen/pull/656), not merged on 2026-12-23; [PR #653](https://github.com/random11235/forecaster-next-gen/pull/653) became a draft. On 2026-12-24 a subagent fixed its duplicated row and gave the demo milestone usage; it was green, open and unmerged when that day's session ended. Later on 2026-12-24 a code review of [PR #656](https://github.com/random11235/forecaster-next-gen/pull/656) found it safe to merge, with two medium spec findings (a figure's name and the last forecast's `when`); Ralph had not decided on the merge when that was written. The same day Ralph asked for a follow-up issue for the two mediums, and the EA raised [#660](https://github.com/random11235/forecaster-next-gen/issues/660), labelled `enhancement` only.

## Recurring problems

- [ticketless-work](ticketless-work.md): work delegated on 2026-12-21 with no issue stranded on an unpushed branch, `ci/pin-actions-by-sha`, for want of the `gh` token's `workflow` scope, and went unrecorded until 2026-12-23. Later that day Ralph granted the scope and the branch went up as [PR #655](https://github.com/random11235/forecaster-next-gen/pull/655), which merged on 2026-12-24 (00:18 UTC). It covers the commit, the process gap and the lesson.
- [skills-lock-rollback](skills-lock-rollback.md): on 2026-12-24 a stale unsaved VS Code buffer overwrote `skills-lock.json` with its October copy, and the EA first took it for a skills update. It covers the cause, the lesson (check `git log -- <file>` first), the clean-up and the state of `.agents/skills`, whose rebuild Ralph had not decided.
- [browser-check-flake](browser-check-flake.md): CI's `browser` job failed on changes with no app code on 2026-12-23 ([PR #655](https://github.com/random11235/forecaster-next-gen/pull/655)) and on 2026-12-24 (`main`, after [PR #657](https://github.com/random11235/forecaster-next-gen/pull/657)). Not diagnosed; the EA's offer to diagnose it was unanswered on 2026-12-24.
- [factory-coverage-parks](factory-coverage-parks.md): on 2026-12-23 two unrelated tickets, [#645](https://github.com/random11235/forecaster-next-gen/issues/645) and [#479](https://github.com/random11235/forecaster-next-gen/issues/479), parked in the factory on the same `coverage:folders` failure (`src/app/` functions 98.13% against 98.17%), which a local run on `main` did not reproduce on 2026-12-24. It covers the sandbox cause as first inferred, spec [#641](https://github.com/random11235/forecaster-next-gen/issues/641) stuck behind it, the two tickets the factory could never build, and the 15 `ready-for-human` issues, none of which could go straight to `ready-for-agent`. Later on 2026-12-24 the EA raised [#661](https://github.com/random11235/forecaster-next-gen/issues/661) and a subagent diagnosed the failure: the factory's sandbox skipped the one test covering `cantChange`, because of who owned its `/tmp`, and did not read coverage lower. Ralph had decided nothing on 2026-12-24, and had not chosen a fix.

## Drafts

- [489-ticket-drafts](489-ticket-drafts.md): the 16 unpublished tickets for [#489](https://github.com/random11235/forecaster-next-gen/issues/489), in the layout Ralph approved on 2026-12-19, with the ccusage check, the `test/recording/` seam and release signing. Since 2026-12-20 they record usage into the ledger, with the ticket optional.
- [489-design-review](489-design-review.md): the deep-module review of #489's design, with Ralph's decisions on its five findings, on costing without tickets and on the usage record format (2026-12-20).

# Design review of #489's modules

On 2026-12-20 Ralph ran `/codebase-design` on [#489](https://github.com/random11235/forecaster-next-gen/issues/489). A subagent reviewed the spec, ADRs 0009–0014 and the [draft tickets](489-ticket-drafts.md) against `random11235/forecaster-next-gen@origin/main` as of that day.

## Findings (2026-12-20)

The subagent found that `recording/` was the right module. The spec named about ten entry points without their shapes, and the subagent proposed one interface: `openRecording` with `record`, `post`, `waiting`, `remove`, `status`, `migrate` and `setTeams`.

- **Waiting records handed to `cost/` as marked comments.** The seam is right, but the envelope lacks data. `MarkedTicket` needs the ticket's `id`, `url` and `finishedAt`, and `markedTickets` returns only tickets that already carry a marked comment. A ticket whose only records are still waiting would never be read.
- **An in-memory outbox can't test the outbox's rules.** Those are locks, write-then-rename and file versions. The subagent recommended real temp folders.
- **Posting through the connectors' `send` would break ADR 0013.** The EA confirmed that `src/connectors/remote.ts` backs off rate limits, waiting up to 60 s. The subagent recommended a separate comment-posting entry point with no backoff and an abort at the deadline.
- **The hook script can't bundle the keychain.** The EA confirmed that `src/secrets/keychainSecrets.ts` imports the native `@napi-rs/keyring` addon. Either the addon ships beside the script and the sha256 check covers it, or the check covers less than ADR 0014 says.
- **Some draft criteria test past the interface:** the counts in tickets 9 and 13, and the CI ticket rule in ticket 14.
- **The harness seam is still hypothetical,** with one reader. The subagent advised an internal seam only.

~~Ralph hadn't decided any of these as of 2026-12-20.~~ Superseded below.

## Decisions (2026-12-20)

On 2026-12-20 Ralph accepted the EA's five recommendations:

1. The costing port takes waiting records keyed by ticket ref, and the connector reads those tickets even when they carry no marked comment yet.
2. Tests use real temp folders for the outbox, and the CI step records into a temporary outbox.
3. Comment posting is a separate entry point in `connectors/`, with no backoff and an abort at the deadline.
4. The keychain addon ships beside the hook script, and the sha256 check covers both files. ADR 0014's text needs a matching amendment.
5. The counts and the CI ticket rule are tested at `test/recording/`.

The EA had a subagent fold them into the [draft tickets](489-ticket-drafts.md).

## Costing without tickets (2026-12-20)

On 2026-12-20 Ralph said: "the costing data is independent of tickets themselves, they're merely a convenient receptacle". He asked what costing without tickets would take. As of `@9716cd3c`, the design ties records to tickets in three places: [ADR 0010](../../docs/adr/0010-a-turn-finds-its-ticket-from-what-is-on-disk.md) leaves a turn with no ticket unrecorded (#489 user story 11); [ADR 0014](../../docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md) lets the hook post only as a comment on a ticket; and draft ticket 9 keys waiting records by ticket ref. The EA proposed making the ticket an optional label on a record rather than its key. ~~Ralph hasn't decided.~~ Superseded below.

On 2026-12-20 Ralph accepted the EA's recommendation: the ticket is an optional label on each usage record, not its key. The [draft tickets](489-ticket-drafts.md) were revised to match.

On 2026-12-20 Ralph asked for a usage record format that is independent of tickets. ~~Publishing the #489 tickets is parked until he picks one.~~ Superseded below. The EA's research and recommendation are in [usage-record-format](usage-record-format.md).

On 2026-12-20 Ralph chose the format: he accepted all five recommendations, and the ledger keeps 12 months by default (he first said 6, then changed it to a year). See [usage-record-format](usage-record-format.md#decisions-2026-12-20). Publishing the #489 tickets no longer waits on the format. The [draft tickets](489-ticket-drafts.md) were revised to record usage into the ledger.

## Readiness decisions (2026-12-20)

On 2026-12-20 Ralph asked whether #489 was ready to start, and answered the EA's four open points:

1. The glossary changes: "usage record" names the ledger line, and the comment a ticket carries becomes a "usage comment" (or similar). [PR #593](https://github.com/random11235/forecaster-next-gen/pull/593), as of `727208c5`, assumes the opposite, so the spec needs a follow-up.
2. CI drops usage with no ticket and its step logs only a count. The EA first argued from this repo being public ([ADR 0005](../../docs/adr/0005-public-repo-for-a-free-factory.md)); Ralph pointed out that a typical user runs the step in their own repo, often private. The reason that holds for every user: before [stage 4](staged-token-costing.md) nothing reads usage a CI job keeps, so there is no home for it. Dropped lines can't be recovered later, because the transcripts go with the runner. Revisit at stage 4.
3. Ticket 14 (CI) is blocked by ticket 11 (posting).
4. The CI step writes `forecaster.recorder: ci` on its lines and stamps it on the comments it posts, so the page can show "CI last recorded on…".

The EA applied 2 to 4 to [ticket 14's draft](489-ticket-drafts.md#14-record-ci-runs-with-one-pasted-github-actions-step). Decision 1 waits for PR #593 to merge.

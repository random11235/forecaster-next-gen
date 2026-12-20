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

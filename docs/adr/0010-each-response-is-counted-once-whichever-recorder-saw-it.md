---
status: accepted
---

# Each response is counted once, whichever recorder saw it: a headless run's own record stands for its session, and transcript readers skip a `requestId` already recorded

Four recorders can see the same Claude Code run. The command-line recorder posts a headless `claude -p` run from its `result` event, under the run id `<session id>`, and the factory records its own runs that way. The hook, the sweep of transcripts on disk and the CI step read transcripts, and each posts the turns past a session's cursor under the run id `<session id>/<uuid>` ([ADR 0008](0008-transcripts-are-read-strictly-and-held-not-guessed.md)). A `claude -p` run writes a transcript and fires SessionEnd, and its `result.session_id` is the transcript's `sessionId`, across a first run, `--resume` and `--continue` ([#495](https://github.com/random11235/forecaster-next-gen/issues/495), [its section 2](https://github.com/random11235/forecaster-next-gen/blob/research/claude-code-recording-hook/docs/research/claude-code-recording-hook.md#2-headless-claude--p)). So one run can be posted twice, under two run ids, and #451's dedupe by run id misses the pair. The research also found 2.5% of API responses copied into more than one transcript file, by `--fork-session`, `/branch` and Claude Desktop (finding 4), where a run id per session misses them too. We settle it with two rules, one where records are read and one where they are written, because every token is to be counted once, never twice and never lost.

## The rule

No code does this yet. The build implements it and writes it into [`cost-usage-records.md`](../design/cost-usage-records.md), with ADR 0008's and [ADR 0009](0009-a-turn-finds-its-ticket-from-what-is-on-disk.md)'s rules.

- **Reading: a whole-run record stands for its session.** A run id without a `/` is the command-line recorder's: a session's usage taken from Claude Code's `result` event. A run id `<session id>/<uuid>` is a transcript reader's: some of that session's turns. Where a record with run id `S` has been read, every record whose run id starts with `S/` is left out, on whichever ticket it was posted. The rest is #451's rule: a run id is counted once. This is applied to all the records read, before they're matched to agent setups, so a pair that names different efforts can't be counted once under each.
- **Writing: a response is recorded once on each machine.** The hook, the sweep and the CI step record a response once, by its `requestId`, across every session they read, not only within one file. On a machine with the app, the outbox keeps the `requestId`s it has recorded, and a turn whose `requestId` it already holds is skipped, so a fork's copied turns aren't counted again. The hook and the sweep take turns at the outbox, so two reads of one session at once don't both record a turn. The CI step keeps its own set for its job: a runner's disk is gone afterwards, so no other read sees its transcripts.
- **A response's tokens are its last line's.** A response streamed over several lines is one turn. Its tokens are those on its last line in the file when it's read, since a later line can hold more output tokens (finding 5). The cursor moves past a response only with all its lines read.
- **Headless sessions are read too.** The transcript readers don't skip `claude -p` sessions. Their records count wherever no command-line record names the same session, such as a `claude -p` run nobody piped into the recorder.
- **A session the hook missed is swept.** The sweep reads every session with turns past its cursor, not only when recording is turned on but whenever the app starts. A session whose hook never ran is recorded then: one that crashed or was killed, one run with `--bare`, one in a workspace not yet trusted, one under managed settings that block user hooks (finding 6, [section 1](https://github.com/random11235/forecaster-next-gen/blob/research/claude-code-recording-hook/docs/research/claude-code-recording-hook.md#1-sessionend-input-reasons-time-limit-coverage-network)).

| Who saw the run                                                          | Records posted                            | Counted |
| ------------------------------------------------------------------------ | ----------------------------------------- | ------- |
| `claude -p` piped into the recorder, on a machine with the hook          | `S`, and `S/…` from the hook              | `S`     |
| The factory on a runner, with a team's CI step in the same job           | `S`, and `S/…` from the CI step           | `S`     |
| A past `claude -p` run already posted, swept when recording is turned on | `S` earlier, `S/…` now                    | `S`     |
| `claude -p` with no recorder                                             | `S/…`                                     | `S/…`   |
| A session forked with `/branch` into `F`                                 | `S/…`, and `F/…` without the copied turns | both    |

## Considered Options

- **One run id rule shared by every recorder.** Not chosen: no one id names the same tokens in both. The command-line recorder sees one `result` event, which carries no `requestId`s. A transcript reader posts a session in parts, past its cursor, as ADR 0008 holds turns back. A run id for a part can't equal the id of the whole.
- **The hook skipping headless sessions**, told by `entrypoint` `sdk-cli`. Not chosen: a `claude -p` run nobody piped into the recorder would be lost. `entrypoint` is undocumented, apart from the OpenTelemetry attribute of the same values, and the SDK and `claude-code-action` give other values (`sdk-ts`, `claude-code-github-action`).
- **The command-line recorder marking its session so the transcript readers skip it.** Not chosen: the recorder reads the `result` event after Claude Code exits, and the hook runs while it exits, so the hook would read first. On a runner there's no outbox to mark.
- **Records listing the `requestId`s they count**, so every dedupe happens when records are read. Not chosen: the command-line recorder has none to list, and a long session's ids would outgrow a comment (GitHub caps one at 65,536 characters).
- **The transcript record standing for the session instead of the whole-run one.** Not chosen: the `result` event is a documented interface, the transcript isn't (ADR 0008).
- **Retiring the command-line recorder and reading transcripts everywhere.** Not chosen here: moving the factory's own recording onto transcripts is out of the spec's scope, and a GitHub-hosted runner without the CI step keeps no transcript.

## Consequences

- A record with run id `S` drops every `S/…` record, even one the command-line run didn't cover. If someone pipes a first `claude -p` run into the recorder and then resumes it without, the resume's turns are lost. The command-line recorder's records of a resumed session share the run id `S`, so only one of them counts anyway, as since #451. Whether a resumed run's `result` event counts the whole session or only that run wasn't tested (the research checked only its `session_id`). The build tests it, and if it counts only the run, a resumed headless session under-counts until the run id changes.
- When the two records name different tickets, the command-line recorder's `--ticket` wins over the branch, since its record is the one counted.
- The outbox is the memory of which responses were recorded. If it's lost, say by a reinstall that removes it, the sweep records again every session still on disk. The build keeps the outbox where reinstalling the app doesn't remove it.
- Two machines don't share an outbox. The research found copies only between files on one machine, so a response copied between machines, by someone copying `~/.claude` across, would be counted twice.
- A response read while its lines are still being written is recorded with the lines read so far. A later line with more output tokens is skipped as a response already recorded. Whether the file is complete when SessionEnd runs wasn't tested (the research's section 5).
- An interrupted turn keeps only its early counts in the transcript, and its `result` event reports none (section 1). Those tokens are lost: nothing on disk counts them.
- The sweep finds a missed session only while Claude Code keeps its transcript: 30 days by default (`cleanupPeriodDays`). A session whose hook never ran and whose app wasn't started within that time is lost.
- A response's copies in several files are counted under the ticket of the read that records it first, as ADR 0009 says. The `requestId` join is "version-specific rather than a stable contract" (finding 3). If a release stops writing `requestId`, ADR 0008 holds those turns, since it's a field read.

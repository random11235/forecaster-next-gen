# Usage accuracy: counting once, retention and CI

Part of the [usage accuracy register](usage-accuracy.md), which says how to read an entry. As of 2026-12-21.

## Counting once

### C1. A transcript copied to another machine counts twice

- **Error:** overcount.
- **When:** someone copies `~/.claude` to another machine. Two machines don't share a ledger, so each records the same responses.
- **Size:** unknown. The research found copies only between files on one machine.
- **Today:** accepted ([ADR 0011][0011]).
- **Source:** [ADR 0011][0011], Consequences.

### C2. A reused response id would be skipped

- **Error:** undercount.
- **When:** a writer skips any response whose `message.id` is already in the ledger. If two different responses ever shared an id, the second would be lost.
- **Size:** none seen. The research counted responses by `message.id` and `requestId` together.
- **Today:** accepted ([ADR 0011][0011], built by [#601][601]).
- **Source:** [ADR 0011][0011], Decision.

### C3. A fork's comment `F` may not give way

- **Error:** overcount.
- **When:** a headless fork's new turns may carry the parent's id in `requestSessionId`. Then the fork's `v1` comment `F` wouldn't give way to the transcript readers' comments, and its tokens count twice.
- **Size:** unknown. Not yet checked against a real fork.
- **Today:** accepted, raised in [#596's review][596log].
- **Source:** [#596's decision log][596log].

### C4. A headless run's comment `S` counts until its transcript is read

- **Error:** delayed, and an undercount meanwhile.
- **When:** the command-line recorder's `v1` comment `S` counts until a transcript reader posts that session, then gives way. Turns a reader holds (R1) go uncounted from then until they're read, even though `S` had them.
- **Size:** unknown.
- **Today:** accepted ([ADR 0011][0011]).
- **Source:** [ADR 0011][0011], Consequences.

## Retention and loss

### L1. The ledger keeps 12 months, by whole month files

- **Error:** lost.
- **When:** a month's file is deleted once it is past the retention, 12 months by default. A month with usage still to post is kept until each comment is posted or removed from the page. A line with no ticket, or one whose comment was removed, is lost with its month. Shortening the setting deletes the older months for good.
- **Size:** only usage with no ticket, or whose comment someone removed.
- **Today:** accepted, and built in [#607][607]. The app reads the setting, and nothing in it writes one yet.
- **Source:** [the ledger spec, Retention][retention].

### L2. Claude Code deletes transcripts after 30 days

- **Error:** lost.
- **When:** a session the hook missed (crashed or killed, run with `--bare`, in a workspace not yet trusted, or under managed settings that block user hooks) is recorded only by the sweep when the app starts. If the app isn't started within 30 days, its transcript is gone. The same holds for any held turn (R1, R4, R10).
- **Size:** unknown.
- **Today:** accepted. The sweep is planned in [#604][604].
- **Source:** [ADR 0011][0011], Decision; [ADR 0013][0013], Consequences.

### L3. A lost ledger is rebuilt only from what is still on disk

- **Error:** lost, or overcount on tickets that already had comments.
- **When:** the ledger is lost, as by a reinstall that removes it. The sweep records again every session still on disk, with the same ids. A month past the retention is never recorded again.
- **Size:** unknown.
- **Today:** accepted. The build keeps the ledger where reinstalling doesn't remove it ([ADR 0011][0011]).
- **Source:** [ADR 0011][0011], Consequences.

### L4. A machine that never runs the hook isn't counted

- **Error:** undercount.
- **When:** recording is turned on per developer and per machine. A developer who never turns it on, or a machine without the app, records nothing. A Node version manager that removes the app's Node stops the hook until the app is started and the hook installed again.
- **Size:** unknown.
- **Today:** accepted ([ADR 0014][0014]). Missed sessions are swept when the app starts.
- **Source:** [ADR 0014][0014], Consequences.

### L5. Runs that keep no transcript

- **Error:** lost, except where the command-line recorder ran.
- **When:** a run with `--no-session-persistence` writes no transcript, so no transcript reader sees it.
- **Size:** unknown.
- **Today:** accepted. Only the command-line recorder's comment `S` counts it.
- **Source:** [the research, section 2][research2].

## CI

### CI1. CI drops usage with no ticket

- **Error:** lost.
- **When:** the CI step finds a turn whose branch names no ticket. There is no ledger on a runner to keep it, so the line is dropped and only its count is logged.
- **Size:** unknown.
- **Today:** dropped, by the owner's decision of 2026-12-20, to revisit at stage 4. Built in [#609][609].
- **Source:** [the readiness decisions][decisions].

### CI2. A runner without the CI step keeps no transcript

- **Error:** wrong ticket, or undercount.
- **When:** a GitHub-hosted runner without the step keeps no transcript after its job. The factory's runs there are counted only from their `v1` comment `S`. All their subagents' usage goes to the ticket named by `--ticket`. Whether the `result` event's tokens across a `--resume` are the session's whole usage is unchecked.
- **Size:** unknown.
- **Today:** accepted ([ADR 0011][0011]).
- **Source:** [ADR 0011][0011], Decision and Consequences.

### CI3. Only pull request runs have the head branch

- **Error:** wrong ticket, or none.
- **When:** the CI step takes the job's ticket from its `issue` input, else from `GITHUB_HEAD_REF`. GitHub sets that only on `pull_request` and `pull_request_target` events. A job started another way, as on an issue, needs the input.
- **Size:** unknown.
- **Today:** accepted ([ADR 0010][0010]).
- **Source:** [ADR 0010][0010], Decision and Consequences.

### CI4. Two jobs on a runner whose disk outlives them count twice

- **Error:** overcount.
- **When:** a self-hosted runner keeps its disk between jobs. Each job's step reads the transcripts still there, and two jobs don't share a ledger.
- **Size:** unknown.
- **Today:** accepted ([ADR 0011][0011]).
- **Source:** [ADR 0011][0011], Consequences.

### CI5. Jira teams have no CI recording yet

- **Error:** undercount.
- **When:** CI can record a Jira team's usage only once a ticket gives CI a recording token for Jira.
- **Size:** every CI run of a Jira team.
- **Today:** accepted (#489's Further Note 4).
- **Source:** [#489][489].

[0010]: https://github.com/random11235/forecaster-next-gen/blob/54e40a42/docs/adr/0010-a-turn-finds-its-ticket-from-what-is-on-disk.md
[0011]: https://github.com/random11235/forecaster-next-gen/blob/54e40a42/docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md
[0013]: https://github.com/random11235/forecaster-next-gen/blob/54e40a42/docs/adr/0013-the-hook-posts-the-outbox-when-a-session-ends.md
[0014]: https://github.com/random11235/forecaster-next-gen/blob/54e40a42/docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md
[research2]: https://github.com/random11235/forecaster-next-gen/blob/54e40a42/docs/research/claude-code-recording-hook.md#2-headless-claude--p
[retention]: https://github.com/random11235/forecaster-next-gen/blob/54e40a42/docs/specs/489-recording-usage-ledger.md#retention
[decisions]: ../../.claude/ea-wiki/489-design-review.md#readiness-decisions-2026-12-20
[489]: https://github.com/random11235/forecaster-next-gen/issues/489
[596log]: https://github.com/random11235/forecaster-next-gen/issues/489#issuecomment-7881528321
[601]: https://github.com/random11235/forecaster-next-gen/issues/601
[604]: https://github.com/random11235/forecaster-next-gen/issues/604
[607]: https://github.com/random11235/forecaster-next-gen/issues/607
[609]: https://github.com/random11235/forecaster-next-gen/issues/609

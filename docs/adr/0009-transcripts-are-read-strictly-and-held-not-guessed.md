---
status: accepted
---

# Transcripts are read strictly, and a turn that can't be read is held, not guessed

The recording hook reads Claude Code's transcripts, whose format Claude Code calls internal: it "changes between versions, so scripts that parse these files directly can break on any release" ([#495](https://github.com/random11235/forecaster-next-gen/issues/495), [its findings, finding 3](../research/claude-code-recording-hook.md#findings-that-change-the-specs-assumptions)). We guard against that by reading only the fields a usage record needs, strictly, and by holding back a turn that lacks one, until an app release that reads it records it from the transcript still on disk. We chose this because every token is to be counted once, never twice and never lost: a guessed field counts tokens under the wrong agent setup, and a skipped turn loses them.

## The rule

No code reads transcripts yet. The build implements this rule and writes it into [`cost-usage-records.md`](../design/cost-usage-records.md), which then holds it.

- **What is read.** From each assistant entry: `message.model`, `message.id`, `requestId`, `message.usage`'s four token counts (whole numbers, zero or more), `gitBranch`, `version` and `effort`. Every other field is ignored, whether it's known or new: new keys arrive often (`server_tool_use`, `iterations` and `speed` did) and change nothing we read. The rest of a usage record doesn't come from the transcript: the run id is the hook's `<session id>/<uuid>`, the timestamp is when it is recorded, as the command-line recorder's is, and the provider is the harness's (`anthropic`).
- **Unreadable.** A field we read that is missing or of the wrong kind makes the turn unreadable, never defaulted. The one exception is `effort`, below.
- **Held, not skipped.** A session's cursor stops at its first unreadable turn. The turns before it are recorded, and that turn and the rest are left for a later read, so the session isn't recorded with a gap. Each read, by the hook or by the sweep of transcripts on disk, tries the held turns again, and posts only the turns past the cursor as a record of its own, with its own run id. Held turns are therefore recorded once, when they're read, and deduping by `requestId` stops a turn being counted again. The Recording usage page says how many turns are held, by Claude Code version, so a release that changed the format shows as one version's turns piling up.
- **Not counted at all.** Entries whose `message.model` is `<synthetic>` (API errors and stand-ins, carrying no real usage) are dropped, and aren't counted as held. A last line that is cut off is a write still in progress: the cursor stops before it, and the line isn't counted as held either.
- **Skipped for good.** A line before the last that isn't JSON at all can't be read by any release, so holding it would hold the rest of its session for good. It is skipped, and the page counts it apart from the held turns, as tokens lost. The research saw none.
- **Effort.** A usage record's effort is taken from each turn's `effort`. `perTurnEffort` isn't read. The research found that, leaving out `<synthetic>` entries (which are dropped), the two disagree only on 54 turns, where `perTurnEffort` is `null` and `effort` names a level. A turn with no `effort` was seen only on Haiku 4.5, which takes no effort setting (22 Claude Desktop turns). Such a turn doesn't count as another effort. Its tokens join the usage record under its own model, and that record's effort comes from the turns that name one. A run in which no turn names an effort, such as a session all on Haiku 4.5, is recorded with no effort. That record matches no agent setup, since every setup names an effort, but its tokens still count toward its ticket's usage. It is written with `"effort": null`, never without the field, and only as a transcript reader's `v2` record ([ADR 0011](0011-each-response-is-counted-once-whichever-recorder-saw-it.md)).

## Considered Options

- **Strict reading, with skipped turns only counted.** This is the rule above, except that an unreadable turn is skipped for good. Not chosen: a format change would quietly lose a release's worth of tokens, and a count of them on the page doesn't bring them back.
- **A supported version range, with a warning past it.** Not chosen. The transcripts surveyed ran from 2.1.227 to 2.1.337 in four months, and the warning would show after nearly every update, so people would learn to ignore it. A version number also doesn't say whether the format changed, only that the version is new. Held turns, counted by version, show the change itself.
- **Falling back to `--output-format json`.** Not chosen: only a headless run gives a `result` event, and people's interactive sessions, which are what the hook is for, give none. Headless runs already have the command-line recorder, which reads that event, and it stays as it is.
- **`/export` or the script interfaces, which Claude Code's docs point to.** Not chosen: `/export` writes out the conversation, and nobody has shown that it carries usage. The script interfaces cover only runs that someone starts through them.
- **OpenTelemetry**, a documented export of tokens by model, effort and session. Not chosen here: it doesn't carry the git branch, so it can't tie a session to its ticket, and it has no history. It is the later effort in [#503](https://github.com/random11235/forecaster-next-gen/issues/503), and would replace this reading if it gains the branch.
- **`perTurnEffort` as a usage record's effort.** Not chosen: where it differs from `effort` on a real turn, it is `null`, which names no level. Which of the two reflects the effort actually used is unknown. `effort` was on every real turn surveyed, except on Haiku 4.5.
- **Holding a run that names no effort**, or recording it at a guessed level. Not chosen: no release would ever read an effort that isn't there, so holding would lose its tokens when the transcript is deleted, and a guessed level counts them under a setup they weren't built with.

## Consequences

- A format change that drops or renames a field we read stops recording for every session on that version until an app release reads the new shape. Its turns are kept, not lost, only while Claude Code keeps the transcripts: 30 days by default (`cleanupPeriodDays`), and longer for Claude Desktop's sessions.
- A change to a field we don't read changes nothing.
- A change that keeps a field's name and kind but changes what it means, for example `effort` coming to mean something other than the effort used, would not be caught.
- A usage record with no effort is a change to the format, which today reads a record without one as unreadable. The build changes the format and its readers with it. A copy of the app from before then reads only `v1` records, so it never sees these.
- Claude Code has recorded `effort` on each turn only since 2.1.212 (its changelog). A transcript older than that names no effort, and it is recorded with none, as above. Any such transcript is probably older than the 30 days Claude Code keeps by default.
- If `perTurnEffort` turns out to be the effort actually used, those 54 turns' records name `high` where the effort was something else. That moves a few runs between setups. It doesn't add or lose tokens.

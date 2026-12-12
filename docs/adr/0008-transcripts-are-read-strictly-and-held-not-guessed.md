---
status: accepted
---

# Transcripts are read strictly, and a turn that can't be read is held, not guessed

The recording hook reads Claude Code's transcripts, whose format Claude Code calls internal: it "changes between versions, so scripts that parse these files directly can break on any release" ([research, finding 3](https://github.com/random11235/forecaster-next-gen/blob/research/claude-code-recording-hook/docs/research/claude-code-recording-hook.md#findings-that-change-the-specs-assumptions)). We guard against that by reading only the fields a record needs, strictly, and by holding back any turn that doesn't have them. Its tokens aren't guessed, and they aren't dropped. The page counts the held turns by Claude Code version, so a release that changed the format shows as one version's turns piling up. A later app release that reads the new shape records them from the transcripts still on disk. We chose this because the objective is that every token is counted once, never twice and never lost. A guessed field counts tokens under the wrong setup, a dropped turn loses them, and a turn that is held stays on disk until it can be read.

## The rule

- **What is read.** From each assistant entry: `message.model`, `message.id`, `requestId`, `message.usage`'s four token counts (whole numbers, zero or more), `gitBranch`, `version` and `effort`. Every other field is ignored, whether it's known or new: new keys arrive often (`server_tool_use`, `iterations` and `speed` did) and change nothing we read.
- **Unreadable.** A field we read that is missing or of the wrong kind makes the turn unreadable, never defaulted. The one exception is `effort`, below.
- **Held, not skipped.** A session's cursor stops at its first unreadable turn. The turns before it are recorded, and that turn and the rest are left for a later read. The turns after it aren't recorded on their own, so the session isn't recorded with a gap. Each read, by the hook or by the sweep of transcripts on disk, tries the held turns again. The page says how many turns are held, by Claude Code version.
- **Not counted at all.** Entries whose `message.model` is `<synthetic>` (API errors and stand-ins, carrying no real usage) are dropped, and aren't counted as held. A last line that is cut off is a write still in progress: the cursor stops before it, and the line isn't counted as held either.
- **Effort.** A record's effort is taken from each turn's `effort`. `perTurnEffort` isn't read. On the 54 turns where the two disagree, `perTurnEffort` is `null` and `effort` names a level. `null` names no level, and a record must name one of the harness's levels. A turn with no `effort` has been seen only on a model that takes no effort setting (22 Claude Desktop Haiku 4.5 turns). Such a turn names no effort, so it doesn't count as another effort. Its tokens join the record under its own model, and that record's effort comes from the turns that name one. If none of the turns being recorded names an effort, they are held: a record must name a level, and none is guessed.

## Considered Options

- **Strict reading, with skipped turns only counted.** This is the rule above, except that an unreadable turn is skipped for good. Not chosen: a format change would quietly lose a release's worth of tokens, and a count of them on the page doesn't bring them back.
- **A supported version range, with a warning past it.** Not chosen. Claude Code shipped more than 100 versions in the four months surveyed (2.1.227 to 2.1.337), so the warning would show nearly all the time, and people would learn to ignore it. A version number also doesn't say whether the format changed, only that the version is new. Held turns, counted by version, show the change itself.
- **Falling back to `--output-format json`.** Not chosen: only a headless run gives a `result` event, and people's interactive sessions, which are what the hook is for, give none. Headless runs already have the command-line recorder, which reads that event, and it stays as it is.
- **`/export` or the script interfaces, which Claude Code's docs point to.** Not chosen: `/export` writes out the conversation, and nobody has shown that it carries usage. The script interfaces cover only runs that someone starts through them.
- **OpenTelemetry**, a documented export of tokens by model, effort and session. Not chosen here: it doesn't carry the git branch, so it can't tie a session to its ticket, and it has no history. It is the later effort in [#503](https://github.com/random11235/forecaster-next-gen/issues/503), and would replace this reading if it gains the branch.
- **`perTurnEffort` as a record's effort.** Not chosen: on every turn where it differs from `effort` it is `null`, and which of the two reflects the effort actually used is unknown. `effort` has been on every real turn since 2.1.212, except on Haiku 4.5.

## Consequences

- A format change that drops or renames a field we read stops recording for every session on that version until an app release reads the new shape. Its turns are kept, not lost, only while Claude Code keeps the transcripts: 30 days by default (`cleanupPeriodDays`), and longer for Claude Desktop's sessions.
- A change to a field we don't read changes nothing.
- A change that keeps a field's name and kind but changes what it means, for example `effort` coming to mean something other than the effort used, would not be caught.
- If `perTurnEffort` turns out to be the effort actually used, the records of those 54 turns name `high` where no effort was sent. That moves a few runs between setups. It doesn't add or lose tokens.

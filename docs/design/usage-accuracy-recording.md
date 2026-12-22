# Usage accuracy: reading transcripts and deciding the ticket

Part of the [usage accuracy register](usage-accuracy.md), which says how to read an entry. As of 2026-12-21.

## Reading transcripts

### R1. A response with extra steps holds the rest of its session

- **Error:** delayed, then lost. The rest of the session waits with it.
- **When:** an item of a response's `message.usage.iterations` has a type other than `message`. Claude Code 2.1.331's code knows three: `advisor_message`, `fallback_message` and `compaction`. Whether the response's total includes them is unknown. The turn is held until an app release reads it. It is lost if none comes within the 30 days Claude Code keeps a transcript.
- **Size:** none seen yet. [#615][615] found no such step in the 10,565 responses of the owner's local Forecaster transcripts on 2026-12-21. A second check that day, of the main project folder's 88 sessions, found none either, though those sessions held 108 compactions.
- **Today:** held ([ADR 0009][0009]'s rule, built by [#601][601]). Planned: [#615][615] records each model named in the steps at the higher of its steps' counts and, for the main model, the response's total, each count compared on its own.
- **Source:** [ADR 0009][0009], Consequences; [the research, ccusage case 2][research]; [#615][615]; the second check from a count of the owner's transcripts.

### R2. The unusual transcript cases were checked mostly from code

- **Error:** unknown. A rule built on a wrong shape could overcount, undercount or hold.
- **When:** [#596][596] checked ccusage's four cases on one runner with Claude Code 2.1.331 and no sign-in: 4 files, 100 assistant lines, 34 responses. Only the fork case was seen in a real transcript. Advisor steps and compaction copies were confirmed only from Claude Code's code. `/btw` replays were ruled out for 2.1.331 from its code, not for older versions a sweep may still read.
- **Size:** unknown. Four of the five fixtures are constructed. The advisor fixture's model name and keys, and the `/btw` fixture's file name, are guesses.
- **Today:** accepted. A real transcript that differs replaces its fixture. [#611][611] compares the reader with ccusage on real sessions.
- **Source:** [the research][research]; [the fixtures' README][fixtures]; [#596's decision log][596log].

### R3. A response whose four counts are all 0 is dropped

- **Error:** lost, where the response's original line is gone.
- **When:** a compaction copies the responses it keeps with all four counts set to 0. The copy is dropped, and the original line counts. If the transcript was trimmed (`CLAUDE_CODE_TRANSCRIPT_LOCAL_GC=1`), the original may be gone, and the copy alone counts nothing.
- **Size:** on 2026-12-21 the main project folder held 88 such lines. 63 copied a response whose counted line is also there. 25 belonged to 12 responses with no counted line in the folder. Why is unknown.
- **Today:** dropped ([ADR 0009][0009], built by [#601][601]).
- **Source:** [ADR 0009][0009], "Not counted at all" and Consequences; [the research, ccusage case 3][research]; the size from a count of the owner's transcripts on 2026-12-21.

### R4. A format change holds every turn of that Claude Code version

- **Error:** delayed, then lost after 30 days.
- **When:** a Claude Code release drops or renames a field the reader needs. Claude Code calls the transcript format internal.
- **Size:** unknown. The transcripts surveyed ran from 2.1.227 to 2.1.337 in four months.
- **Today:** held, and planned to be shown by version on the Recording usage page ([#608][608]).
- **Source:** [ADR 0009][0009], Consequences.

### R5. A field that keeps its name but changes its meaning isn't caught

- **Error:** wrong model or price, or wrong counts.
- **When:** for example, `effort` comes to mean something other than the effort used.
- **Size:** unknown.
- **Today:** accepted.
- **Source:** [ADR 0009][0009], Consequences.

### R6. Effort may be wrong or missing

- **Error:** wrong model or price: runs move between agent setups. No tokens are added or lost.
- **When:** the reader takes `effort`, never `perTurnEffort`. The two disagree on 54 turns, where `perTurnEffort` is `null`. Turns on Haiku 4.5 name no effort, and Claude Code wrote none before 2.1.212. Such a line's effort is `null`, which matches no agent setup alone.
- **Size:** 54 turns differ; 22 Claude Desktop turns had no effort.
- **Today:** accepted ([ADR 0009][0009]).
- **Source:** [ADR 0009][0009], "Effort" and Consequences.

### R7. A line that isn't JSON is skipped

- **Error:** lost.
- **When:** a line before a file's last isn't JSON. No release could read it, so holding it would hold the session for good.
- **Size:** the research saw none.
- **Today:** skipped and counted as lost ([ADR 0009][0009], built by [#601][601]), and planned to be shown on the page ([#608][608]).
- **Source:** [ADR 0009][0009], "Skipped for good".

### R8. Interrupted or trimmed turns keep too few counts

- **Error:** undercount, or lost.
- **When:** a turn interrupted by SIGINT keeps only its early counts; after SIGTERM it keeps none, and the `result` event reports none either. A headless transcript over 5 MB trimmed by `CLAUDE_CODE_TRANSCRIPT_LOCAL_GC=1` loses usage lines.
- **Size:** unknown.
- **Today:** accepted: nothing on disk counts those tokens.
- **Source:** [ADR 0011][0011], Consequences.

### R9. A response read while it is still being written

- **Error:** undercount of output.
- **When:** a reader records a response from the lines written so far. A later line with more output tokens is then skipped, as the response is already recorded. Whether the file is complete when SessionEnd runs wasn't tested.
- **Size:** unknown.
- **Today:** accepted ([ADR 0011][0011]).
- **Source:** [ADR 0011][0011], Consequences.

### R10. A turn is held for a missing timestamp, meta file or last line

- **Error:** delayed, or lost after 30 days.
- **When:** a turn with no `timestamp` is held. A subagent's turns are held while its `agent-<id>.meta.json` is missing or isn't JSON, or names a worktree with no `worktreeBranch`. If older releases wrote no meta file, those turns stay held until Claude Code deletes them. A last line cut off for good, as by a crash, holds the response read before it until the file changes.
- **Size:** all 100 lines #596 saw had a timestamp. Subagent transcripts without a meta file weren't counted.
- **Today:** held ([ADR 0009][0009], [ADR 0010][0010]; the cut-off line from [#601's review][601log]).
- **Source:** as above.

## Deciding the ticket

### T1. Worktree subagents on unnamed branches land on the session's ticket

- **Error:** wrong ticket.
- **When:** a subagent's worktree branch names no ticket, such as Claude Code's `worktree-agent-…`. Its turns go to the session's ticket. Under `/implement-spec` that is the spec, so they become shared usage.
- **Size:** 188 of 197 worktree subagent transcripts never recorded the worktree's branch in `gitBranch`. Every `/implement-spec` ticket subagent is affected.
- **Today:** accepted ([ADR 0010][0010]; #489's Further Note 3). [ADR 0012][0012] spreads the spec's usage over its finished tickets (T8).
- **Source:** [ADR 0010][0010], Consequences.

### T2. A subagent that switches branch stays on its first

- **Error:** wrong ticket.
- **When:** a subagent switches its worktree to another branch after it starts. `worktreeBranch` keeps the first.
- **Size:** unknown.
- **Today:** accepted.
- **Source:** [ADR 0010][0010], Consequences.

### T3. Turns on `main`, a detached `HEAD` or outside git have no ticket

- **Error:** undercount on tickets. The tokens count on the developer's computer only.
- **When:** the branch names no ticket.
- **Size:** 3,179 of 33,957 session turns in the research were on a detached `HEAD`.
- **Today:** recorded with no ticket, and never posted ([ADR 0010][0010]).
- **Source:** [ADR 0010][0010], Consequences.

### T4. Some branch shapes name the wrong ticket

- **Error:** wrong ticket, or none.
- **When:** the rule takes the first number at the start or after a `/`. `release/2026-12/214` names 2026, and `fix-214` names none. The factory's branches, such as `sandcastle/ticket-601/20261220-…`, name ticket 20261220 when their repo is connected. The spec says `v2/214` names 2, but [#601][601] built it to name 214. The owner decides.
- **Size:** unknown. No team has said these shapes matter.
- **Today:** accepted (#489's Further Note 2).
- **Source:** [#489][489]; [#601's decision log][601log].

### T5. Sessions in repos no team connects to have no ticket

- **Error:** undercount on tickets. The tokens count on the developer's computer only.
- **When:** the session's `origin` isn't a connected repo. A repo git refuses for its owner (`safe.directory`) has no origin either.
- **Size:** unknown.
- **Today:** recorded with no ticket and no project, never posted ([ADR 0010][0010], [ADR 0014][0014]).
- **Source:** as above.

### T6. Jira branches record with no ticket

- **Error:** wrong ticket: none.
- **When:** `teams.json` is written from the app's GitHub connections only, as Jira's connection has no cloud id yet.
- **Size:** every Jira team's turns, until a ticket writes Jira's entries.
- **Today:** accepted for this release, as built by [#603][603]. Recording for Jira teams needs a ticket of its own, not yet written; none of #489's covers it ([#601's review][601log]).
- **Source:** [#603's decision log][603log].

### T7. A fork's copy keeps the ticket of whichever read came first

- **Error:** wrong ticket.
- **When:** a response copied into several files, as by a fork on another branch, counts once, under the ticket of the read that records it first. The copies' tickets aren't compared.
- **Size:** 2.5% of responses were in more than one file; how many name different tickets is unknown.
- **Today:** accepted ([ADR 0010][0010], [ADR 0011][0011]).
- **Source:** as above, Consequences.

### T8. Shared usage is spread evenly, which blurs each ticket's usage

- **Error:** wrong ticket, and overcount while a spec is open.
- **When:** a parent's usage, such as a spec's orchestrator's, is split evenly over its finished leaves.
  - The spread between tickets is lost, so the range of usage per ticket is narrower than the tickets' own.
  - While a spec is open, its finished tickets carry the turns spent starting the open ones. Those turns count in spent so far and again in the forecast of what's left.
  - A ticket built by hand or closed as a duplicate is measured from its share alone, pulling usage per ticket down.
  - A leaf in two milestones' queries has its share priced in both. A tree deeper than 8 levels isn't marked incomplete. GitHub drops the deepest leaves, and Jira treats the deepest parents as leaves.
- **Size:** unknown.
- **Today:** accepted ([ADR 0012][0012], built by [#600][600]).
- **Source:** [ADR 0012][0012], Consequences; [#600's review][600log].

[0009]: https://github.com/random11235/forecaster-next-gen/blob/54e40a42/docs/adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md
[0010]: https://github.com/random11235/forecaster-next-gen/blob/54e40a42/docs/adr/0010-a-turn-finds-its-ticket-from-what-is-on-disk.md
[0011]: https://github.com/random11235/forecaster-next-gen/blob/54e40a42/docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md
[0011]: https://github.com/random11235/forecaster-next-gen/blob/54e40a42/docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md
[0012]: https://github.com/random11235/forecaster-next-gen/blob/54e40a42/docs/adr/0012-shared-usage-is-spread-over-its-parents-finished-leaves.md
[0014]: https://github.com/random11235/forecaster-next-gen/blob/54e40a42/docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md
[research]: https://github.com/random11235/forecaster-next-gen/blob/54e40a42/docs/research/claude-code-recording-hook.md#the-cases-ccusage-found
[fixtures]: https://github.com/random11235/forecaster-next-gen/blob/54e40a42/test/recording/fixtures/transcripts/README.md
[489]: https://github.com/random11235/forecaster-next-gen/issues/489
[596]: https://github.com/random11235/forecaster-next-gen/issues/596
[596log]: https://github.com/random11235/forecaster-next-gen/issues/489#issuecomment-7881528321
[600]: https://github.com/random11235/forecaster-next-gen/issues/600
[600log]: https://github.com/random11235/forecaster-next-gen/issues/489#issuecomment-7882430565
[601]: https://github.com/random11235/forecaster-next-gen/issues/601
[601log]: https://github.com/random11235/forecaster-next-gen/issues/489#issuecomment-7882680950
[603]: https://github.com/random11235/forecaster-next-gen/issues/603
[603log]: https://github.com/random11235/forecaster-next-gen/issues/489#issuecomment-7897490668
[608]: https://github.com/random11235/forecaster-next-gen/issues/608
[611]: https://github.com/random11235/forecaster-next-gen/issues/611
[615]: https://github.com/random11235/forecaster-next-gen/issues/615

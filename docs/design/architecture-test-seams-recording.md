# Architecture: Recording tests

Part of the test seams; see [`architecture-test-seams.md`](architecture-test-seams.md), whose index is [`architecture.md`](architecture.md).

**The recording seam** is `recording/`'s entry point, `recording/recording.ts` (spec [#489](https://github.com/random11235/forecaster-next-gen/issues/489), "One recording module"): `openRecording({ folder, clock })` opens recording on a folder and a clock, and its `Recording`'s methods are what goes in and comes out. `record({ transcript })` records a session that ended, as the hook is told of it (its id, transcript path and working tree), into the ledger; `lines()` reads the ledger back; `setTeams(teams)` writes the teams whose tickets a session's branches name. The Claude Code adapter, which reads a transcript into harness-neutral turns, stays inside `recording/lib/` until a second harness exists.

`test/recording/` tests it only through that entry point, with what `test/recording/recordingForTest.ts` arranges:

- **The folder in a real temp folder**, never in memory, so the lock that makes a turn at the folder, the ledger's appends, the files written whole to a temporary name and renamed, and each file's version are tested as they run. A test reads the folder's files by their paths to check where a line landed and what a file holds, and writes one to arrange a newer, unreadable or locked folder.
- **A clock** the test can move, `{ now() }`, giving each line's `forecaster.recorded_at` and the time a turn's lock is taken.
- **A real git repo** as the session's working tree, whose `remote.origin.url` a test sets, as the branch rule reads it with `git config --get`.
- **Transcript fixtures**: [#596's](https://github.com/random11235/forecaster-next-gen/issues/596) in `test/recording/fixtures/transcripts/` (a fork and its copy, a compaction's zeroed copies, an advisor's iteration, a `/btw` replay) and #602's worktree subagent, copied into the temp folder with its `subagents/` folder; subagent transcripts and meta files a test writes beside a session's transcript, as `recordingForTest`'s `subagent` lays them out; and lines a test writes in the shape Claude Code 2.1.331 writes, with a field left out, cut off or not JSON, on the branches a case needs.

The counts, held turns, the ticket rules and every key of every line against the privacy list are `recording/`'s behaviour, tested here.

**What stays elsewhere.** `test/scripts/` runs only the built copies, each once with Node: the hook (`dist/sessionEndHook.js`, `sessionEndHook.test.ts`) given `SessionEnd`'s stdin and the folder, checking that it records and exits 0 whatever goes wrong, and the CI recorder once it is built. `test/app/` keeps the install and removal of the hook's entry in `settings.json`, the Recording usage page's states, and the app's wiring of `recording/`.

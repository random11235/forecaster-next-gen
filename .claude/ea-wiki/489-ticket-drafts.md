# Draft tickets for [#489](https://github.com/random11235/forecaster-next-gen/issues/489): Recording usage turns on with one click

DRAFT, not published, revised 2026-12-20 after the [design review](489-design-review.md), whose five findings Ralph decided that day. Drawn from `docs/specs/489-recording-usage.md` and its page file on `main` (the spec [#489](https://github.com/random11235/forecaster-next-gen/issues/489)'s body will become once the owner publishes it), ADRs [0009](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md) to [0014](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md), and the map [#493](https://github.com/random11235/forecaster-next-gen/issues/493) with [#494](https://github.com/random11235/forecaster-next-gen/issues/494) to [#502](https://github.com/random11235/forecaster-next-gen/issues/502). This version merges the 19 drafts (T0 to T18) into 16 tickets of roughly equal effort.

Revised again on 2026-12-20 for Ralph's decision under [Costing without tickets](489-design-review.md#costing-without-tickets-2026-12-20): the ticket is an optional label on a usage record, not its key. Every turn is recorded. A turn whose branch names no ticket is recorded with no ticket, kept on the developer's machine and never posted. Posting stays ticket-only, under [ADR 0014](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md)'s narrow token. A shared store for usage with no ticket is left to [stage 4](staged-token-costing.md) and its own ADR.

Blocked-by edges are ticket numbers; each becomes the real issue's native dependency on publishing. Every ticket gets `ready-for-agent` unless noted. Every ticket that changes the app adds its `changes/<ticket>.md`, writes its part of the design docs the spec lists (Design docs), and adds any new entry point to `TEST_SEAMS`.

Frontier at the start: 1, 2, 3.

| # | Title | Blocked by | Was |
|---|---|---|---|
| 1 | Check the transcript cases ccusage found, and propose amendments to ADRs 0009 to 0011 | None | T0 |
| 2 | Usage records can say they came from a transcript | None | T1 (renamed) |
| 3 | A connector posts a comment with a recording token | None | T2 |
| 4 | Records are read once before matching, and mixed setups count for none | 1, 2 | T3 |
| 5 | A parent's shared usage is spread over its leaves, and counts in spent so far until they finish | 4 | T4 + T5 |
| 6 | A Claude Code session's turns go into the outbox when it ends | 1, 2 | T6 (reading, branch rule, outbox, exit 0, module and boundaries) + the `test/recording/` seam |
| 7 | Resumed, parallel and subagent sessions record each turn once, on the right ticket | 6 | T6 (cursor and resume, `requestId` across sessions, locks) + T7 |
| 8 | Turn on recording from the Recording usage page | 6 | T8, less its extras (moved to 13) |
| 9 | The app sweeps past sessions and counts waiting records at once | 4, 8 | T9 + T10 |
| 10 | Save a recording token the hook can read without a prompt | 8 | T11's token half + T12's failed or prompting keychain read |
| 11 | Records post to their tickets, and a refused one waits | 3, 10 | T11's posting half + T12's refused ticket, Post again and Remove |
| 12 | The page catches recording that broke or an outbox that's out of date | 8 | T13 + T14 |
| 13 | The page counts what wasn't recorded or has no ticket, and shows other ways to record | 4, 8 | T15 + T8's extras |
| 14 | Record CI runs with one pasted GitHub Actions step | 3, 6, 8 | T16 |
| 15 | The Forecaster skill turns recording on from Claude Code | 9, 14 | T17 |
| 16 | ccusage parity | 7 | T18 |

---

## 1: Check the transcript cases ccusage found, and propose amendments to ADRs 0009 to 0011

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

On 2026-12-19 a read of [ccusage](https://github.com/ccusage/ccusage)'s Claude adapter (v20.1.3) found cases the reading rules may miss. Check each against real Claude Code transcripts, as `docs/research/claude-code-recording-hook.md` did, and amend the ADRs where a case holds, before 4 and 6 build the rules in:

- `/btw` side-question files replay a parent's responses with the same message id and a new `requestId`, cache reads included ([ccusage #913](https://github.com/ccusage/ccusage/issues/913)). Deduping by `requestId` alone would count them twice ([ADR 0011](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md)).
- Advisor usage sits in `message.usage.iterations` under its own model, which reading the top-level counts misses ([ADR 0009](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md)).
- After auto-compact, Claude Code copies a response with zeroed top-level counts.
- Agent SDK forks mark copied entries with `forkedFrom.sessionId`.

The PR also writes down Ralph's decision of 2026-12-20 that a ticket is an optional label on a record, not its key. It proposes amending [ADR 0010](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0010-a-turn-finds-its-ticket-from-what-is-on-disk.md): a turn none of its rules gives a ticket for is recorded with no ticket, not left unrecorded. That covers `main`, a detached `HEAD`, and a worktree subagent whose branch names none in a session whose branch names none. The order of the rules stays. A session in a repo no team connects to still writes nothing. The PR narrows [#489](https://github.com/random11235/forecaster-next-gen/issues/489)'s user story 11 to match: such turns are recorded with no ticket, kept on the developer's machine, never posted, and counted on the page as recorded with no ticket.

The ADR changes are decisions for the owner: the PR proposes them, and the owner accepts or rejects each.

### Acceptance criteria

- [ ] Each case is confirmed or ruled out on a real transcript, with the Claude Code version, in the research note.
- [ ] Each confirmed case has a proposed change to [ADR 0009](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md) or [ADR 0011](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md), and the spec's reading rules match.
- [ ] Each confirmed case has a redacted transcript fixture that 4, 6 and 7 can test against.
- [ ] The PR proposes the [ADR 0010](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0010-a-turn-finds-its-ticket-from-what-is-on-disk.md) amendment: "No ticket, not recorded" becomes "recorded with no ticket", in its rule and its Consequences.
- [ ] The PR narrows user story 11 of [#489](https://github.com/random11235/forecaster-next-gen/issues/489), and the spec's "Which ticket" note matches.

### Blocked by

None (can start immediately).

---

## 2: Usage records can say they came from a transcript

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

Prefactor for every transcript reader. A usage record can now say it was written from a transcript: it carries a second marker, `Forecaster usage record v2` with `"version": 2`. Its run id must be `<session id>/<uuid>`, and its effort may be `null`. It may name a ticket (a GitHub number or a Jira key), or none: the ticket is an optional label on the record, and the run id is its key. A `v2` record read from a ticket's comment belongs to that ticket. A `v1` record, the command-line recorder's, is unchanged except that its run id may no longer contain `/`. Reading records reads comments under both markers, so a team's copy of the app sees `v2` records as soon as any are posted; a copy from before this reads only `v1` and so counts too little, never twice ([ADR 0011](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md)). A record with no effort matches no agent setup but its tokens still count toward its ticket ([ADR 0009](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md)).

Keep the record format free of new harness knowledge: building a record from a transcript belongs to the recording module (6), not the record format (see [#470](https://github.com/random11235/forecaster-next-gen/issues/470)).

### Acceptance criteria

- [ ] At Seam D, `v2` records round-trip byte for byte, with their run ids and a `null` effort, with a ticket and with none.
- [ ] A `v2` record whose run id isn't `<session id>/<uuid>` is refused as unreadable, and so is a `v1` record whose run id has a `/`.
- [ ] A `v2` record on a ticket's comment that names another ticket is refused as unreadable.
- [ ] Records under both markers are read from the tracker's marked comments, and each kind counts.
- [ ] A record with no effort matches no setup and appears in Agent setups' unmatched runs, its tokens counting toward its ticket.
- [ ] Records the command-line recorder writes are byte for byte what it writes today.
- [ ] `cost-usage-records.md` describes both markers and the optional ticket.

### Blocked by

None (can start immediately).

---

## 3: A connector posts a comment with a recording token

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

Prefactor for posting. `connectors/` gains a separate, narrow entry point for posting a comment, apart from the connectors' reads: given a ticket, a comment body and a recording token (never the connection's own token), post one comment, `POST …/issues/<n>/comments` on GitHub, `POST …/rest/api/2/issue/<key>/comment` through Atlassian's gateway on Jira with the token's account email and the Jira cloud id. The answer comes back classified the way [ADR 0013](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0013-the-hook-posts-the-outbox-when-a-session-ends.md) needs it: accepted; the token refused (401, or 403 that isn't a rate limit); rate limited; the ticket refused (404 and the like, with the tracker's answer); or no answer in time. It doesn't back off: a rate limit comes straight back as rate limited, never waited out as `remote.ts` waits out reads. It takes an `AbortSignal`, so its caller aborts it at a deadline, and an aborted post is no answer. It is small enough to bundle into the hook script without the connectors' read code. Nothing posts through `gh`.

### Acceptance criteria

- [ ] At Seam C, the entry point posts one comment to GitHub and to Jira through an injected transport and classifies 2xx, 401, 403, 403/429 rate limits, 404 and silence as above.
- [ ] A rate limit returns at once, with no backoff or retry; an aborted signal ends the post as no answer.
- [ ] Bundling the entry point pulls in none of the connectors' read code.
- [ ] The post goes only to the connected repo or Jira project, and only with the token it is given.
- [ ] No error or log includes the token.
- [ ] `architecture-test-seams-connectors.md` names the new entry point.

### Blocked by

None (can start immediately).

---

## 4: Records are read once before matching, and mixed setups count for none

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

Reading records follows the spec's one order ("Run ids and reading records"): a record `S` is left out wherever a record `S/…` was read, on any ticket; then a run id counts once, a run posted on a leaf and its parent counting on the leaf; then records are matched to agent setups. Today's two dedupes (in measured usage after matching, and in reading records) become this one, before matching. A finished ticket whose records span more than one model (each record's main model) or effort is measured for no setup, and Agent setups says how many tickets were "worked with mixed setups and not counted for any"; spent so far still prices them. A record with no effort is judged by its model alone.

### Acceptance criteria

- [ ] At Seam D, through canned marked comments: `S` is left out beside `S/…`, on the same ticket or another.
- [ ] A run id posted on a leaf and on its parent counts once, on the leaf.
- [ ] A finished ticket with records of two efforts, or two main models, is measured for no setup, and Agent setups counts it as worked with mixed setups.
- [ ] A record with no effort beside records of its model counts toward their setup; one of another model makes its ticket mixed; a ticket whose records all name no effort is measured for no setup.
- [ ] Spent so far still prices a mixed ticket from its records.
- [ ] `cost-setups.md` and `cost-usage-records.md` say the new order.
- [ ] Demo: screenshots of Agent setups with tickets worked with mixed setups.

### Blocked by

- 1
- 2

---

## 5: A parent's shared usage is spread over its leaves, and counts in spent so far until they finish

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

A spec's own turns (an orchestrator on `spec/228`) land as records on the spec, a parent. Those records are **shared usage** ([ADR 0012](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0012-shared-usage-is-spread-over-its-parents-finished-leaves.md)). Once the parent's leaves finish, its shared usage is spread evenly over all of them, whether or not a leaf has records of its own; each leaf takes a share of each record as one of its own, which then counts toward its measured usage and setup matching. Until then it is unspread: spent so far splits it evenly over all the parent's leaves, each milestone pricing its own leaves' shares, so no record counts in two milestones, and it counts in no setup's usage per ticket. To do this the connectors read each marked parent's leaves (GitHub sub-issues, Jira child issues), and read records on parents that aren't finished.

### Acceptance criteria

- [ ] At Seam C, each connector gives a marked ticket's leaves, and reads records on unfinished parents.
- [ ] At Seam D, a parent's records are spread evenly over its finished leaves, a leaf with no records of its own included.
- [ ] A spread share counts in setup matching as the leaf's own record, so a share of another effort makes the leaf mixed (4).
- [ ] A parent's records count in no setup's usage per ticket themselves.
- [ ] `cost-usage-records.md` describes shared usage.
- [ ] At Seam D, a parent with no finished leaves adds its records' shares to spent so far for the milestone's own leaves only.
- [ ] Two milestones sharing a parent's leaves price disjoint shares that sum to the parent's records.
- [ ] Unspread usage appears in no agent setup's measured usage.
- [ ] `cost-drawing.md` describes it.
- [ ] Demo: screenshots of the Milestone forecast's spent so far with unspread shared usage.

### Blocked by

- 4

---

## 6: A Claude Code session's turns go into the outbox when it ends

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

The tracer bullet's first half, and the new module `recording/`. A hook script, given `SessionEnd`'s stdin, records its session's turns past the session's cursor into this computer's **outbox**, as `v2` usage records, one per run and ticket, a run with no ticket getting one record with none; it posts nothing yet. It goes through `recording/`'s entry points only, passing the outbox and the clock. Resumed, parallel and subagent sessions are made right in 7.

- **Reading** ([ADR 0009](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md)): only each assistant entry's `message.model`, `message.id`, `requestId`, the four token counts, `gitBranch`, `version` and `effort`. A missing field holds the turn: the cursor stops there and later reads retry. `<synthetic>` dropped; a cut-off last line waits; a non-JSON line before the last is skipped and counted lost. Effort is `effort`, never `perTurnEffort`; a turn without one joins its record; a run with none is recorded with `null`.
- **Once** ([ADR 0011](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md)): each response counted once by `requestId`, its tokens its last line's.
- **Which ticket** ([ADR 0010](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0010-a-turn-finds-its-ticket-from-what-is-on-disk.md)): a turn's `gitBranch`, by the branch rule (first number at the start or after a `/` on GitHub, when `remote.origin.url` is the connected repo; the first `KEY-123` of a connected Jira project). A turn whose branch names no ticket, such as `main` or a detached `HEAD`, is recorded with no ticket, as 1 proposes for ADR 0010. A session in a repo no team connects to writes nothing.
- **The outbox**: `records/`, keyed by run id, each record's ticket optional; `sessions/` (cursor and `requestId`s); `teams.json` (written by the app), each file written whole with its own `"version": 1`, read strictly.
- The hook exits 0 whatever happens, and reads and writes nothing beyond what [ADR 0014](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md) lists.
- The dependency rule: `recording/` imports `cost/usageRecord.ts`; `scripts/` and `app/` import `recording/`. The app writes `teams.json` from its connections.
- **A new test seam**: `recording/`'s logic is tested in a new `test/recording/` folder through its entry points, with the outbox in a real temp folder (never an in-memory outbox, so locks, write-then-rename and file versions are tested as they run), a clock and transcript fixtures. Counts, held turns and the ticket rules, the CI's included, are `recording/`'s behaviour and are tested there. `test/scripts/` keeps only the built hook and the built CI recorder, each run once with Node; `test/app/` keeps install and removal, the page's states and the app's wiring.
- **`recording/`'s interface**, as the [design review](489-design-review.md) sketched it. A sketch to refine under `/tdd`, not a contract:

  ```ts
  openRecording({ outbox: string /* folder */, clock, token?: (team) => Promise<string | undefined>, transport? }): Recording
  // Recording:
  record(from: { transcript } | { projects } | { ci }, { dryRun? })
  post(limits, only?)
  waiting()
  remove(runId)
  status()
  migrate()
  setTeams(teams)
  ```

  The harness seam stays inside `recording/`: a harness-neutral turn with an opaque response key, not exported until a second adapter exists.

### Acceptance criteria

- [ ] At `test/recording/`, through `recording/`'s entry points (transcript fixtures in the shapes [#495](https://github.com/random11235/forecaster-next-gen/issues/495) recorded, the outbox in a real temp folder, a clock): held, synthetic, cut-off, non-JSON and copied-across-files lines behave as above.
- [ ] A session switching branches gives one record per ticket; turns on `main` or `HEAD` are recorded in one record with no ticket.
- [ ] A session in an unconnected repo writes nothing to the outbox.
- [ ] The hook exits 0 on every failure, including an outbox it can't write.
- [ ] The built hook runs once with Node in its test at `test/scripts/`, given `SessionEnd`'s stdin, as `recordUsage.test.ts` runs the recorder.
- [ ] `npm run lint:boundaries` enforces `recording/`'s rule; `src/README.md`, `.dependency-cruiser.cjs` and `architecture-dependency-rules.md` say it; the glossary gains the hook's terms (held turn, cursor, sweep) through `/domain-modeling`.
- [ ] `recording` is added to `TEST_SEAMS` in `test/testSeams.test.ts`, with a threshold in `OWN_FOLDER_THRESHOLDS` (`scripts/ownFolderCoverage.ts`).
- [ ] `docs/design/architecture-test-seams-recording.md` describes the seam and what stays in `test/scripts/` and `test/app/`, linked from `architecture-test-seams.md`.
- [ ] The spec's Testing Decisions section points to the new seam doc.

### Blocked by

- 1
- 2

---

## 7: Resumed, parallel and subagent sessions record each turn once, on the right ticket

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

A session's turns are recorded once however it ran. A resumed session records only turns past its cursor. A response is counted once by `requestId` across every session read, not just its own ([ADR 0011](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md)). Recording runs whole in one of the outbox's turns, a lock file that no longer holds after 10 s, so two hooks ending at once never record a response twice.

A subagent's turns count with the session that ran it, and on the ticket of the branch it ran on: a turn's ticket is first the `worktreeBranch` from the subagent's `agent-<id>.meta.json`, then its `gitBranch` ([ADR 0010](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0010-a-turn-finds-its-ticket-from-what-is-on-disk.md)). A meta file that is missing or isn't JSON, or names a worktree but no `worktreeBranch`, holds that subagent's turns. A subagent file's turns take its session's id in their run ids. A held turn is not a turn with no ticket: a turn neither branch names a ticket for is recorded with no ticket, while a held one waits for a later read.

### Acceptance criteria

- [ ] At `test/recording/`, with the outbox in a real temp folder, a resumed session records only turns past its cursor; a `requestId` seen in another session isn't recorded again.
- [ ] Two hooks at once on the same temp-folder outbox never record a response twice; a lock older than 10 s is taken over.
- [ ] With fixtures: a worktree subagent on `agent/486-…` records on [#486](https://github.com/random11235/forecaster-next-gen/issues/486) while its session runs on `spec/228`.
- [ ] A missing, non-JSON, or branchless-worktree meta file holds the subagent's turns, retried on each later read.
- [ ] A subagent naming no worktree goes by its `gitBranch`.
- [ ] A worktree subagent whose branch names no ticket lands on the session's ticket, and is recorded with no ticket when the session's branch names none either.

### Blocked by

- 6

---

## 8: Turn on recording from the Recording usage page

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

The tracer bullet's second half: a developer turns recording on with one click. The page becomes [#494](https://github.com/random11235/forecaster-next-gen/issues/494)'s layout: Off opens with what recording is for, why before how, then the three-step checklist (**Record on this computer**, **Post to your tickets**, optional **Write CI runs' usage to their tickets**, the last two as placeholders until 11 and 14) and **Turn on recording**. It opens a dialog previewing the exact lines added to the user's `settings.json` (`~/.claude`, or `CLAUDE_CONFIG_DIR`), with **Turn on recording** and Cancel. Confirming backs the file up as `settings.json.forecaster-backup` and adds one `SessionEnd` entry with `"timeout": 10`, naming the app's Node and the hook script by absolute paths written at install. A `settings.json` that isn't valid JSON is left alone and the page says why. Turning it on twice changes nothing. On shows when the last run was recorded and on which ticket, or that it had none, and **Stop recording**, which removes the entry and nothing else.

The app writes the hook script, and beside it the keychain's native addon (`@napi-rs/keyring`, which the script can't bundle), into its data folder (mode `0700` on macOS and Linux, `%LOCALAPPDATA%` on Windows) at each launch.

### Acceptance criteria

- [ ] At `test/app/`, install and removal on `settings.json` files the test writes: valid with other hooks kept, invalid (left alone, page says why), and already installed (unchanged).
- [ ] The entry names Node and the script by absolute paths, never `~` or `node` from `PATH`, and carries `"timeout": 10`.
- [ ] Stop recording leaves the file as it was before turning on, the entry's removal aside.
- [ ] The script and the addon beside it are rewritten at launch, in a folder only the user can write.
- [ ] Ending a real Claude Code session on a ticket's branch records it in the outbox on that ticket, and one on `main` records it with no ticket (checked by hand, recorded in the PR).
- [ ] Turning on is a POST from the page alone; a GET only opens the dialog ([`architecture-security.md`](https://github.com/random11235/forecaster-next-gen/blob/main/docs/design/architecture-security.md)).
- [ ] `cost-screens.md` and `architecture-security.md` describe the page and the install.
- [ ] Demo: screenshots of the page Off, the Turn on recording dialog, On, and settings.json not valid JSON.

### Blocked by

- 6

---

## 9: The app sweeps past sessions and counts waiting records at once

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

Turning recording on also records the sessions Claude Code still keeps on disk, under the same rules, and the dialog counts them first (tickets and sessions, sessions with no ticket among them, back to the oldest). Whenever it starts, the app sweeps every session with turns past its cursor in Claude Code's `projects/` folder (under `CLAUDE_CONFIG_DIR` where set), oldest session first, so sessions the hook missed are recorded. `cleanupPeriodDays` is left alone.

This copy of the app then counts its outbox's waiting records with the tracker's, under the same reading rules, so the developer's own runs count before they're posted. `app/`'s wiring reads the waiting records through `recording/` and hands them to `cost/` through the costing port (`forecast/costingPort.ts`), keyed by run id, each with its optional ticket ref (a GitHub number or a Jira key), so `cost/` imports nothing new. The port groups the records by ticket for measured usage and spent so far. Records with no ticket stay out of that per-ticket view, but the port keeps them and counts them. The connector reads those tickets (`id`, `url`, `finishedAt`) even when they carry no marked comment yet, so a ticket whose only records are waiting still counts. This ticket owns that read: it widens `markedTickets` or adds a read by refs, whichever `/tdd` shows is smaller. A record both waiting and on its ticket has one run id and counts once.

The past-session count is `recording/`'s behaviour, tested at `test/recording/` through its entry points; `test/app/` keeps only the dialog's wiring.

### Acceptance criteria

- [ ] At `test/recording/`, through `recording/`'s entry points, the count of past sessions and tickets, back to the oldest, from fixtures; at `test/app/`, the dialog shows it.
- [ ] Confirming records them; cancelling records nothing.
- [ ] The sweep at start records sessions past their cursors, oldest first, and records nothing twice beside the hook.
- [ ] `CLAUDE_CONFIG_DIR` moves both `settings.json` and `projects/`.
- [ ] At Seam D, waiting records handed through the costing port by run id read with the tracker's: a run id in both counts once.
- [ ] A waiting record with no ticket is in no ticket's measured usage or spent so far, and the port still counts it.
- [ ] At Seam C, each connector reads tickets by ref with their `id`, `url` and `finishedAt`, a ticket with no marked comment included.
- [ ] A ticket whose only records are waiting counts in measured usage and spent so far.
- [ ] A record waiting in the outbox counts in measured usage and spent so far before it's posted.
- [ ] `cost/` imports nothing from `recording/`; `lint:boundaries` passes.
- [ ] Demo: screenshots of the Turn on recording dialog with its past-session count.
- [ ] Demo: screenshots of Agent setups' measured usage before and after a session's record arrives in the outbox.

### Blocked by

- 4
- 8

---

## 10: Save a recording token the hook can read without a prompt

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

**Post to your tickets** asks for a **recording token**: why posting, why a token of its own, which token to make, and the field with Save beside it. It is kept in the OS keychain through `secrets/` under a service of its own, keyed by team, stored so the hook's read never prompts. GitHub takes a fine-grained `github_pat_` token only, and the page says what else it can do and refuses the connection's own token; Jira takes a scoped API token with its account's email ([ADR 0014](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md)). A keychain read that would prompt, or takes over 1 s, counts as failed; what the hook then does with its records is in 11.

The hook reads the keychain through `@napi-rs/keyring`, the native addon 8 ships beside the script and 12's sha256 check covers. [ADR 0014](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md) speaks of the script alone, so this ticket's PR proposes a matching amendment, for Ralph to accept or reject.

### Acceptance criteria

- [ ] The token is never in settings, the script, the outbox, an environment variable, a command line, a log or the page.
- [ ] A token that isn't `github_pat_`, or is the connection's own, is refused with why.
- [ ] Neither the hook nor the app reads `gh`'s sign-in or runs `gh`.
- [ ] A keychain read on macOS, Windows and Linux never prompts (checked by hand, recorded in the PR).
- [ ] `architecture-security.md` describes the token.
- [ ] The PR proposes an amendment to [ADR 0014](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md) for the addon beside the script and the sha256 check covering both.
- [ ] Demo: screenshots of Post to your tickets asking for a token.
- [ ] Demo: screenshots of the hook unable to read the token.

### Blocked by

- 8

---

## 11: Records post to their tickets, and a refused one waits

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

At session end, after recording, the hook posts every waiting record that names a ticket with the recording token, oldest first, through 3's comment-posting entry point: no post started after 5 s, none waited on past 3 s, both kept by the clock and an abort at the deadline, exit 0 ([ADR 0013](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0013-the-hook-posts-the-outbox-when-a-session-ends.md)). The app posts the outbox when it starts and whenever a record arrives. A record leaves the outbox only when its ticket accepts it. A 401, or a 403 that isn't a rate limit, stops posting until the next session ends; a rate limit is a post that didn't go. What went wrong goes into the outbox's `problems.json`, and **Post to your tickets** shows one line: every record with a ticket on its ticket, records waiting, the tracker unreachable (with **Post now**), or the token refused (the step opens again).

A ticket that refuses its record keeps it, and the rest go on; the page names the ticket with the tracker's answer and offers **Post again** and **Remove**, which asks first, the only way a record leaves the outbox unposted. When the hook can't read the token (see 10), it leaves its records waiting for the app, and the page says the hook couldn't read the token.

Posting stays ticket-only. A record with no ticket is never posted: it stays in the outbox on the developer's machine, and the posting line doesn't count it as waiting. [ADR 0014](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md)'s narrow token is unchanged. A shared store for usage with no ticket is left to [stage 4](staged-token-costing.md) and its own ADR.

### Acceptance criteria

- [ ] At `test/recording/`, with a fake keychain and an injected transport: 2xx removes the record; 401 and non-rate-limit 403 stop posting; a rate limit leaves the record; silence keeps it; reposting a record whose answer never came posts the same run id.
- [ ] The hook keeps its time limits, judged by the injected clock and enforced by aborting the post, and exits 0 on every answer.
- [ ] At `test/recording/`, a 404 keeps its record and the next records still post.
- [ ] At `test/recording/`, a record with no ticket is never sent to the transport, stays in the outbox, and isn't counted as waiting.
- [ ] At `test/app/`, Post again retries the record; Remove asks, then removes it from the outbox.
- [ ] `architecture-security.md` describes the posting.
- [ ] Demo: screenshots of Post to your tickets all posted, records waiting, unreachable with Post now, and token refused.
- [ ] Demo: screenshots of a ticket refusing its record, and the Remove confirmation.
- [ ] A keychain read that fails or would prompt leaves the records waiting, and `problems.json` says so.

### Blocked by

- 3
- 10

---

## 12: The page catches recording that broke or an outbox that's out of date

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

**Record on this computer** shows when recording has broken: the entry taken out of `settings.json`, or without its `timeout`, or with a lower one (the install step opens again, previewing the corrected lines); the script or the keychain addon beside it changed on disk (before rewriting them at launch, the app compares each with the sha256 it last wrote, and the page warns of the change and when it was found, with the path and sha256 in its details); the script, the addon or their folder writable by others (tightened, or where it can't be, the page says so and the install step opens again); or its Node gone ([ADR 0014](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md)).

The outbox's files also keep up with the app. A file whose version is newer than a reader knows stops it: the hook writes and posts nothing and exits 0, leaving its session to a newer app's sweep, and the page says to update the app. The app migrates older versions when it starts, before it rewrites the script and the addon. A session's file is removed once none of its transcripts' paths exists, judged by the paths themselves, never by where the sweep looks. The outbox lives where reinstalling the app doesn't remove it.

### Acceptance criteria

- [ ] At `test/app/`, each broken state from `settings.json` files and script folders the test writes: entry removed, no `timeout`, a lower `timeout`, script changed, addon changed, folder writable by others, Node gone.
- [ ] Putting the entry back previews the corrected lines and keeps the rest of the file.
- [ ] A folder writable by others is tightened where it can be.
- [ ] At `test/recording/`, a newer-version file in a real temp-folder outbox makes the hook write and post nothing and exit 0.
- [ ] At `test/app/`, the page says to update the app; the app migrates an older file at start, before rewriting the script and the addon.
- [ ] A session's file goes once its transcripts are gone, and stays while any exists, wherever the sweep looks.
- [ ] Demo: screenshots of each broken state.
- [ ] Demo: screenshots of the page saying to update the app.

### Blocked by

- 8

---

## 13: The page counts what wasn't recorded or has no ticket, and shows other ways to record

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

**Record on this computer**, once on, counts what wasn't recorded: turns held by Claude Code version, lines lost, and tickets worked with mixed setups and not counted for any. Apart from those, it counts the records with no ticket, shown as recorded, kept on this computer and never posted, not as missed. The command-line recorder moves under **Other ways to record**, collapsed, on every state. Agent setups' 03 Usage per ticket hint says cache reads often run to several million a ticket. The browser build has no recording page: it says recording needs the app.

The not-recorded counts (held turns by Claude Code version, lines lost) and the count of records with no ticket are `recording/`'s behaviour, tested at `test/recording/` through its entry points; `test/app/` keeps only the page's wiring.

### Acceptance criteria

- [ ] At `test/recording/`, through `recording/`'s entry points, each count from a temp-folder outbox and transcript fixtures, held turns grouped by Claude Code version; at `test/app/`, the page shows them.
- [ ] The mixed-setups count agrees with Agent setups' (4).
- [ ] Records with no ticket show as recorded with no ticket, apart from the not-recorded counts.
- [ ] Demo: screenshots of the On state with each count.
- [ ] Demo: screenshots of the browser build.

### Blocked by

- 4
- 8

---

## 14: Record CI runs with one pasted GitHub Actions step

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

A team that runs agents in GitHub Actions pastes one step after its agent's step, `if: always()`. It downloads the recorder from the release that showed it, pinned by version, checks its sha256, and runs it over the runner's transcripts with the job's token (`issues: write`), recording into a temporary outbox, through the same code path as the hook. A turn's ticket is its `worktreeBranch`, its `gitBranch`, else the step's `issue` input, else `GITHUB_HEAD_REF` ([ADR 0010](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0010-a-turn-finds-its-ticket-from-what-is-on-disk.md)). A turn none of them names is recorded with no ticket. Posting is ticket-only, so such a record is never posted, and it goes with the runner's temporary outbox; the step's log says how many it left unposted. The ticket rule is `recording/`'s behaviour, tested at `test/recording/`; `test/scripts/` runs the built recorder once. It never fails the build: a failure is a warning. The release publishes the recorder with its sha256, as an immutable release with a build attestation (checked 2026-12-19). **Write CI runs' usage to their tickets** shows the step, with the release, version and sha256 filled in, until CI records; then one status line.

### Acceptance criteria

- [ ] At `test/recording/`, through `recording/`'s entry points, with runner-shaped fixtures (detached `HEAD`): the `issue` input, then `GITHUB_HEAD_REF`, decide the ticket; with neither, the turn is recorded with no ticket and not posted.
- [ ] A response is counted once within the job, through its temporary outbox; the step posts through `recording/` with the job's token.
- [ ] At `test/scripts/`, the built recorder runs once with Node over runner-shaped fixtures.
- [ ] Every failure ends in a warning and exit 0.
- [ ] The release ships the recorder and its sha256, and the page's step names them.
- [ ] The sha256 is written into the step the page gives, never fetched at run time; the step needs no network or auth beyond the download, and doesn't depend on `gh`.
- [ ] The repo has immutable releases turned on ([GA 2025-10-28](https://docs.github.com/en/code-security/supply-chain-security/understanding-your-software-supply-chain/immutable-releases)), and the release job publishes the recorder as a draft, then publishes, so its assets lock.
- [ ] The release job attests the recorder with [`actions/attest@v4`](https://github.com/actions/attest), adding `id-token: write` and `attestations: write` to that job only.
- [ ] Every action the step and the release job use is pinned by full commit SHA ([GitHub's guidance](https://docs.github.com/en/actions/reference/security/secure-use)).
- [ ] The page and `cost-screens.md` offer `gh release verify-asset` and `gh attestation verify --signer-workflow` as optional checks.
- [ ] The hand check on a real runner records whether `gh attestation verify` works with another org's default `GITHUB_TOKEN`.
- [ ] A real runner records a run on its ticket (checked by hand, recorded in the PR).
- [ ] Demo: screenshots of the CI step before CI records, and its status line after.

### Blocked by

- 3
- 6
- 8

---

## 15: The Forecaster skill turns recording on from Claude Code

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

On the Off page, right after the CI step and as wide as the steps, the page offers a Claude Code skill to copy into `~/.claude/skills/`, written by this copy of the app with its own local address and the CI step's release, version and sha256. Asked to turn on recording, Claude opens that address's Recording usage page with its **Turn on recording** dialog open, for the developer to confirm there, or says to start the app if it isn't answering; and it adds the CI step to the team's workflow as a change for them to commit. It installs nothing and posts nothing.

### Acceptance criteria

- [ ] At `test/app/`, the skill's text carries this app's address and the CI step's release, version and sha256.
- [ ] A GET of the address the skill opens shows the page with the dialog open, and turns nothing on.
- [ ] The skill says to start the app when the address doesn't answer.
- [ ] Asking Claude with the skill installed opens the dialog and adds the CI step (checked by hand, recorded in the PR).
- [ ] Demo: screenshots of the Off page with the skill block, and the dialog opened from the skill's address.

### Blocked by

- 9
- 14

---

## 16: ccusage parity

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

Forecaster's transcript reading gives the same per-session totals as ccusage on the same transcripts, without depending on ccusage. Every turn is recorded, with a ticket or none, so a session's total takes its records with no ticket too. Take ccusage's documented edge cases (its Claude adapter README and dedupe rules) as fixtures for the reader. Where Forecaster deliberately differs, such as holding malformed lines ([ADR 0009](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md)) or taking the last line's tokens where ccusage keeps the copy with the most ([ADR 0011](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md)), the fixture says so.

### Acceptance criteria

- [ ] The reader's tests include a fixture for each ccusage edge case, each citing its source.
- [ ] Each deliberate difference from ccusage is a named test with the ADR it follows.
- [ ] The PR shows per-session totals for a few real sessions beside `ccusage claude session --json --offline`, run by hand, with any gap explained, one of them a session with turns on `main`.
- [ ] No runtime or dev dependency on ccusage is added.

### Blocked by

- 7

---

## Open questions

- How does the page know CI records, to swap 14's pasted step for its status line?
- Is the spec published as [#489](https://github.com/random11235/forecaster-next-gen/issues/489)'s body before the tickets?
- A session in a repo no team connects to still writes nothing (user story 15). If costing is independent of tickets, should those sessions be recorded with no ticket too? Kept as it is for now.
- Records with no ticket stay in the outbox for good, as nothing posts them. Is **Remove** (11) the only way out, or do they age out, and when?
- In CI, a record with no ticket goes with the runner's temporary outbox (14). Is that loss acceptable until [stage 4](staged-token-costing.md)'s shared store?
- Does a record with no ticket enter the reading order of 4 (`S` left out beside `S/…`) against posted records, or only against other waiting ones?
- 14 posts through `recording/`, whose posting 11 builds, but 14 isn't blocked by 11. Is that edge missing? Not added here, as it predates this revision.

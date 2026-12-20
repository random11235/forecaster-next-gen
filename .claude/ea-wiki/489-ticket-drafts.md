# Draft tickets for [#489](https://github.com/random11235/forecaster-next-gen/issues/489): Recording usage turns on with one click

Note, 2026-12-20: user-story numbers here now cite the repo spec, `docs/specs/489-recording-usage-stories.md` at [`727208c5`](https://github.com/random11235/forecaster-next-gen/blob/727208c5665e990b551da92dadb0527d6a59dd65/docs/specs/489-recording-usage-stories.md) ([PR #593](https://github.com/random11235/forecaster-next-gen/pull/593)), not #489's older body. Its story 13 covers both the issue's story 11 (no ticket on the branch) and its story 15 (unconnected repos). That commit already rewrites story 13 and the spec's "Which sessions count" and Out of Scope for the ledger, so ticket 1 has that part done once PR #593 merges.

DRAFT, not published, revised 2026-12-20 after the [design review](489-design-review.md), whose five findings Ralph decided that day. Drawn from `docs/specs/489-recording-usage.md` and its page file on `main` (the spec [#489](https://github.com/random11235/forecaster-next-gen/issues/489)'s body will become once the owner publishes it), ADRs [0009](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md) to [0014](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md), and the map [#493](https://github.com/random11235/forecaster-next-gen/issues/493) with [#494](https://github.com/random11235/forecaster-next-gen/issues/494) to [#502](https://github.com/random11235/forecaster-next-gen/issues/502). This version merges the 19 drafts (T0 to T18) into 16 tickets of roughly equal effort.

Revised again on 2026-12-20 for Ralph's decision under [Costing without tickets](489-design-review.md#costing-without-tickets-2026-12-20): the ticket is an optional label on a usage record, not its key. Every turn is recorded. A turn whose branch names no ticket is recorded with no ticket, kept on the developer's machine and never posted. Posting stays ticket-only, under [ADR 0014](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md)'s narrow token. A shared store for usage with no ticket is left to [stage 4](staged-token-costing.md) and its own ADR.

Revised a third time on 2026-12-20 for Ralph's [decisions on the usage record format](usage-record-format.md#decisions-2026-12-20). Every recorder writes the **ledger**: one JSON line per model response, in a file per month, on the developer's machine. The ticket is an optional label on a line. The outbox becomes the ledger, plus an **export queue** of ticket comments waiting to post. Each ticket's lines export as one summed `v2` comment, with the session id hashed. Sessions in repos no team connects to are recorded too, with no ticket and no project. The ledger keeps 12 months by default, and never deletes a line that names a ticket but isn't exported yet.

On 2026-12-20 Ralph approved this list and the EA published it as sub-issues of #489, labelled `ready-for-agent` with native blocking edges: 1 [#596](https://github.com/random11235/forecaster-next-gen/issues/596), 2 [#597](https://github.com/random11235/forecaster-next-gen/issues/597), 3 [#598](https://github.com/random11235/forecaster-next-gen/issues/598), 4 [#599](https://github.com/random11235/forecaster-next-gen/issues/599), 5 [#600](https://github.com/random11235/forecaster-next-gen/issues/600), 6 [#601](https://github.com/random11235/forecaster-next-gen/issues/601), 7 [#602](https://github.com/random11235/forecaster-next-gen/issues/602), 8 [#603](https://github.com/random11235/forecaster-next-gen/issues/603), 9 [#604](https://github.com/random11235/forecaster-next-gen/issues/604), 10 [#605](https://github.com/random11235/forecaster-next-gen/issues/605), 11 [#606](https://github.com/random11235/forecaster-next-gen/issues/606), 12 [#607](https://github.com/random11235/forecaster-next-gen/issues/607), 13 [#608](https://github.com/random11235/forecaster-next-gen/issues/608), 14 [#609](https://github.com/random11235/forecaster-next-gen/issues/609), 15 [#610](https://github.com/random11235/forecaster-next-gen/issues/610), 16 [#611](https://github.com/random11235/forecaster-next-gen/issues/611). The issues, not this page, are the record from then on. Ticket comments became "usage comments" in them; #597 carries the glossary rename.

Blocked-by edges are ticket numbers; each becomes the real issue's native dependency on publishing. Every ticket gets `ready-for-agent` unless noted. Every ticket that changes the app adds its `changes/<ticket>.md`, writes its part of the design docs the spec lists (Design docs), and adds any new entry point to `TEST_SEAMS`.

Frontier at the start: 1, 2, 3.

| # | Title | Blocked by | Was |
|---|---|---|---|
| 1 | Check the transcript cases ccusage found, and propose amendments to ADRs 0009, 0010, 0011, 0013 and 0014 | None | T0 |
| 2 | Usage is a ledger line, exported to a ticket as a `v2` comment | None | T1 (reworked) |
| 3 | A connector posts a comment with a recording token | None | T2 |
| 4 | Records are read once before matching, and mixed setups count for none | 1, 2 | T3 |
| 5 | A parent's shared usage is spread over its leaves, and counts in spent so far until they finish | 4 | T4 + T5 |
| 6 | A Claude Code session's responses go into the ledger when it ends | 1, 2 | T6 (reading, branch rule, outbox, exit 0, module and boundaries) + the `test/recording/` seam |
| 7 | Resumed, parallel and subagent sessions record each response once, on the right ticket | 6 | T6 (cursor and resume, `requestId` across sessions, locks) + T7 |
| 8 | Turn on recording from the Recording usage page | 6 | T8, less its extras (moved to 13) |
| 9 | The app sweeps past sessions and counts the ledger at once | 4, 8 | T9 + T10 |
| 10 | Save a recording token the hook can read without a prompt | 8 | T11's token half + T12's failed or prompting keychain read |
| 11 | Each ticket's lines post as a comment, and a refused one waits | 3, 9, 10 | T11's posting half + T12's refused ticket, Post again and Remove |
| 12 | The page catches recording that broke, and the ledger keeps up with the app and keeps a year | 8 | T13 + T14 |
| 13 | The page counts what wasn't recorded or has no ticket, and shows other ways to record | 4, 8 | T15 + T8's extras |
| 14 | Record CI runs with one pasted GitHub Actions step | 3, 6, 8, 11 | T16 |
| 15 | The Forecaster skill turns recording on from Claude Code | 9, 14 | T17 |
| 16 | ccusage parity | 7 | T18 |

Edge added on 2026-12-20: 11 is now blocked by 9. 11 writes the export log, and the costing port that 9 wires must then skip the comments this machine exported, since their lines already count. Before 11 nothing is exported, so 9 needs no log.

Retention sits in 12, not 6. 6 writes the ledger, but it is already the largest ticket. 12 already owns the files' upkeep: versions, migration and removing old session files.

---

## 1: Check the transcript cases ccusage found, and propose amendments to ADRs 0009, 0010, 0011, 0013 and 0014

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

On 2026-12-19 a read of [ccusage](https://github.com/ccusage/ccusage)'s Claude adapter (v20.1.3) found cases the reading rules may miss. Check each against real Claude Code transcripts, as `docs/research/claude-code-recording-hook.md` did, and amend the ADRs where a case holds, before 4 and 6 build the rules in:

- `/btw` side-question files replay a parent's responses with the same message id and a new `requestId`, cache reads included ([ccusage #913](https://github.com/ccusage/ccusage/issues/913)). Deduping by `requestId` alone would count them twice ([ADR 0011](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md)). This settles Claude Code's response key: `requestId`, or `message.id` with `requestId`.
- Advisor usage sits in `message.usage.iterations` under its own model, which reading the top-level counts misses ([ADR 0009](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md)).
- After auto-compact, Claude Code copies a response with zeroed top-level counts.
- Agent SDK forks mark copied entries with `forkedFrom.sessionId`.

The PR also writes down Ralph's decisions of 2026-12-20: the ticket is an optional label, and usage is recorded in a ledger ([usage-record-format](usage-record-format.md#decisions-2026-12-20)). It proposes amending five ADRs to the ledger:

- [ADR 0009](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md): read each turn's `timestamp` too. Write one ledger line per response, not a record per run past the cursor.
- [ADR 0010](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0010-a-turn-finds-its-ticket-from-what-is-on-disk.md): the ticket is a label. A turn none of its rules gives a ticket for is recorded with no ticket. That covers `main`, a detached `HEAD`, and a worktree subagent whose branch names none in a session whose branch names none. A session in a repo no team connects to is recorded with no ticket and no project. The order of the rules stays.
- [ADR 0011](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md): the ledger's ids replace the outbox's `requestId` set. The `S` against `S/…` rule moves to run lines against response lines. A `v2` run id carries the session id hashed, so a `v1` run id is hashed the same way before the two are compared.
- [ADR 0013](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0013-the-hook-posts-the-outbox-when-a-session-ends.md): the hook writes the ledger, then posts the export queue. The outbox narrows to the export queue, the export log and `problems.json`.
- [ADR 0014](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md): the hook may write the ledger. Add the list of what never goes on a line, the hashing on export, and that there is no machine id before stage 4.

[ADR 0012](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0012-shared-usage-is-spread-over-its-parents-finished-leaves.md) stands. It applies to lines grouped by ticket as it did to comments.

The PR narrows [#489](https://github.com/random11235/forecaster-next-gen/issues/489)'s user story 13: turns on a branch that names no ticket are recorded with no ticket, kept on the developer's machine, never posted, and counted on the page, and sessions in repos no team connects to are recorded the same way, not left unrecorded.

The ADR changes are decisions for the owner: the PR proposes them, and the owner accepts or rejects each.

### Acceptance criteria

- [ ] Each case is confirmed or ruled out on a real transcript, with the Claude Code version, in the research note.
- [ ] The research note says which response key Claude Code needs, from the `/btw` check.
- [ ] Each confirmed case has a proposed change to [ADR 0009](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md) or [ADR 0011](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md), and the spec's reading rules match.
- [ ] Each confirmed case has a redacted transcript fixture that 4, 6 and 7 can test against.
- [ ] The PR proposes the ledger amendments to ADRs [0009](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md), [0010](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0010-a-turn-finds-its-ticket-from-what-is-on-disk.md), [0011](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md), [0013](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0013-the-hook-posts-the-outbox-when-a-session-ends.md) and [0014](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md), each in its rule and its Consequences.
- [ ] The PR narrows user story 13 of [#489](https://github.com/random11235/forecaster-next-gen/issues/489), and the spec's "Which ticket" note and its out-of-scope list match.

### Blocked by

None (can start immediately).

---

## 2: Usage is a ledger line, exported to a ticket as a `v2` comment

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

Prefactor for every recorder. Usage is recorded as **ledger lines**, version 1. A line is one model response, one JSON object in JSON Lines, UTF-8, with keys in a fixed order. So the same response is the same bytes. The fields are those in [usage-record-format](usage-record-format.md#the-fields). Keys follow OpenTelemetry's gen-ai names where the meaning matches. Forecaster's own keys sit under `forecaster.`. Token counts take OpenTelemetry's meanings: input includes both cache kinds, and output includes reasoning. `cost/` prices uncached input as input less cache read and cache write. The ticket, `forecaster.ticket`, is an optional label with tracker, project and ref. The model id is kept as the agent wrote it, and normalised when read. The repo publishes the line's JSON Schema, version 1, beside `cost-usage-records.md`.

A ticket's lines export as a comment under a second marker, `Forecaster usage record v2` with `"version": 2`. The comment sums tokens per model and keeps harness and effort. Its effort may be `null`. Its run id is `<session id hash>/<uuid>`, with the session id hashed by sha256. A line with no ticket never exports. A `v2` comment read from a ticket belongs to that ticket. A `v1` record, the command-line recorder's, is unchanged, except that its run id may no longer contain `/`. Reading records reads comments under both markers. So a team's copy of the app sees `v2` comments as soon as any are posted. A copy from before this reads only `v1`, so it counts too little, never twice ([ADR 0011](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md)). A record with no effort matches no agent setup, but its tokens still count toward its ticket ([ADR 0009](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md)).

Keep the format free of harness knowledge. Building a line from a transcript belongs to the recording module (6), not the format ([#470](https://github.com/random11235/forecaster-next-gen/issues/470)).

### Acceptance criteria

- [ ] At Seam D, ledger lines round-trip byte for byte, with a ticket and with none, and with each optional field absent.
- [ ] Every line the format writes is valid under the JSON Schema, version 1, and the schema refuses keys it doesn't name.
- [ ] A line missing a required field, or whose cache counts exceed its input, is refused as unreadable.
- [ ] A line of a newer version than the reader knows is held, not dropped, and counted as held.
- [ ] `cost/` prices a line's uncached input as its input less both cache kinds.
- [ ] The `v2` export of a ticket's lines sums tokens per model and keeps harness and effort. Its run id is a sha256 hash, a `/` and a uuid, and the session id appears nowhere in the comment.
- [ ] A line with no ticket can't be exported.
- [ ] A `v2` comment whose run id isn't a hash, a `/` and a uuid is refused as unreadable, and so is a `v1` record whose run id has a `/`.
- [ ] A `v2` comment on a ticket that names another ticket is refused as unreadable.
- [ ] Records under both markers are read from the tracker's marked comments, and each kind counts.
- [ ] A record with no effort matches no setup and appears in Agent setups' unmatched runs, its tokens counting toward its ticket.
- [ ] Records the command-line recorder writes are byte for byte what it writes today.
- [ ] `cost-usage-records.md` describes the ledger line, its schema, both markers and the optional ticket. The glossary's **Usage record** gains the ledger line, through `/domain-modeling`.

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

Reading records follows the spec's one order ("Run ids and reading records"): a record `S` is left out wherever a record `S/…` was read, on any ticket; then a run id counts once, a run posted on a leaf and its parent counting on the leaf; then records are matched to agent setups. A `v2` run id starts with the session id's hash (2), so a `v1` run id `S` is hashed the same way before it is compared. Today's two dedupes (in measured usage after matching, and in reading records) become this one, before matching. A finished ticket whose records span more than one model (each record's main model) or effort is measured for no setup, and Agent setups says how many tickets were "worked with mixed setups and not counted for any"; spent so far still prices them. A record with no effort is judged by its model alone.

### Acceptance criteria

- [ ] At Seam D, through canned marked comments: `S` is left out beside a `v2` run id that starts with `S`'s hash, on the same ticket or another.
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

## 6: A Claude Code session's responses go into the ledger when it ends

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

The tracer bullet's first half, and the new module `recording/`. A hook script, given `SessionEnd`'s stdin, records its session's responses past the session's cursor into this computer's **ledger**: one line per response (2), in the month file of the response's `time`, such as `usage/2026-12.jsonl`. It posts nothing yet. It goes through `recording/`'s entry points only, passing the folder and the clock. Resumed, parallel and subagent sessions are made right in 7.

- **Reading** ([ADR 0009](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md)): only each assistant entry's `message.model`, `message.id`, `requestId`, `timestamp`, the four token counts, `gitBranch`, `version` and `effort`. A missing field holds the turn: the cursor stops there and later reads retry. `<synthetic>` is dropped. A cut-off last line waits. A non-JSON line before the last is skipped and counted lost. Effort is `effort`, never `perTurnEffort`. A response with none is recorded with `null`.
- **Once** ([ADR 0011](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md)): a line's id is `claudeCode:` plus the sha256 of the response key 1 settles. A response is written once, with its last line's tokens.
- **Which ticket** ([ADR 0010](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0010-a-turn-finds-its-ticket-from-what-is-on-disk.md)): a turn's `gitBranch`, by the branch rule (first number at the start or after a `/` on GitHub, when `remote.origin.url` is the connected repo; the first `KEY-123` of a connected Jira project). A turn whose branch names no ticket, such as `main` or a detached `HEAD`, is recorded with no ticket. A session in a repo no team connects to is recorded with no ticket and no project. Both are as 1 proposes for ADR 0010.
- **Never on a line**: prompt or response content, tool names and arguments, file paths, `cwd`, the branch, the remote URL, hostnames, OS user names, emails, and account or organisation ids. The branch is read, never kept.
- **The folder** lives in the app's data folder, outside any repo and Claude Code's folder, where reinstalling the app doesn't remove it. It holds `usage/` (the ledger, append-only), `sessions/` (cursors) and `teams.json` (written by the app). `sessions/` and `teams.json` are each written whole with their own `"version": 1`, read strictly. 11 adds the export queue and export log. 12 owns the folder's upkeep and retention.
- The hook exits 0 whatever happens, and reads and writes nothing beyond what [ADR 0014](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md) lists, as 1 proposes to amend it.
- The dependency rule: `recording/` imports `cost/usageRecord.ts`; `scripts/` and `app/` import `recording/`. The app writes `teams.json` from its connections.
- **A new test seam**: `recording/`'s logic is tested in a new `test/recording/` folder through its entry points, with the folder in a real temp folder (never in memory, so locks, appends, write-then-rename and file versions are tested as they run), a clock and transcript fixtures. Counts, held turns and the ticket rules, the CI's included, are `recording/`'s behaviour and are tested there. `test/scripts/` keeps only the built hook and the built CI recorder, each run once with Node. `test/app/` keeps install and removal, the page's states and the app's wiring.
- **`recording/`'s interface**, as the [design review](489-design-review.md) sketched it and the ledger reshapes it. A sketch to refine under `/tdd`, not a contract:

  ```ts
  openRecording({ folder: string, clock, token?: (team) => Promise<string | undefined>, transport? }): Recording
  // Recording:
  record(from: { transcript } | { projects } | { ci }, { dryRun? })
  lines(range?)
  export(limits, only?)
  queued()
  remove(runId)
  status()
  migrate()
  prune()
  setTeams(teams)
  ```

  The harness seam stays inside `recording/`: a harness-neutral turn with an opaque response key, not exported until a second adapter exists.

### Acceptance criteria

- [ ] At `test/recording/`, through `recording/`'s entry points (transcript fixtures in the shapes [#495](https://github.com/random11235/forecaster-next-gen/issues/495) recorded, a real temp folder, a clock): held, synthetic, cut-off, non-JSON and copied-across-files lines behave as above.
- [ ] Each response gives one line, valid under 2's schema, in the month file of its `time`.
- [ ] A session switching branches labels each line with its branch's ticket. Lines on `main` or `HEAD` carry no ticket.
- [ ] A session in an unconnected repo is recorded with no ticket and no project.
- [ ] No line carries anything from the never list. The test checks every key of every line.
- [ ] The hook exits 0 on every failure, including a ledger it can't write.
- [ ] The built hook runs once with Node in its test at `test/scripts/`, given `SessionEnd`'s stdin, as `recordUsage.test.ts` runs the recorder.
- [ ] `npm run lint:boundaries` enforces `recording/`'s rule. `src/README.md`, `.dependency-cruiser.cjs` and `architecture-dependency-rules.md` say it. The glossary gains the hook's terms (held turn, cursor, sweep, ledger) through `/domain-modeling`.
- [ ] `recording` is added to `TEST_SEAMS` in `test/testSeams.test.ts`, with a threshold in `OWN_FOLDER_THRESHOLDS` (`scripts/ownFolderCoverage.ts`).
- [ ] `docs/design/architecture-test-seams-recording.md` describes the seam and what stays in `test/scripts/` and `test/app/`, linked from `architecture-test-seams.md`.
- [ ] The spec's Testing Decisions section points to the new seam doc.

### Blocked by

- 1
- 2

---

## 7: Resumed, parallel and subagent sessions record each response once, on the right ticket

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

A session's responses are recorded once however it ran. A resumed session records only turns past its cursor. The ledger is the memory: a writer skips a response whose id is already in it, whichever session or month file holds it ([ADR 0011](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md)). Recording runs whole in one of the folder's turns, a lock file that no longer holds after 10 s. So two hooks ending at once never record a response twice.

A subagent's turns count with the session that ran it, and on the ticket of the branch it ran on. A turn's ticket is first the `worktreeBranch` from the subagent's `agent-<id>.meta.json`, then its `gitBranch` ([ADR 0010](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0010-a-turn-finds-its-ticket-from-what-is-on-disk.md)). A meta file that is missing or isn't JSON, or names a worktree but no `worktreeBranch`, holds that subagent's turns. A subagent file's lines take its session's id as their conversation id. A held turn is not a turn with no ticket. A turn neither branch names a ticket for is recorded with no ticket, while a held one waits for a later read.

### Acceptance criteria

- [ ] At `test/recording/`, with a real temp folder, a resumed session records only turns past its cursor.
- [ ] A response whose id is already in the ledger, from another session or another month's file, isn't written again.
- [ ] Two hooks at once on the same temp folder never record a response twice; a lock older than 10 s is taken over.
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

The tracer bullet's second half: a developer turns recording on with one click. The page becomes [#494](https://github.com/random11235/forecaster-next-gen/issues/494)'s layout: Off opens with what recording is for, why before how, then the three-step checklist (**Record on this computer**, **Post to your tickets**, optional **Write CI runs' usage to their tickets**, the last two as placeholders until 11 and 14) and **Turn on recording**. It opens a dialog previewing the exact lines added to the user's `settings.json` (`~/.claude`, or `CLAUDE_CONFIG_DIR`), with **Turn on recording** and Cancel. Confirming backs the file up as `settings.json.forecaster-backup` and adds one `SessionEnd` entry with `"timeout": 10`, naming the app's Node and the hook script by absolute paths written at install. A `settings.json` that isn't valid JSON is left alone and the page says why. Turning it on twice changes nothing. On shows when the last run was recorded and on which ticket, or that it had none, and **Stop recording**, which removes the entry and nothing else. Stopping leaves the ledger as it is.

The app writes the hook script, and beside it the keychain's native addon (`@napi-rs/keyring`, which the script can't bundle), into its data folder (mode `0700` on macOS and Linux, `%LOCALAPPDATA%` on Windows) at each launch.

### Acceptance criteria

- [ ] At `test/app/`, install and removal on `settings.json` files the test writes: valid with other hooks kept, invalid (left alone, page says why), and already installed (unchanged).
- [ ] The entry names Node and the script by absolute paths, never `~` or `node` from `PATH`, and carries `"timeout": 10`.
- [ ] Stop recording leaves the file as it was before turning on, the entry's removal aside.
- [ ] The script and the addon beside it are rewritten at launch, in a folder only the user can write.
- [ ] Ending a real Claude Code session on a ticket's branch writes ledger lines on that ticket, and one on `main` writes lines with no ticket (checked by hand, recorded in the PR).
- [ ] Turning on is a POST from the page alone; a GET only opens the dialog ([`architecture-security.md`](https://github.com/random11235/forecaster-next-gen/blob/main/docs/design/architecture-security.md)).
- [ ] `cost-screens.md` and `architecture-security.md` describe the page and the install.
- [ ] Demo: screenshots of the page Off, the Turn on recording dialog, On, and settings.json not valid JSON.

### Blocked by

- 6

---

## 9: The app sweeps past sessions and counts the ledger at once

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

Turning recording on also records the sessions Claude Code still keeps on disk, under the same rules. The dialog counts them first: tickets and sessions, sessions with no ticket among them, back to the oldest. Whenever it starts, the app sweeps every session with turns past its cursor in Claude Code's `projects/` folder (under `CLAUDE_CONFIG_DIR` where set), oldest session first, so sessions the hook missed are recorded. `cleanupPeriodDays` is left alone.

This copy of the app then counts its ledger's lines with the tracker's comments, under the same reading rules. So the developer's own runs count as soon as they're recorded. `app/`'s wiring reads the lines through `recording/` and hands them to `cost/` through the costing port (`forecast/costingPort.ts`). So `cost/` imports nothing new. The port groups lines by ticket for measured usage and spent so far. Lines with no ticket stay out of that per-ticket view, but the port keeps them and counts them. The connector reads the tickets the lines name (`id`, `url`, `finishedAt`) even when they carry no marked comment yet. So a ticket whose only usage is in the ledger still counts. This ticket owns that read: it widens `markedTickets` or adds a read by refs, whichever `/tdd` shows is smaller. 11 adds the export log, and with it the rule that a comment this machine exported doesn't count twice.

The past-session count is `recording/`'s behaviour, tested at `test/recording/` through its entry points; `test/app/` keeps only the dialog's wiring.

### Acceptance criteria

- [ ] At `test/recording/`, through `recording/`'s entry points, the count of past sessions and tickets, back to the oldest, from fixtures; at `test/app/`, the dialog shows it.
- [ ] Confirming records them; cancelling records nothing.
- [ ] The sweep at start records sessions past their cursors, oldest first, and records nothing twice beside the hook.
- [ ] `CLAUDE_CONFIG_DIR` moves both `settings.json` and `projects/`.
- [ ] At Seam D, ledger lines handed through the costing port count toward their ticket's measured usage and spent so far, grouped by ticket.
- [ ] A line with no ticket is in no ticket's measured usage or spent so far, and the port still counts it.
- [ ] At Seam C, each connector reads tickets by ref with their `id`, `url` and `finishedAt`, a ticket with no marked comment included.
- [ ] A ticket whose only usage is in the ledger counts in measured usage and spent so far.
- [ ] `cost/` imports nothing from `recording/`; `lint:boundaries` passes.
- [ ] Demo: screenshots of the Turn on recording dialog with its past-session count.
- [ ] Demo: screenshots of Agent setups' measured usage before and after a session's lines arrive in the ledger.

### Blocked by

- 4
- 8

---

## 10: Save a recording token the hook can read without a prompt

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

**Post to your tickets** asks for a **recording token**: why posting, why a token of its own, which token to make, and the field with Save beside it. It is kept in the OS keychain through `secrets/` under a service of its own, keyed by team, stored so the hook's read never prompts. GitHub takes a fine-grained `github_pat_` token only, and the page says what else it can do and refuses the connection's own token; Jira takes a scoped API token with its account's email ([ADR 0014](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md)). A keychain read that would prompt, or takes over 1 s, counts as failed; what the hook then does with its export queue is in 11.

The hook reads the keychain through `@napi-rs/keyring`, the native addon 8 ships beside the script and 12's sha256 check covers. [ADR 0014](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md) speaks of the script alone, so this ticket's PR proposes a matching amendment, for Ralph to accept or reject.

### Acceptance criteria

- [ ] The token is never in settings, the script, the ledger, the export queue, an environment variable, a command line, a log or the page.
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

## 11: Each ticket's lines post as a comment, and a refused one waits

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

At session end, after recording, the hook exports. For each ticket with lines not yet exported, it adds one summed `v2` comment (2) to the **export queue**, for that session's new lines. An export never sums lines from two month files. It then posts the queue with the recording token, oldest first, through 3's comment-posting entry point: no post started after 5 s, none waited on past 3 s, both kept by the clock and an abort at the deadline, exit 0 ([ADR 0013](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0013-the-hook-posts-the-outbox-when-a-session-ends.md)). The app exports and posts when it starts and whenever lines arrive. A comment leaves the queue only when its ticket accepts it. A 401, or a 403 that isn't a rate limit, stops posting until the next session ends. A rate limit is a post that didn't go. What went wrong goes into `problems.json`. **Post to your tickets** shows one line: every ticket's lines posted, comments waiting, the tracker unreachable (with **Post now**), or the token refused (the step opens again).

The machine keeps an **export log**, one file per month beside the ledger's: each comment's run id and the ledger ids it summed. A line counts as exported once its ticket accepts its comment. The costing port (9) skips a comment whose run id is in the log, since its lines already count. When a month's files are deleted (12), its export log goes with them, so its posted comments count from the tracker again.

A ticket that refuses its comment keeps it, and the rest go on. The page names the ticket with the tracker's answer and offers **Post again** and **Remove**. Remove asks first, and is the only way a comment leaves the queue unposted. Its lines stay in the ledger and still count on this machine. When the hook can't read the token (see 10), it leaves the queue for the app, and the page says the hook couldn't read the token.

Posting stays ticket-only. A line with no ticket is never exported, and the posting line doesn't count it as waiting. [ADR 0014](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md)'s narrow token is unchanged. A shared store for usage with no ticket is left to [stage 4](staged-token-costing.md) and its own ADR.

### Acceptance criteria

- [ ] At `test/recording/`, with a fake keychain and an injected transport: 2xx removes the comment from the queue; 401 and non-rate-limit 403 stop posting; a rate limit leaves the comment; silence keeps it; reposting a comment whose answer never came posts the same run id.
- [ ] A session's lines on one ticket export as one comment, and a session that crosses a month end exports one per month.
- [ ] The hook keeps its time limits, judged by the injected clock and enforced by aborting the post, and exits 0 on every answer.
- [ ] At `test/recording/`, a 404 keeps its comment and the next comments still post.
- [ ] At `test/recording/`, a line with no ticket is never sent to the transport, and isn't counted as waiting.
- [ ] At Seam D, a comment named in the export log doesn't count beside its lines. Once that month's ledger and export log files are deleted, the comment counts from the tracker.
- [ ] At `test/app/`, Post again retries the comment; Remove asks, then removes it from the queue, and its lines still count.
- [ ] A keychain read that fails or would prompt leaves the queue waiting, and `problems.json` says so.
- [ ] `architecture-security.md` describes the posting.
- [ ] Demo: screenshots of Post to your tickets all posted, comments waiting, unreachable with Post now, and token refused.
- [ ] Demo: screenshots of a ticket refusing its comment, and the Remove confirmation.

### Blocked by

- 3
- 9
- 10

---

## 12: The page catches recording that broke, and the ledger keeps up with the app and keeps a year

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

**Record on this computer** shows when recording has broken: the entry taken out of `settings.json`, or without its `timeout`, or with a lower one (the install step opens again, previewing the corrected lines); the script or the keychain addon beside it changed on disk (before rewriting them at launch, the app compares each with the sha256 it last wrote, and the page warns of the change and when it was found, with the path and sha256 in its details); the script, the addon or their folder writable by others (tightened, or where it can't be, the page says so and the install step opens again); or its Node gone ([ADR 0014](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md)).

The folder's files also keep up with the app. A ledger line or a file whose version is newer than a reader knows stops it: the hook writes and posts nothing and exits 0, leaving its session to a newer app's sweep, and the page says to update the app. The app migrates older versions when it starts, before it rewrites the script and the addon. A session's file is removed once none of its transcripts' paths exists, judged by the paths themselves, never by where the sweep looks.

**Retention.** The ledger keeps 12 months by default ([decision](usage-record-format.md#decisions-2026-12-20)). When it starts, the app deletes each whole month file once every day in it is more than that old. On 2026-12-20, `2025-11.jsonl` and older go, and `2025-12.jsonl` stays. Files kept per month beside the ledger, such as 11's export log, go with their month.

- Retention never deletes a line that names a ticket but isn't exported yet. That line stays until it's exported, or until someone removes it from the page (11's Remove). A month file holding such a line is kept until then.
- The number of months is one setting, read by the app and the hook. No page changes it yet; a later ticket can let the user choose.
- No writer records a response from a month already past the cutoff. So a transcript kept longer than the ledger isn't recorded again.
- Shortening the setting deletes months for good. Lengthening it can't bring back months already deleted.
- Posted comments and the export queue aren't touched.
- Reference sets come from comments posted on tickets, so ledger retention doesn't limit them. It does limit usage with no ticket, and developers who record but never post.
- The page says how long the ledger is kept, and that Claude Code keeps its own transcripts 30 days by default. So the ledger is the only long-term history on this computer.

### Acceptance criteria

- [ ] At `test/app/`, each broken state from `settings.json` files and script folders the test writes: entry removed, no `timeout`, a lower `timeout`, script changed, addon changed, folder writable by others, Node gone.
- [ ] Putting the entry back previews the corrected lines and keeps the rest of the file.
- [ ] A folder writable by others is tightened where it can be.
- [ ] At `test/recording/`, a newer-version line or file in a real temp folder makes the hook write and post nothing and exit 0.
- [ ] At `test/app/`, the page says to update the app; the app migrates an older file at start, before rewriting the script and the addon.
- [ ] A session's file goes once its transcripts are gone, and stays while any exists, wherever the sweep looks.
- [ ] At `test/recording/`, with a clock at 2026-12-20 and the default setting, pruning deletes `2025-11.jsonl` and older, with their export logs, and keeps `2025-12.jsonl` to `2026-12.jsonl`.
- [ ] With the setting at 3, the same clock keeps `2026-09.jsonl` to `2026-12.jsonl`. Set back to 12, the deleted months stay gone.
- [ ] A month past the cutoff that holds a line naming a ticket but not yet exported is kept. It goes at the next pruning after that line is exported or removed from the page.
- [ ] A transcript with a response dated before the cutoff records no line for it.
- [ ] Pruning leaves the export queue unchanged.
- [ ] The default is 12 months, and the setting is the only place the number lives.
- [ ] `cost-usage-records.md` describes retention, the setting, its two consequences, and that reference sets come from posted comments.
- [ ] Demo: screenshots of each broken state, the page saying to update the app, and the page saying how long the ledger is kept.

### Blocked by

- 8

---

## 13: The page counts what wasn't recorded or has no ticket, and shows other ways to record

### Parent

[#489](https://github.com/random11235/forecaster-next-gen/issues/489)

### What to build

**Record on this computer**, once on, counts what wasn't recorded: turns held by Claude Code version, lines lost, and tickets worked with mixed setups and not counted for any. Apart from those, it counts the ledger's lines with no ticket, those from repos no team connects to among them. They show as recorded, kept on this computer and never posted, not as missed. The command-line recorder moves under **Other ways to record**, collapsed, on every state. Agent setups' 03 Usage per ticket hint says cache reads often run to several million a ticket. The browser build has no recording page: it says recording needs the app.

The not-recorded counts (held turns by Claude Code version, lines lost) and the count of lines with no ticket are `recording/`'s behaviour, tested at `test/recording/` through its entry points; `test/app/` keeps only the page's wiring.

### Acceptance criteria

- [ ] At `test/recording/`, through `recording/`'s entry points, each count from a temp-folder ledger and transcript fixtures, held turns grouped by Claude Code version; at `test/app/`, the page shows them.
- [ ] The mixed-setups count agrees with Agent setups' (4).
- [ ] Lines with no ticket show as recorded with no ticket, apart from the not-recorded counts, with those from unconnected repos counted among them.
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

A team that runs agents in GitHub Actions pastes one step after its agent's step, `if: always()`. It downloads the recorder from the release that showed it, pinned by version, checks its sha256, and runs it over the runner's transcripts with the job's token (`issues: write`). It records into a temporary ledger, through the same code path as the hook, and exports each ticket's lines as `v2` comments, with session ids hashed. A turn's ticket is its `worktreeBranch`, its `gitBranch`, else the step's `issue` input, else `GITHUB_HEAD_REF` ([ADR 0010](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0010-a-turn-finds-its-ticket-from-what-is-on-disk.md)). A turn none of them names is recorded with no ticket. Posting is ticket-only, so such a line is never posted, and it goes with the runner's temporary ledger. The step's log says how many lines it left unposted. This is decided (Ralph, 2026-12-20): before [stage 4](staged-token-costing.md) nothing reads usage kept by a CI job, so the step keeps none. Stage 4's team store revisits it. The step writes `forecaster.recorder: ci` on its lines and stamps it on the comments it posts, so the page knows CI records and shows "CI last recorded on…". The ticket rule is `recording/`'s behaviour, tested at `test/recording/`; `test/scripts/` runs the built recorder once. It never fails the build: a failure is a warning. The release publishes the recorder with its sha256, as an immutable release with a build attestation (checked 2026-12-19). **Write CI runs' usage to their tickets** shows the step, with the release, version and sha256 filled in, until CI records; then one status line.

### Acceptance criteria

- [ ] At `test/recording/`, through `recording/`'s entry points, with runner-shaped fixtures (detached `HEAD`): the `issue` input, then `GITHUB_HEAD_REF`, decide the ticket; with neither, the turn is recorded with no ticket and not posted.
- [ ] A response is counted once within the job, through its temporary ledger; the step exports and posts through `recording/` with the job's token.
- [ ] At `test/scripts/`, the built recorder runs once with Node over runner-shaped fixtures.
- [ ] Every failure ends in a warning and exit 0.
- [ ] Lines with no ticket are dropped with the runner; the step's log gives their count and nothing else about them.
- [ ] The step's lines carry `forecaster.recorder: ci`, and the comments it posts are stamped with it; the page reads the stamp to show "CI last recorded on…" in place of the pasted step.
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
- 11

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

Forecaster's transcript reading gives the same responses and per-session totals as ccusage on the same transcripts, without depending on ccusage. Parity is checked per response, by ledger id, and per session. Every response is recorded, with a ticket or none, so a session's total takes its lines with no ticket too. The ledger's input includes cache and ccusage's doesn't, so totals compare uncached input. Take ccusage's documented edge cases (its Claude adapter README and dedupe rules) as fixtures for the reader. Where Forecaster deliberately differs, such as holding malformed lines ([ADR 0009](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md)) or taking the last line's tokens where ccusage keeps the copy with the most ([ADR 0011](https://github.com/random11235/forecaster-next-gen/blob/main/docs/adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md)), the fixture says so.

### Acceptance criteria

- [ ] The reader's tests include a fixture for each ccusage edge case, each citing its source.
- [ ] Each deliberate difference from ccusage is a named test with the ADR it follows.
- [ ] The PR shows, for a few real sessions, which responses each tool counts, by id, and per-session totals beside `ccusage claude session --json --offline`, run by hand, with any gap explained. One of them is a session with turns on `main`.
- [ ] No runtime or dev dependency on ccusage is added.

### Blocked by

- 7

---

## Open questions

- ~~How does the page know CI records, to swap 14's pasted step for its status line?~~ Resolved 2026-12-20: the step marks its lines and comments `forecaster.recorder: ci` (14).
- Is the spec published as [#489](https://github.com/random11235/forecaster-next-gen/issues/489)'s body before the tickets?
- ~~A session in a repo no team connects to still writes nothing (user story 13). If costing is independent of tickets, should those sessions be recorded with no ticket too? Kept as it is for now.~~ Resolved 2026-12-20: they are recorded with no ticket and no project ([decision 5](usage-record-format.md#decisions-2026-12-20)).
- ~~Records with no ticket stay in the outbox for good, as nothing posts them. Is **Remove** (11) the only way out, or do they age out, and when?~~ Resolved 2026-12-20: they are ledger lines, and the ledger keeps 12 months by default, by whole month files (12).
- ~~In CI, a line with no ticket goes with the runner's temporary ledger (14). Is that loss acceptable until [stage 4](staged-token-costing.md)'s shared store, or should the step keep it as a job artifact?~~ Resolved 2026-12-20: it is dropped with a count in the log, revisited at stage 4 (14).
- ~~Does a record with no ticket enter the reading order of 4 (`S` left out beside `S/…`) against posted records, or only against other waiting ones?~~ Resolved 2026-12-20: it is a ledger line and never a comment, so it meets no comment in 4's order. Lines and comments meet only through 11's export log ([decisions 1 and 3](usage-record-format.md#decisions-2026-12-20)).
- ~~14 posts through `recording/`, whose posting 11 builds, but 14 isn't blocked by 11. Is that edge missing?~~ Resolved 2026-12-20: 14 is blocked by 11.

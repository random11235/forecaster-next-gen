# Spec: Recording usage turns on with one click (#489)

**Accepted, not built.** Revised on 2026-12-20 for the owner's choice of a usage ledger that tickets are a label on, not the key of. This is the body of [#489](https://github.com/random11235/forecaster-next-gen/issues/489), rewritten by [#500](https://github.com/random11235/forecaster-next-gen/issues/500) to match every decision on the [map](https://github.com/random11235/forecaster-next-gen/issues/493): ADRs [0009](../adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md) to [0014](../adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md), [#494](https://github.com/random11235/forecaster-next-gen/issues/494)'s page and [#495](https://github.com/random11235/forecaster-next-gen/issues/495)'s findings. Until it is published, this file is the spec and #489's body is out of date: once the PR that last changes it merges, the owner publishes it as #489's body, closes [#486](https://github.com/random11235/forecaster-next-gen/issues/486) onto it, and deletes this file, its stories, ledger, hook and page ([`issue-tracker.md`](../agents/issue-tracker.md#specs-in-the-repo)). Its user stories are in [`489-recording-usage-stories.md`](489-recording-usage-stories.md), its ledger in [`489-recording-usage-ledger.md`](489-recording-usage-ledger.md), its hook in [`489-recording-usage-hook.md`](489-recording-usage-hook.md), and its page in [`489-recording-usage-page.md`](489-recording-usage-page.md). The terms are the [glossary](../../GLOSSARY.md#costing-a-milestone)'s: **Usage record**, **Usage comment**, **Outbox**, **Recording token**, **Shared usage**.

A **Usage record** is one line of the ledger, and the comment a ticket's records are exported to is a **Usage comment**. The **Outbox** narrows to the usage comments waiting to post, the export log and what went wrong: the set of responses recorded moves into the ledger. `GLOSSARY.md` needs that change, made through `/domain-modeling` by the ticket that builds it.

The ledger also disagrees with five accepted ADRs. [#596](https://github.com/random11235/forecaster-next-gen/issues/596), the first of its tickets, proposes their amendments, for the owner to accept or reject: [0009](../adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md) (read `timestamp`, one line per response), [0010](../adr/0010-a-turn-finds-its-ticket-from-what-is-on-disk.md) (a turn with no ticket is recorded), [0011](../adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md) (the ledger's ids replace the outbox's set, and `v1` run ids are hashed before comparing), [0013](../adr/0013-the-hook-posts-the-outbox-when-a-session-ends.md) (the hook writes the ledger, then posts the export queue) and [0014](../adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md) (the hook may write the ledger, the privacy list, hashing on export, no machine id). [#605](https://github.com/random11235/forecaster-next-gen/issues/605), whose hook reads the keychain through the addon, proposes ADR 0014's amendment for it. [ADR 0012](../adr/0012-shared-usage-is-spread-over-its-parents-finished-leaves.md) stands, applied to lines grouped by ticket.

## Problem Statement

Measured usage per ticket needs usage comments, and today only a headless `claude -p` run piped into the command-line recorder, with four arguments typed by hand, leaves one. Interactive sessions, which is where most developers build tickets, leave none. The Recording usage page explains the recorder in a page of shell, and the feedback in [#486](https://github.com/random11235/forecaster-next-gen/issues/486) says it is too wordy and too hard for an average customer to ever use. So almost every ticket is unmeasured, and the cost forecast runs on typed guesses.

The objective, in the owner's words: count token usage accurately. Every token is counted once: never twice, never lost.

## Solution

On the Recording usage page of the local app, a developer clicks **Turn on recording**. The app shows the lines it will add to their own Claude Code settings and how many past sessions it will record, and on confirm it installs a `SessionEnd` hook. From then on, whenever a Claude Code session ends, the hook writes each of its responses as a line in the computer's ledger, labelled with the ticket its branch names, or none. It then posts each ticket's new lines to that ticket as one usage comment, with a recording token the developer gave once. Lines with no ticket stay on the computer, and this copy of the app counts every line at once. Whatever the hook can't post waits in the outbox for the next session's end or for the app, which also sweeps up sessions the hook missed whenever it starts. A team that runs agents in GitHub Actions pastes one step after its agent's step to record CI runs the same way. Every copy of Forecaster reading the team's tickets then counts the comments, each response once.

The page is a checklist of three steps, each showing only what's left to do, why before how: **Record on this computer**, **Post to your tickets**, and, optional, **Write CI runs' usage to their tickets**. The browser build has no recording page: it says recording needs the app.

## Implementation Decisions

### Which sessions count, and on which ticket

- **Every session is recorded; the branch decides the ticket.** Everything a session does on a ticket's branch is that ticket's usage. A branch names a ticket by its first number at the start or after a `/` (GitHub), or its first `KEY-123` whose key is a connected Jira project's. A turn on a branch naming no ticket, such as `main` or a detached `HEAD`, is recorded with no ticket. Choosing a ticket by hand isn't offered.
- **Which sessions are a team's.** On GitHub, the session's `origin` (read with `git config --get remote.origin.url` only) is the connected repo and the branch names an issue number. On Jira, the branch names a connected project's key, whatever the repo. A session in a repo no team connects to is recorded with no ticket and no project.
- **A turn's ticket** is the first that names one of: a worktree subagent's `worktreeBranch` from its `agent-<id>.meta.json`, the turn's `gitBranch`, and, in the CI step only, its `issue` input, else `GITHUB_HEAD_REF` ([ADR 0010](../adr/0010-a-turn-finds-its-ticket-from-what-is-on-disk.md)). A turn none of them names a ticket for is recorded with no ticket. A held turn isn't one: it waits for a later read. Checkouts on a runner are usually detached, recording `HEAD`, which names no ticket, so in CI the `issue` input or `GITHUB_HEAD_REF` usually decides.
- **A spec's own turns** (an orchestrator on `spec/228`, a worktree subagent whose branch names no ticket) are shared usage, spread evenly over all the spec's finished leaves, whether or not a leaf has usage comments of its own; unspread, they count in spent so far split evenly over all the spec's leaves, each milestone pricing its own leaves' shares, so no comment counts in two milestones, and in no setup's usage per ticket ([ADR 0012](../adr/0012-shared-usage-is-spread-over-its-parents-finished-leaves.md)). The build reads each parent's leaves (GitHub sub-issues, Jira child issues) and usage comments on parents that aren't finished.

### Reading transcripts

- **Strictly, held not guessed** ([ADR 0009](../adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md)). Each assistant entry's `message.model`, `message.id`, `requestId`, `timestamp`, the four token counts, the `type` of each item of `message.usage.iterations`, `gitBranch`, `version` and `effort` are read, and, where present, `requestSessionId` and `forkedFrom.sessionId`, and nothing else: never a message's content. A turn missing a field is held: the session's cursor stops there, and each later read retries it. A turn whose `iterations` holds an advisor call's `advisor_message`, a `fallback_message` or a `compaction`, whose tokens the top-level counts may miss ([#596's check](../research/claude-code-recording-hook.md#the-cases-ccusage-found)), is recorded per model: each other model at its own steps added up, and the response's model at the higher of its steps added up and the total less the other models' steps ([#615](https://github.com/random11235/forecaster-next-gen/issues/615)); a type no rule reads is held. A subagent's turns are held too where its meta file is missing or isn't JSON, or names a worktree but no `worktreeBranch` ([ADR 0010](../adr/0010-a-turn-finds-its-ticket-from-what-is-on-disk.md)). `<synthetic>` entries are dropped, and so are entries whose four counts are all 0, as a compaction's copies of a response are; a cut-off last line is a write in progress; a non-JSON line before the last is skipped and counted as lost.
- **Effort** is `effort`, never `perTurnEffort`. A response with none is recorded with a `null` effort: on its own it matches no agent setup, but its tokens count toward its ticket.
- **Each response counted once** ([ADR 0011](../adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md)): by its ledger id, from its `message.id`, across every session and month file, its tokens and `time` those of its last line ([the ledger](489-recording-usage-ledger.md#each-response-once)). Its line names the session that made the request: `requestSessionId`, else `forkedFrom.sessionId`, else `sessionId`, so a fork's copy is the same line whichever file is read first. The CI step keeps a temporary ledger for its job. Headless sessions are read too.
- **Paths.** Transcripts are read from the `transcript_path` the hook is given, and the sweep reads Claude Code's `projects/` folder, under `CLAUDE_CONFIG_DIR` where that is set, which moves `settings.json` and `projects/` both.

### The ledger

In its own file for the repo's file-size limit: [`489-recording-usage-ledger.md`](489-recording-usage-ledger.md). It holds the line's fields, how each response is counted once, versions, privacy, the export to tickets and retention.

### Run ids and reading records

- Usage comments exported from a ledger are `v2`, whose run id must be a sha256 hash, a `/` and a uuid, and whose effort may be `null`; a `v2` comment on a ticket other than the one it names is unreadable. The command-line recorder's stay `v1`, whose run id `<session id>` must have no `/`. A copy of the app from before this spec reads only `v1`, so it never sees a `v2` comment: it counts too little until it is updated, never twice. This app reads both markers ([ADR 0011](../adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md)).
- This copy of the app counts its own ledger's lines, and skips a comment whose run id is in its export log. Readers then leave out a comment `S` wherever a `v2` comment whose run id starts with `S`'s hash has been read, on whatever ticket; then #451's rule counts a run id once, a run posted on both a leaf and a parent of it counting on the leaf; then shared usage is spread, Agent setups counting the runs left unspread; then comments are matched to agent setups. Today's two separate dedupes, in measured usage after matching and in reading usage comments, become this one, before matching.
- **Mixed setups.** A finished ticket whose usage comments, shares included, span more than one effort or model (a comment's model being the one it used most tokens of, as #451 has it) is measured for no setup, and Agent setups counts it as "worked with mixed setups and not counted for any". Under #451 each of its comments counted toward the setup it matched. Spent so far still prices it. A comment with no effort is judged by its model alone: it makes its ticket mixed only where its model isn't the other comments' model, and otherwise counts with them, toward the setup they match. A ticket whose comments all name no effort is measured for no setup.

### The hook, the ledger and posting

In its own file for the repo's file-size limit: [`489-recording-usage-hook.md`](489-recording-usage-hook.md). It holds the install, the script and its addon, what the hook does at session end, the app's posting and sweep, counting at once, the `recording/` module, its folder's turns and files, past sessions and the hook's reach.

### The recording token

- One per developer, per team, kept in the OS keychain through `secrets/` under a service of its own, keyed by team, stored so the hook's read never prompts (1 s limit; a read that would prompt counts as failed, and comments wait for the app). It is never written to settings, the script, the ledger, the outbox, an environment variable, a command line, a log or the page.
- GitHub: a fine-grained token (`github_pat_` only) for the connected repo, Issues: Read and write, with an expiry; the page says it can also edit, label and close that repo's issues, and refuses the connection's own token. Jira: a scoped API token with the comment-writing scope and only the read scopes the comment endpoint needs, expiring, sent with its account's email.
- The connection's token stays read-only and never posts. Neither the hook nor the app reads `gh`'s sign-in, runs `gh`, or falls back to it. The command-line recorder keeps posting through `gh issue comment`.

### The CI step

- A copyable GitHub Actions step, pasted after the agent's step, `if: always()`. It downloads the recorder from the release that showed it, pinned by version, checks its sha256, and runs it over the runner's transcripts with the job's token (`issues: write`). It records into a temporary ledger, through the same code as the hook, and exports each ticket's lines as `v2` usage comments. It reads the ticket as above. A line with no ticket is never posted, and goes with the runner; the step's log gives their count and nothing else about them. Nothing before stage 4 (a team usage store) reads usage a CI job keeps, so the step keeps none; stage 4 revisits it. The step writes `forecaster.recorder: ci` on its lines and stamps it on the usage comments it posts, so the page can show "CI last recorded on…". It never fails the build: a failure is a warning. The page shows the step only until CI records; then one status line.

### The Recording usage page

In its own file for the repo's file-size limit: [`489-recording-usage-page.md`](489-recording-usage-page.md).

### Design docs

The build writes these rules into `src/README.md`'s module list, `.dependency-cruiser.cjs`, `cost-usage-records.md` (with the ledger line's JSON Schema beside it), `cost-setups.md`, `cost-drawing.md`, `cost-screens.md`, `architecture-security.md` and `architecture-dependency-rules.md`, and the test seams it adds: `architecture-test-seams-recording.md`, linked from `architecture-test-seams.md`, and the comment-posting entry point in `architecture-test-seams-connectors.md`.

## Testing Decisions

- Test external behaviour at the seams in `architecture-test-seams.md`, never a module's insides.
- **Seam D (`test/cost/`):** reading usage comments through `costingForTest`'s canned ones: `S` left out beside a `v2` run id that starts with `S`'s hash, a run id once, shares spread and unspread, mixed setups measured for none, a comment with no effort beside comments of its model counted toward their setup, and one of another model making its ticket mixed; a ticket whose comments all name no effort measured for none; `usageRecord.ts` round-trips ledger lines byte for byte, with a ticket and with none, each valid under the JSON Schema, and `v2` comments, their run ids and `null` effort; it refuses a line whose cache counts exceed its input, holds a line of a newer version, and refuses a `v2` run id that isn't a hash, a `/` and a uuid and a `v1` one with a `/`; ledger lines through the costing port count by ticket, a line with no ticket in no ticket's usage, and a comment in the export log not beside its lines. Prior art: `usageRecords.test.ts`, `costForecast.test.ts`.
- **Seam C (`test/connectors/`):** the comment-posting entry point through an injected transport, classifying 2xx, 401, 403, rate limits, 404 and silence, with no backoff; tickets read by ref with no marked comment.
- **`recording/` (`test/recording/`, a new seam, [`architecture-test-seams-recording.md`](../design/architecture-test-seams-recording.md)):** through its entry points, with its folder in a real temp folder (never in memory, so locks, appends, write-then-rename and file versions are tested as they run), a clock, a fake keychain, an injected transport, and transcript and meta fixtures in the shapes #495 recorded (held, synthetic, cut-off and non-JSON lines, copies across files, worktree subagents, `main` and `HEAD`, unconnected repos) and #596's ([`test/recording/fixtures/transcripts/`](../../test/recording/fixtures/transcripts/README.md): forks, a compaction's zeroed copies, advisor iterations and a `/btw` replay). The counts, held turns, the ticket rules (the CI step's included), every key of every line checked against the privacy list, posting's answers, retention against a clock, and files' versions are tested here.
- **The hook and the CI step (`test/scripts/`):** each built copy run once with Node over fixtures, as `recordUsage.test.ts` runs the recorder.
- **The app (`test/app/`):** the page's states, the install and removal of the entry on `settings.json` files written by the test (valid, invalid, edited, without `timeout`), the past-session count, the dialog opened from the address the Forecaster skill opens, and the sweep on start. A demo of each state ships in the PRs that build them.
- The real Claude Code, keychains on three systems and a real runner are checked by hand, recorded in their tickets' PRs.

## Out of Scope

- Harnesses other than Claude Code.
- Recording through OpenTelemetry, for agents beyond Claude Code: the later effort, [#503](https://github.com/random11235/forecaster-next-gen/issues/503).
- Moving the factory's own recording onto transcripts.
- Posting lines with no ticket anywhere, and any hosted collector or team store: posted usage lives as comments on tickets, and a team store is a later spec with its own ADR.
- A machine id.
- Choosing a session's ticket by hand.
- Choosing how long the ledger is kept on the page: it is one setting, 12 months, for a later ticket to expose.
- Filtering usage by milestone, epic or label: a read-time join of lines to the tracker's tickets, for a later spec.
- A daemon, a login item, or a skill that posts usage comments (the Forecaster skill only opens the app's dialog and adds the CI step).
- A project-level hook entry in a repo's `.claude/settings.json`.

## Further Notes

Deliberate defaults, each the reading that changes least:

1. **How long transcripts are kept is left alone.** Turning recording on doesn't change Claude Code's `cleanupPeriodDays` (30 days by default; Claude Desktop's sessions longer). Past usage is what's still on disk; from then on every session is recorded when it ends, and the ledger keeps it 12 months.
2. **The branch rule stays.** `release/2026-12/214` lands on 2026, `v2/214` on 2, and `fix-214` records with no ticket; no team has said these shapes matter.
3. **`/implement-spec` keeps its worktree branches.** Its ticket subagents' worktrees don't name their tickets, so their turns land on the spec's ticket and are spread as shared usage, not recorded on their own tickets.
4. **The CI step is GitHub's.** It posts with the job's token to the connected repo. A team on Jira records CI runs only where a ticket later gives its CI a recording token.

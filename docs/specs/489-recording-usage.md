# Spec: Recording usage turns on with one click (#489)

**Accepted, not built.** This is the body of [#489](https://github.com/random11235/forecaster-next-gen/issues/489), rewritten by [#500](https://github.com/random11235/forecaster-next-gen/issues/500) to match every decision on the [map](https://github.com/random11235/forecaster-next-gen/issues/493): ADRs [0008](../adr/0008-transcripts-are-read-strictly-and-held-not-guessed.md) to [0013](../adr/0013-the-hook-holds-only-a-recording-token-and-reads-only-usage.md), [#494](https://github.com/random11235/forecaster-next-gen/issues/494)'s page and [#495](https://github.com/random11235/forecaster-next-gen/issues/495)'s findings. The owner publishes it as #489's body and closes [#486](https://github.com/random11235/forecaster-next-gen/issues/486) onto it. Its user stories are in [`489-recording-usage-stories.md`](489-recording-usage-stories.md). The terms are the [glossary](../../GLOSSARY.md#costing-a-milestone)'s: **Usage record**, **Outbox**, **Recording token**, **Shared usage**.

## Problem Statement

Measured usage per ticket needs usage records, and today only a headless `claude -p` run piped into the command-line recorder, with four arguments typed by hand, leaves one. Interactive sessions, which is where most developers build tickets, leave none. The Recording usage page explains the recorder in a page of shell, and the feedback in [#486](https://github.com/random11235/forecaster-next-gen/issues/486) says it is too wordy and too hard for an average customer to ever use. So almost every ticket is unmeasured, and the cost forecast runs on typed guesses.

The objective, in the owner's words: count token usage accurately. Every token is counted once: never twice, never lost.

## Solution

On the Recording usage page of the local app, a developer clicks **Turn on recording**. The app shows the lines it will add to their own Claude Code settings and how many past sessions on their team's tickets it will record, and on confirm it installs a `SessionEnd` hook. From then on, whenever a Claude Code session ends on a branch naming one of the team's tickets, the hook records the session's usage in the computer's outbox and posts it to the ticket as a usage record, with a recording token the developer gave once. Whatever the hook can't post waits in the outbox for the next session's end or for the app, which also sweeps up sessions the hook missed whenever it starts. A team that runs agents in GitHub Actions pastes one step after its agent's step to record CI runs the same way. Every copy of Forecaster reading the team's tickets then counts the records, each response once.

The page is a checklist of three steps, each showing only what's left to do, why before how: **Record on this computer**, **Post to your tickets**, and, optional, **Write CI runs' usage to their tickets**. The browser build has no recording page: it says recording needs the app.

## Implementation Decisions

### Which sessions count, and on which ticket

- **The branch decides.** Everything a session does on a ticket's branch is that ticket's usage. A branch names a ticket by its first number at the start or after a `/` (GitHub), or its first `KEY-123` whose key is a connected Jira project's. A session on a branch naming no ticket isn't recorded. Choosing a ticket by hand isn't offered.
- **Which sessions are a team's.** On GitHub, the session's `origin` (read with `git config --get remote.origin.url` only) is the connected repo and the branch names an issue number. On Jira, the branch names a connected project's key, whatever the repo.
- **A turn's ticket** is the first that names one of: a worktree subagent's `worktreeBranch` from its `agent-<id>.meta.json`, the turn's `gitBranch`, and, in the CI step only, its `issue` input, else `GITHUB_HEAD_REF` ([ADR 0009](../adr/0009-a-turn-finds-its-ticket-from-what-is-on-disk.md)). Checkouts on a runner are usually detached, recording `HEAD`, which names no ticket, so in CI the `issue` input or `GITHUB_HEAD_REF` usually decides.
- **A spec's own turns** (an orchestrator on `spec/228`, a worktree subagent whose branch names no ticket) are shared usage, spread evenly over the spec's finished leaves with records of their own, or all its finished leaves where none has any; unspread, they count in spent so far and in no setup's usage per ticket ([ADR 0011](../adr/0011-shared-usage-is-spread-over-its-parents-finished-leaves.md)). The build reads each parent's leaves (GitHub sub-issues, Jira child issues) and records on parents that aren't finished.

### Reading transcripts

- **Strictly, held not guessed** ([ADR 0008](../adr/0008-transcripts-are-read-strictly-and-held-not-guessed.md)). Each assistant entry's `message.model`, `message.id`, `requestId`, the four token counts, `gitBranch`, `version` and `effort` are read, and nothing else: never a message's content. A turn missing a field is held: the session's cursor stops there, and each later read retries it. A subagent's turns are held too where its meta file is missing or isn't JSON, or names a worktree but no `worktreeBranch` ([ADR 0009](../adr/0009-a-turn-finds-its-ticket-from-what-is-on-disk.md)). `<synthetic>` entries are dropped; a cut-off last line is a write in progress; a non-JSON line before the last is skipped and counted as lost.
- **Effort** is `effort`, never `perTurnEffort`. A turn with none joins its record, which takes the other turns' effort. A run where no turn names one is recorded with no effort: it matches no agent setup, but its tokens count toward its ticket.
- **Each response counted once** ([ADR 0010](../adr/0010-each-response-is-counted-once-whichever-recorder-saw-it.md)): by `requestId`, across every session read, its tokens those of its last line. The outbox keeps the set; the CI step keeps its own for its job. Headless sessions are read too.
- **Paths.** Transcripts are read from the `transcript_path` the hook is given, and the sweep reads Claude Code's `projects/` folder, under `CLAUDE_CONFIG_DIR` where that is set, which moves `settings.json` and `projects/` both.

### Run ids and reading records

- A transcript reader's run id is `<session id>/<uuid>`, given when the record is written to the outbox; the command-line recorder's stays `<session id>`. The record format refuses any run id with a `/` that isn't `<session id>/<uuid>`, and accepts a record with no effort (a format change, read by the same marker's parser).
- Readers leave out a record `S` wherever a record `S/…` has been read, on whatever ticket; then #451's rule counts a run id once, a run posted on both a leaf and a parent of it counting on the leaf; then shared usage is spread, Agent setups counting the runs left unspread; then records are matched to agent setups. Today's two separate dedupes, in measured usage after matching and in reading records, become this one, before matching.
- **Mixed setups.** A finished ticket whose records, shares included, span more than one effort or model (a record's model being the one it used most tokens of, as #451 has it) is measured for no setup, and Agent setups counts it as "worked with mixed setups and not counted for any". Under #451 each of its records counted toward the setup it matched. Spent so far still prices it.

### The hook, the outbox and posting

- **Install.** Turning recording on writes one `SessionEnd` entry into the user's `settings.json` (`~/.claude`, or `CLAUDE_CONFIG_DIR`), never a repo's, keeping the rest of the file and backing it up first as `settings.json.forecaster-backup`. The entry carries `"timeout": 10`, and names the Node the app runs under and the hook's script by absolute paths written at install time, never `~` or `node` from `PATH`. A `settings.json` that isn't valid JSON is left alone, and the page says why. Turning recording off removes the entry and nothing else.
- **The script** lives in the app's data folder, writable by the user alone (mode `0700` on macOS and Linux; the user's `%LOCALAPPDATA%` on Windows), and is rewritten from the app's copy at each launch. Before rewriting, the app compares it with the sha256 it last wrote, and the page warns of a change and when it was found, showing the path and sha256 in its details. A folder or script other users can write is tightened, or, where it can't be, the page says so and the install step opens again ([ADR 0013](../adr/0013-the-hook-holds-only-a-recording-token-and-reads-only-usage.md)).
- **At session end** the hook records its session's turns past the cursor in the outbox, then posts every waiting record, oldest first: no post started after 5 s, none waited on past 3 s, exit 0 whatever happens, on macOS, Windows and Linux alike ([ADR 0012](../adr/0012-the-hook-posts-the-outbox-when-a-session-ends.md)). A record leaves the outbox only when its ticket accepts it or the developer removes it. A 401, or a 403 that isn't a rate limit, stops posting until the next session ends; a rate limit is a post that didn't go; a refused ticket keeps its record and the rest go on. Whatever goes wrong, the hook writes it into the outbox for the page. Reposting a record whose answer never came posts the same run id, counted once.
- **The app** posts the outbox when it starts and whenever a record arrives, and sweeps every session with turns past its cursor whenever it starts, oldest session first. Hook, sweep and app take turns at the outbox to write, list and remove records, never while a post is out.
- **The outbox** lives where reinstalling the app doesn't remove it, as it remembers which responses were recorded.
- **Past sessions.** Turning recording on also records the sessions Claude Code still keeps on disk, under the same rules, and the dialog counts them (tickets and sessions, back to the oldest) before the developer confirms.
- **The hook's reach.** It reads only `SessionEnd`'s stdin, transcripts' and meta files' usage fields, `remote.origin.url`, the teams' connected repos and Jira project keys and the Jira cloud id the app writes beside the outbox, the outbox and the recording token. It writes only the outbox. It posts one comment per record to the connected repo or project: `POST …/issues/<n>/comments`, or `POST …/rest/api/2/issue/<key>/comment` through Atlassian's gateway. `architecture-dependency-rules.md` is widened for `scripts/` to read the token through `secrets/`, post through the connector and read the team list.

### The recording token

- One per developer, per team, kept in the OS keychain through `secrets/` under a service of its own, keyed by team, stored so the hook's read never prompts (1 s limit; a read that would prompt counts as failed, and records wait for the app). It is never written to settings, the script, the outbox, an environment variable, a command line, a log or the page.
- GitHub: a fine-grained token (`github_pat_` only) for the connected repo, Issues: Read and write, with an expiry; the page says it can also edit, label and close that repo's issues, and refuses the connection's own token. Jira: a scoped API token with the comment-writing scope and only the read scopes the comment endpoint needs, expiring, sent with its account's email.
- The connection's token stays read-only and never posts. Neither the hook nor the app reads `gh`'s sign-in, runs `gh`, or falls back to it. The command-line recorder keeps posting through `gh issue comment`.

### The CI step

- A copyable GitHub Actions step, pasted after the agent's step, `if: always()`. It downloads the recorder from the release that showed it, pinned by version, checks its sha256, and runs it over the runner's transcripts with the job's token (`issues: write`). It reads the ticket as above, and never fails the build: a failure is a warning. The page shows the step only until CI records; then one status line.

### The Recording usage page

From [#494](https://github.com/random11235/forecaster-next-gen/issues/494): variant C's opening for off and turning on, variant B's three-step checklist for every later state.

- **Off:** what recording is for, why before how, then the three steps and **Turn on recording**, which opens a dialog previewing the settings lines and the past-session count, with **Turn on recording** and Cancel.
- **Record on this computer:** on, with when the last run was recorded and on which ticket, and **Stop recording**; the counts of sessions not on a ticket's branch, turns held by Claude Code version, lines lost, and tickets worked with mixed setups. Broken states: the entry taken out of `settings.json`, or without its `timeout` or with a lower one (the install step opens again, previewing the corrected lines), or the script changed on disk or writable by others, or its Node gone.
- **Post to your tickets:** why posting, why a token of its own, which token to make, and the field with Save beside it; then one of ADR 0012's lines: every record on its ticket, records waiting, the tracker unreachable (with **Post now**), the token refused (the step opens again), the hook unable to read the token, or a ticket refusing its record (**Post again** and **Remove**, which asks first).
- **Write CI runs' usage to their tickets** (optional, for a team on GitHub): the step until CI records, then its status.
- Agent setups' 03 Usage per ticket hint says cache reads often run to several million a ticket, not "around a million".

### Design docs

The build writes these rules into `cost-usage-records.md`, `cost-setups.md`, `cost-drawing.md`, `cost-screens.md`, `architecture-security.md` and `architecture-dependency-rules.md`, and the test seams it adds.

## Testing Decisions

- Test external behaviour at the seams in `architecture-test-seams.md`, never a module's insides.
- **Seam D (`test/cost/`):** reading records through `costingForTest`'s canned marked comments: `S` left out beside `S/…`, a run id once, shares spread and unspread, mixed setups measured for none, a record with no effort counted but unmatched; `usageRecord.ts` round-trips the new run ids and no-effort records and refuses a malformed `/`. Prior art: `usageRecords.test.ts`, `costForecast.test.ts`.
- **The hook and the CI step (`test/scripts/`):** driven through their inputs: `SessionEnd`'s stdin, transcript and meta fixtures written in the shapes #495 recorded (held, synthetic, cut-off and non-JSON lines, copies across files, worktree subagents, `HEAD`), a stand-in outbox folder, a fake keychain and an injected transport answering 2xx, 401, 403, 404, rate limits and silence, and a clock. Prior art: `recordUsage.test.ts`, which also runs the built copy once with Node.
- **The app (`test/app/`):** the page's states, the install and removal of the entry on `settings.json` files written by the test (valid, invalid, edited, without `timeout`), the past-session count, and the sweep on start. A demo of each state ships in the PRs that build them.
- The real Claude Code, keychains on three systems and a real runner are checked by hand, recorded in their tickets' PRs.

## Out of Scope

- Harnesses other than Claude Code.
- Recording through OpenTelemetry, for agents beyond Claude Code: the later effort, [#503](https://github.com/random11235/forecaster-next-gen/issues/503).
- Moving the factory's own recording onto transcripts.
- Sessions in repositories no team connects to, and on branches that name no ticket.
- Choosing a session's ticket by hand.
- Any hosted collector: records live as comments on tickets.
- A daemon, a login item, or a skill that posts records.
- A project-level hook entry in a repo's `.claude/settings.json`.

## Further Notes

Deliberate defaults, each the reading that changes least:

1. **How long transcripts are kept is left alone.** Turning recording on doesn't change Claude Code's `cleanupPeriodDays` (30 days by default; Claude Desktop's sessions longer). Past usage is what's still on disk; from then on every session is recorded when it ends.
2. **The branch rule stays.** `release/2026-12/214` lands on 2026, `v2/214` on 2, and `fix-214` records nothing; no team has said these shapes matter.
3. **`/implement-spec` keeps its worktree branches.** Its ticket subagents' worktrees don't name their tickets, so their turns land on the spec's ticket and are spread as shared usage, not recorded on their own tickets.
4. **The CI step is GitHub's.** It posts with the job's token to the connected repo. A team on Jira records CI runs only where a ticket later gives its CI a recording token.

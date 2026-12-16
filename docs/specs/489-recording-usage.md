# Spec: Recording usage turns on with one click (#489)

**Accepted, not built.** This is the body of [#489](https://github.com/random11235/forecaster-next-gen/issues/489), rewritten by [#500](https://github.com/random11235/forecaster-next-gen/issues/500) to match every decision on the [map](https://github.com/random11235/forecaster-next-gen/issues/493): ADRs [0009](../adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md) to [0014](../adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md), [#494](https://github.com/random11235/forecaster-next-gen/issues/494)'s page and [#495](https://github.com/random11235/forecaster-next-gen/issues/495)'s findings. Until it is published, this file is the spec and #489's body is out of date: once the PR that last changes it merges, the owner publishes it as #489's body, closes [#486](https://github.com/random11235/forecaster-next-gen/issues/486) onto it, and deletes this file, its stories and its page ([`issue-tracker.md`](../agents/issue-tracker.md#specs-in-the-repo)). Its user stories are in [`489-recording-usage-stories.md`](489-recording-usage-stories.md), and its page in [`489-recording-usage-page.md`](489-recording-usage-page.md). The terms are the [glossary](../../GLOSSARY.md#costing-a-milestone)'s: **Usage record**, **Outbox**, **Recording token**, **Shared usage**.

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
- **A turn's ticket** is the first that names one of: a worktree subagent's `worktreeBranch` from its `agent-<id>.meta.json`, the turn's `gitBranch`, and, in the CI step only, its `issue` input, else `GITHUB_HEAD_REF` ([ADR 0010](../adr/0010-a-turn-finds-its-ticket-from-what-is-on-disk.md)). Checkouts on a runner are usually detached, recording `HEAD`, which names no ticket, so in CI the `issue` input or `GITHUB_HEAD_REF` usually decides.
- **A spec's own turns** (an orchestrator on `spec/228`, a worktree subagent whose branch names no ticket) are shared usage, spread evenly over all the spec's finished leaves, whether or not a leaf has records of its own; unspread, they count in spent so far split evenly over all the spec's leaves, each milestone pricing its own leaves' shares, so no record counts in two milestones, and in no setup's usage per ticket ([ADR 0012](../adr/0012-shared-usage-is-spread-over-its-parents-finished-leaves.md)). The build reads each parent's leaves (GitHub sub-issues, Jira child issues) and records on parents that aren't finished.

### Reading transcripts

- **Strictly, held not guessed** ([ADR 0009](../adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md)). Each assistant entry's `message.model`, `message.id`, `requestId`, the four token counts, `gitBranch`, `version` and `effort` are read, and nothing else: never a message's content. A turn missing a field is held: the session's cursor stops there, and each later read retries it. A subagent's turns are held too where its meta file is missing or isn't JSON, or names a worktree but no `worktreeBranch` ([ADR 0010](../adr/0010-a-turn-finds-its-ticket-from-what-is-on-disk.md)). `<synthetic>` entries are dropped; a cut-off last line is a write in progress; a non-JSON line before the last is skipped and counted as lost.
- **Effort** is `effort`, never `perTurnEffort`. A turn with none joins its record, which takes the other turns' effort. A run where no turn names one is recorded with `"effort": null`: on its own it matches no agent setup, but its tokens count toward its ticket.
- **Each response counted once** ([ADR 0011](../adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md)): by `requestId`, across every session read, its tokens those of its last line. The outbox keeps the set; the CI step keeps its own for its job. Headless sessions are read too.
- **Paths.** Transcripts are read from the `transcript_path` the hook is given, and the sweep reads Claude Code's `projects/` folder, under `CLAUDE_CONFIG_DIR` where that is set, which moves `settings.json` and `projects/` both.

### Run ids and reading records

- A transcript reader's run id is `<session id>/<uuid>`, given when the record is written to the outbox; the command-line recorder's stays `<session id>`. Transcript readers' records are written under a marker of their own, `Forecaster usage record v2` (`"version": 2`), whose run id must be `<session id>/<uuid>` and whose effort may be `null`; the command-line recorder's stay `v1`, whose run id must have no `/`. A copy of the app from before this spec reads only `v1`, so it never sees a `v2` record: it counts too little until it is updated, never twice. This app reads both markers ([ADR 0011](../adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md)).
- Readers leave out a record `S` wherever a record `S/…` has been read, on whatever ticket; then #451's rule counts a run id once, a run posted on both a leaf and a parent of it counting on the leaf; then shared usage is spread, Agent setups counting the runs left unspread; then records are matched to agent setups. Today's two separate dedupes, in measured usage after matching and in reading records, become this one, before matching.
- **Mixed setups.** A finished ticket whose records, shares included, span more than one effort or model (a record's model being the one it used most tokens of, as #451 has it) is measured for no setup, and Agent setups counts it as "worked with mixed setups and not counted for any". Under #451 each of its records counted toward the setup it matched. Spent so far still prices it. A record with no effort is judged by its model alone: it makes its ticket mixed only where its model isn't the other records' model, and otherwise counts with them, toward the setup they match. A ticket whose records all name no effort is measured for no setup.

### The hook, the outbox and posting

- **Install.** Turning recording on writes one `SessionEnd` entry into the user's `settings.json` (`~/.claude`, or `CLAUDE_CONFIG_DIR`), never a repo's, keeping the rest of the file and backing it up first as `settings.json.forecaster-backup`. The entry carries `"timeout": 10`, and names the Node the app runs under and the hook's script by absolute paths written at install time, never `~` or `node` from `PATH`. A `settings.json` that isn't valid JSON is left alone, and the page says why. Turning recording off removes the entry and nothing else.
- **The script** lives in the app's data folder, writable by the user alone (mode `0700` on macOS and Linux; the user's `%LOCALAPPDATA%` on Windows), and is rewritten from the app's copy at each launch. Before rewriting, the app compares it with the sha256 it last wrote, and the page warns of a change and when it was found, showing the path and sha256 in its details. A folder or script other users can write is tightened, or, where it can't be, the page says so and the install step opens again ([ADR 0014](../adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md)).
- **At session end** the hook records its session's turns past the cursor in the outbox, then posts every waiting record, oldest first: no post started after 5 s, none waited on past 3 s, exit 0 whatever happens, on macOS, Windows and Linux alike ([ADR 0013](../adr/0013-the-hook-posts-the-outbox-when-a-session-ends.md)). A record leaves the outbox only when its ticket accepts it or the developer removes it. A 401, or a 403 that isn't a rate limit, stops posting until the next session ends; a rate limit is a post that didn't go; a refused ticket keeps its record and the rest go on. Whatever goes wrong, the hook writes it into the outbox for the page. Reposting a record whose answer never came posts the same run id, counted once.
- **The app** posts the outbox when it starts and whenever a record arrives, and sweeps every session with turns past its cursor whenever it starts, oldest session first.
- **Counted at once.** This copy of the app counts its outbox's waiting records with the tracker's, under the same reading rules, so the developer's own runs count before they're posted. `app/`'s wiring reads the waiting records through `recording/` and hands them to `cost/` as marked comments beside the tracker's, so `cost/` imports nothing new. A record both waiting and on its ticket has one run id, and counts once.
- **One recording module.** The reading rules (ADRs [0009](../adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md) to [0011](../adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md)), the outbox and posting are one module, `src/recording/`. The hook and the CI step (`scripts/`) and the sweep and the page (`app/`) go through its entry points, and none of them reads a transcript or an outbox file itself. Each passes in only what differs: the outbox, or the CI step's own set of `requestId`s for its job, and the clock. `recording/` reads the recording token through `secrets/`'s keychain and posts through the connectors' comment posting itself; tests pass a fake keychain and transport in their place.
- **Turns are the outbox's own.** Each of these runs whole in one of the outbox's turns, taken inside the call and given back before it returns: recording a session's turns (checking each `requestId` against the set, writing the records, and moving the session's cursor and ids), listing the records waiting, removing one posted, and noting what went wrong. No caller takes a turn itself, and none holds one across a post. A turn is a lock file in the outbox's folder; one older than 10 s, left by a killed hook, no longer holds.
- **What the outbox holds.** One folder, where reinstalling the app doesn't remove it, as it remembers which responses were recorded. Each file is written whole (to a temporary name, then renamed) and carries its own `"version": 1`, read strictly:
  - `records/`: one file per waiting record, named by its run id's uuid, holding the record as it will be posted, the ticket it names and the team whose connection and recording token post it.
  - `sessions/`: one file per session read, named by its session id, holding its cursor (each transcript file's lines read) and the `requestId`s recorded from it. The set of responses recorded is these files' together. A session's file holds its transcripts' paths, and is removed once none of those paths exists, judged by the paths themselves and never by where the sweep looks, so the set grows only with what is on disk.
  - `problems.json`: what went wrong at each poster's last try, and each ticket that refused a record with the tracker's answer, for the page.
  - `teams.json`: each team's connected repo or Jira project keys and Jira cloud id, which the app writes.

  A file whose version is newer than a reader knows stops that reader: the hook writes and posts nothing and exits 0, leaving its session to a newer app's sweep, and the page says to update the app. The app migrates older versions when it starts, before it rewrites the script.

- **Past sessions.** Turning recording on also records the sessions Claude Code still keeps on disk, under the same rules, and the dialog counts them (tickets and sessions, back to the oldest) before the developer confirms.
- **The hook's reach.** It reads only `SessionEnd`'s stdin, transcripts' and meta files' usage fields, `remote.origin.url`, the teams' connected repos and Jira project keys and the Jira cloud id the app writes in the outbox, the outbox and the recording token. It writes only the outbox. It posts one comment per record to the connected repo or project: `POST …/issues/<n>/comments`, or `POST …/rest/api/2/issue/<key>/comment` through Atlassian's gateway. `architecture-dependency-rules.md` gains one rule for this: `recording/` imports `cost/usageRecord.ts`, `secrets/`'s keychain for the recording token's item alone, and the connectors' comment posting; `scripts/` and `app/` import `recording/`, and reach `secrets/`'s keychain and the connectors' posting only through it. `cost/`'s rules widen with it: `recording/` is the one module besides `app/`'s wiring and `scripts/` that imports `cost/usageRecord.ts`.

### The recording token

- One per developer, per team, kept in the OS keychain through `secrets/` under a service of its own, keyed by team, stored so the hook's read never prompts (1 s limit; a read that would prompt counts as failed, and records wait for the app). It is never written to settings, the script, the outbox, an environment variable, a command line, a log or the page.
- GitHub: a fine-grained token (`github_pat_` only) for the connected repo, Issues: Read and write, with an expiry; the page says it can also edit, label and close that repo's issues, and refuses the connection's own token. Jira: a scoped API token with the comment-writing scope and only the read scopes the comment endpoint needs, expiring, sent with its account's email.
- The connection's token stays read-only and never posts. Neither the hook nor the app reads `gh`'s sign-in, runs `gh`, or falls back to it. The command-line recorder keeps posting through `gh issue comment`.

### The CI step

- A copyable GitHub Actions step, pasted after the agent's step, `if: always()`. It downloads the recorder from the release that showed it, pinned by version, checks its sha256, and runs it over the runner's transcripts with the job's token (`issues: write`). It reads the ticket as above, and never fails the build: a failure is a warning. The page shows the step only until CI records; then one status line.

### The Recording usage page

In its own file for the repo's file-size limit: [`489-recording-usage-page.md`](489-recording-usage-page.md).

### Design docs

The build writes these rules into `src/README.md`'s module list, `.dependency-cruiser.cjs`, `cost-usage-records.md`, `cost-setups.md`, `cost-drawing.md`, `cost-screens.md`, `architecture-security.md` and `architecture-dependency-rules.md`, and the test seams it adds.

## Testing Decisions

- Test external behaviour at the seams in `architecture-test-seams.md`, never a module's insides.
- **Seam D (`test/cost/`):** reading records through `costingForTest`'s canned marked comments: `S` left out beside `S/…`, a run id once, shares spread and unspread, mixed setups measured for none, a record with no effort beside records of its model counted toward their setup, and one of another model making its ticket mixed; a ticket whose records all name no effort measured for none; outbox records read with the tracker's, a run id in both counted once; `usageRecord.ts` round-trips `v2` records, their run ids and `null` effort, and refuses a `v2` run id that isn't `<session id>/<uuid>` and a `v1` one with a `/`. Prior art: `usageRecords.test.ts`, `costForecast.test.ts`.
- **The hook and the CI step (`test/scripts/`):** driven through their inputs: `SessionEnd`'s stdin, transcript and meta fixtures written in the shapes #495 recorded (held, synthetic, cut-off and non-JSON lines, copies across files, worktree subagents, `HEAD`), a stand-in outbox folder (its files' versions, turns left by a killed hook, sessions removed once their transcripts are gone), a fake keychain and an injected transport answering 2xx, 401, 403, 404, rate limits and silence, and a clock. Prior art: `recordUsage.test.ts`, which also runs the built copy once with Node.
- **The app (`test/app/`):** the page's states, the install and removal of the entry on `settings.json` files written by the test (valid, invalid, edited, without `timeout`), the past-session count, the dialog opened from the address the Forecaster skill opens, and the sweep on start. A demo of each state ships in the PRs that build them.
- The real Claude Code, keychains on three systems and a real runner are checked by hand, recorded in their tickets' PRs.

## Out of Scope

- Harnesses other than Claude Code.
- Recording through OpenTelemetry, for agents beyond Claude Code: the later effort, [#503](https://github.com/random11235/forecaster-next-gen/issues/503).
- Moving the factory's own recording onto transcripts.
- Sessions in repositories no team connects to, and on branches that name no ticket.
- Choosing a session's ticket by hand.
- Any hosted collector: records live as comments on tickets.
- A daemon, a login item, or a skill that posts records (the Forecaster skill only opens the app's dialog and adds the CI step).
- A project-level hook entry in a repo's `.claude/settings.json`.

## Further Notes

Deliberate defaults, each the reading that changes least:

1. **How long transcripts are kept is left alone.** Turning recording on doesn't change Claude Code's `cleanupPeriodDays` (30 days by default; Claude Desktop's sessions longer). Past usage is what's still on disk; from then on every session is recorded when it ends.
2. **The branch rule stays.** `release/2026-12/214` lands on 2026, `v2/214` on 2, and `fix-214` records nothing; no team has said these shapes matter.
3. **`/implement-spec` keeps its worktree branches.** Its ticket subagents' worktrees don't name their tickets, so their turns land on the spec's ticket and are spread as shared usage, not recorded on their own tickets.
4. **The CI step is GitHub's.** It posts with the job's token to the connected repo. A team on Jira records CI runs only where a ticket later gives its CI a recording token.

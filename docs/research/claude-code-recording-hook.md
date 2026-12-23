# What Claude Code does that the recording hook relies on

Research date: 2026-12-07, for [#495](https://github.com/random11235/forecaster-next-gen/issues/495) on the map [#493](https://github.com/random11235/forecaster-next-gen/issues/493). It serves the spec [#489](https://github.com/random11235/forecaster-next-gen/issues/489), "The hook and the outbox" and "Further Notes".

[The cases ccusage found](#the-cases-ccusage-found) were added on 2026-12-20, for [#596](https://github.com/random11235/forecaster-next-gen/issues/596), on another machine and Claude Code version. Their sources are listed in that section.

Each answer is tagged with where it comes from:

- **[D]** documented in Claude Code's docs (`https://code.claude.com/docs/en/<page>`, written below as `docs/<page>#<anchor>`).
- **[C]** in the [CHANGELOG](https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md) only (its latest entry was 2.1.337).
- **[A]** in the [anthropics/claude-code-action](https://github.com/anthropics/claude-code-action) source (main).
- **[O]** observed on this machine. There are two kinds of observation:
  - **Transcripts:** a survey of every transcript under `~/.claude/projects`: 1,080 JSONL files (265 sessions, 815 subagent files), 68,797 assistant entries, Claude Code 2.1.227 to 2.1.337, entry timestamps from 2026-08-13 to 2026-12-07.
  - **Experiments:** headless runs with Claude Code 2.1.337, using logging `SessionStart` and `SessionEnd` hooks passed with `--settings`.

  Only field names, shapes, versions and counts were kept. No conversation text or paths are copied here.
- **[NF]** not found in any of these sources. An unknown is reported as unknown.

## Findings that change the spec's assumptions

1. **SessionEnd gets 1.5 seconds unless the hook asks for more.**
   - The spec abandons a slow read "after 5 seconds". Claude Code cancels the hook long before that.
   - [D] docs/hooks#sessionend: "SessionEnd hooks have a default timeout of 1.5 seconds. It applies when you exit, run `/clear`, or switch sessions with interactive `/resume`."
   - [O] 2.1.337, `-p`: a hook sleeping 1.3 s finished. Hooks sleeping 1.7 s and 2.5 s were "Hook cancelled". A hook with `"timeout": 20` that slept 8 s finished, and the run's exit waited for it (about 10 s in all).
   - **So:** the installed entry must carry its own `"timeout"`, which can be up to 60 s. That time is spent while Claude Code exits, so the hook still has to be fast.
   - [D] `CLAUDE_CODE_SESSIONEND_HOOKS_TIMEOUT_MS` also raises the limit. It is an environment variable, so it is no use to an installer.
   - [D] "Before v2.1.268 ... a hook without its own `timeout` was still canceled after 1.5 seconds". [C] 2.1.74: a hook's own `timeout` has been respected since then.
2. **A worktree subagent's transcript doesn't record the worktree's branch.**
   - [O] Of 197 subagent transcripts whose `.meta.json` names a `worktreeBranch`, 188 never record that branch in `gitBranch`.
     - Their `cwd` is the worktree's path in all 197.
     - Their `gitBranch` is the branch of the session's main checkout: in 178 of them, every recorded branch is one the parent session also recorded.
     - This research's own worktree subagent confirms it. It ran on `worktree-agent-…`, and every one of its turns was recorded on the parent session's branch.
   - **So:** user story 12 ("on the branch each subagent ran on") and Further Note 2 ("Its tickets' worktree subagents run on their own branches, so they land right") don't hold. Under `/implement-spec`, ticket subagents' usage would be recorded on the orchestrator's branch.
   - The subagent's `cwd`, or `worktreeBranch` in `subagents/agent-<id>.meta.json`, are the only traces of the worktree. `worktreeBranch` is the branch the worktree was created on, not one the agent switched to later. The worktree may already be gone when the hook runs.
3. **The transcript format is officially internal.**
   - [D] docs/sessions#where-transcripts-are-stored: "The entry format is internal to Claude Code and changes between versions, so scripts that parse these files directly can break on any release. To build on session data, use `/export` or the script interfaces instead."
   - [D] docs/monitoring-usage: the `requestId` join is "version-specific rather than a stable contract".
4. **The same API response can sit in more than one transcript file.**
   - [O] 840 of 34,164 distinct responses (by `message.id` + `requestId`) appear in two to seven files: 2.5%. Some are pairs of session files, some sets of subagent files.
   - [D] docs/how-claude-code-works#resume-or-fork-sessions: `--fork-session` and `/branch` copy "the history into a new session ID".
   - **So:** a cursor per session and run ids of `<session id>/<uuid>` won't stop the copied turns being counted again. Dedupe by `requestId` (or `message.id`) across sessions, not only within one file.
5. **Of the lines that repeat one response, the last is the one to keep.**
   - [D] docs/monitoring-usage: "An API response is persisted as one transcript entry per content block".
   - [O] 33,606 lines repeat a response already seen in the same file. 33,521 carry identical usage. In 73, `output_tokens` is higher on the later line, with the other counts unchanged. In 1, every count is lower.
   - **So:** the spec says dedupe "by its message id and request id", which is right, but keeping the first line under-counts output tokens. Keep the last line, or the highest `output_tokens`.
6. **Hooks can be skipped entirely.**
   - [D] docs/headless#start-faster-with-bare-mode: under `--bare`, "a hook in `~/.claude/settings.json` ... won't run", and bare mode "will become the default for `-p` in a future release".
   - [D] docs/hooks#workspace-trust: an interactive session "holds back hooks from every settings file, including your own `~/.claude/settings.json`, until you accept the workspace trust dialog".
   - [D] docs/managed-settings: `allowManagedHooksOnly` blocks user hooks, and `disableAllHooks` turns them all off.
   - **So:** the page's "recording is on" is not proof that a session was recorded. Turning recording on also records the sessions already on disk (a settled note on the map), and the same sweep could catch the sessions a hook missed.
7. **`effort` is absent on some real turns.**
   - [O] 64 of 68,797 assistant entries have no `effort`:
     - 42 are `message.model: "<synthetic>"` entries (API errors and stand-ins, with no `requestId` in 21 of them). These carry no real usage.
     - 22 are real `claude-haiku-4-5-20251001` turns in Claude Desktop sessions, with real usage. Every turn of every other model has `effort`.
   - **So:** strict reading would count those Haiku 4.5 turns as unreadable. A rule is needed for models that take no effort setting, and `<synthetic>` entries should be dropped without counting as skips.
8. **`gitBranch` is `"HEAD"` on detached checkouts.**
   - [O] 3,179 of 33,957 assistant turns in session files record `"HEAD"`. A scratch run in a non-git directory also recorded `"HEAD"`.
   - In CI, `actions/checkout` on a pull request leaves a detached HEAD, so the CI step will usually need the ticket from elsewhere (`GITHUB_HEAD_REF`, or the spec's `issue` input). This is **synthesis**, not tested on a runner.

## 1. SessionEnd: input, reasons, time limit, coverage, network

- **Input [D]** (docs/hooks#sessionend):
  - the common fields `session_id`, `transcript_path`, `cwd` and `hook_event_name`, plus `reason`;
  - `prompt_id` when a prompt has been sent;
  - `scratchpad_dir` from 2.1.257.

  `permission_mode` is not sent to every event.

  [O] 2.1.337 `-p` sent `session_id`, `transcript_path`, `cwd`, `prompt_id`, `hook_event_name` and `reason`.
- **`reason` values [D]:** `clear`, `resume` (interactive `/resume`), `logout`, `prompt_input_exit`, `other`. `bypass_permissions_disabled` was removed in 2.1.234.

  [O] Every `-p` end gave `other`: a normal exit, SIGINT and SIGTERM alike.
- **Time limit:** 1.5 s by default. See finding 1.
  - [D] A hook's own `timeout`, up to 60 s, extends it, as does `CLAUDE_CODE_SESSIONEND_HOOKS_TIMEOUT_MS`.
  - [D] A hook that leaves a background child holding stdout/stderr open can take up to 10 s.
  - [D] `"async": true` hooks have no enforced timeout, but `-p` "kills any async hook still running at teardown".
- **Which endings run it:**
  - [D] exit, `/clear`, interactive `/resume` and logout.
  - [D] docs/headless#stop-a-run-with-sigterm: `-p` exits 143 on SIGTERM and "then runs SessionEnd hooks". [C] 2.1.132: an external SIGINT runs the graceful shutdown.
  - [O] 2.1.337 `-p`: SessionEnd fired on a normal exit, on SIGINT and on SIGTERM.
  - [C] 2.1.300: "Fixed SessionEnd hooks sometimes not running when you exit while a background command is still running".
  - **[NF]** A crash or SIGKILL. No hook can run then, so the session's turns are only picked up later by a sweep of the transcripts on disk.
- **An interrupted turn's usage is partly lost [O].** After SIGINT, the transcript held one assistant entry with early streaming counts (6 output tokens), and the `result` event reported 0 tokens. After SIGTERM, the transcript held no assistant entry at all.
- **Blocking and delay [D].** SessionEnd "can't block session termination". Its JSON output is discarded, and exit code 2 only shows stderr. Claude Code waits for the hook, up to its time limit, before exiting.
- **Network:** the docs say nothing either way **[NF]**. [O] A `curl` to api.github.com from a SessionEnd hook returned 200. Nothing stops the hook using the network. The spec's choice not to is a design choice, which the 1.5 s default supports.

## 2. Headless (`claude -p`)

- **Fires SessionEnd:**
  - [O] 2.1.337: yes, with `reason: "other"`. SessionStart fired too, with `source: "startup"`, or `"resume"` on `--resume` and `--continue`.
  - [D] Only the SIGTERM case is written down. The SDK in TypeScript supports SessionStart and SessionEnd callbacks. Python's `HookEvent` does not.
- **Writes a transcript:**
  - [D] docs/sessions: yes, kept out of the session picker and `claude --continue`.
  - [O] 2.1.337: yes, `~/.claude/projects/<project>/<session-id>.jsonl`.
  - [D] Ways it can be skipped or trimmed:
    - `--no-session-persistence` (print mode only) and `CLAUDE_CODE_SKIP_PROMPT_HISTORY=1` stop it being saved;
    - the SDK option `persistSession: false` does the same;
    - `CLAUDE_CODE_TRANSCRIPT_LOCAL_GC=1` (2.1.287 and later) trims `-p` and SDK transcripts over 5 MB, usage lines included;
    - `--bare` (see finding 6) skips the user's hooks.
- **Telling headless from interactive:**
  - [NF] No hook input field says so.
  - [O] The hook's environment has `CLAUDE_CODE_ENTRYPOINT`: `sdk-cli` under `-p`. This is not in the environment-variable docs [NF].
  - [O] Every transcript entry carries `entrypoint`. Seen values: `cli`, `sdk-cli` (12 sessions, `-p`), `claude-desktop` and `claude-vscode`.
  - [D] The same set is documented only as the OpenTelemetry attribute `app.entrypoint` (docs/monitoring-usage): `cli`, `sdk-cli`, `sdk-ts`, `sdk-py`, `claude-vscode`, `claude-desktop`, `remote`.
  - [A] `claude-code-action` sets `CLAUDE_CODE_ENTRYPOINT=claude-code-github-action`.
  - [O] Some entries also carry `sessionKind: "bg"`, its meaning undocumented.
- **`result.session_id` equals the transcript's `sessionId`:**
  - [O] 2.1.337: yes. The `--output-format json` `session_id`, the hook's `session_id`, the transcript's file name and every entry's `sessionId` were the same UUID across a run, a `--resume` and a `--continue`.
  - [D] The docs pipe `.session_id` into `--resume`. They don't state the equality outright.
  - [O] Exception: in 7 of 265 session files, some entries carry a `sessionId` other than the file name. All are Claude Desktop sessions, several with `relocated` or `derived-from` entries.
  - **So:** read the file at `transcript_path` and don't filter its entries by session id.

## 3. Resumed sessions

- **Same id and file [D]** (docs/how-claude-code-works#resume-or-fork-sessions): `--continue` and `--resume` reopen a session "under the same session ID and" append "new messages to the existing conversation".
  - [O] 2.1.337 `-p`: both appended to the same file, under the same id. Each fired its own SessionStart (`resume`) and SessionEnd.
- **Forks [D]:** `--fork-session` and `/branch` copy the history into a new session id and file. See finding 4 for how often responses repeat across files.
  - [D] `/clear` starts a new session id. SessionStart's `source` can be `startup`, `resume`, `clear`, `compact` or `fork`.
  - [D] Two processes resuming one session "both write to one transcript".
  - [C] 2.1.261: `-p --resume <file>` with a malformed id resumes "under a fresh session ID".
- **Effect on counting usage:** the cursor ("the last line already recorded") works for appends. It can't see a fork's copied history, and two writers to one file can interleave their lines.

## 4. How long transcripts are kept, and where subagents' live

- **`cleanupPeriodDays` [D]** (docs/settings-reference#cleanupperioddays):
  - The default is `30`, and the value is "a whole number, minimum `1`". `0` fails validation, and the docs suggest a large value such as `3650` instead.
  - No maximum is documented. [C] 2.1.310 fixed a very large value deleting recent files.
  - The sweep runs silently after a session starts.
  - Since 2.1.248, transcripts of sessions started or last continued in Claude Desktop or Cowork are kept past this period, unless `desktopSessionCleanupPeriodDays` is set.
  - [C] 2.1.89: before then, `0` silently turned transcript saving off.
- **What it deletes [D]** (docs/claude-directory#cleaned-up-automatically): the session's `.jsonl`, its `subagents/` folder ("removed with the parent session transcript when it ages out"), `tool-results/` and more.
- [O] The setting isn't set here. Only 2 session files (both CLI) were last modified more than 30 days ago, the oldest 54 days ago. Entries go back to 2026-08-13, in files that were active more recently. That fits the 30-day default, measured from a file's last activity, with the sweep running only when a session starts.
- **Subagent transcripts:**
  - [D] They live under `projects/<project>/<session-id>/subagents/`, "in the same format as the session transcript".
  - [O] The files are `agent-<agentId>.jsonl`, beside `agent-<agentId>.meta.json`. The meta file's keys include `agentType`, `worktreePath`, `worktreeBranch`, `spawnedWithWorktree`, `effort` and `model`.
  - [O] 34,302 of 34,860 subagent assistant entries carry the parent's `sessionId`. The other 558 are in relocated Claude Desktop sessions.
  - [O] Entries carry `isSidechain: true` and `agentId`.
  - The `agent-*.jsonl` name and the meta file are [NF].

## 5. How stable the fields are

- **Documented?** No. The format is internal and "can break on any release" (finding 3). Only `requestId` on assistant entries, and the one-entry-per-content-block rule, are mentioned (docs/monitoring-usage), and the docs call that join version-specific.
- **Presence [O]**, on all 68,797 assistant entries from 2.1.227 to 2.1.337:

  | Field | Assistant entries missing it |
  |---|---|
  | `message.usage` | 0 |
  | `message.model` | 0 |
  | `message.id` | 0 |
  | `version` | 0 |
  | `gitBranch` | 0 (3,179 are `"HEAD"` in session files) |
  | `sessionId` | 0 |
  | `uuid` | 0 |
  | `requestId` | 21, all `<synthetic>` |
  | `effort` | 64: 42 `<synthetic>`, 22 Haiku 4.5 (finding 7) |

  - `message.usage` always has `input_tokens`, `output_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`, `cache_creation`, `service_tier` and `inference_geo`. Newer keys (`server_tool_use`, `iterations`, `speed`, `fallback_credit`, `output_tokens_details`) are on most entries.
  - `effort` is a top-level key of the entry, not part of `message`. Seen values: `low`, `medium`, `high`, `xhigh`.
  - A newer `perTurnEffort` key equals `effort` except on 54 `claude-sonnet-5` entries (`effort: "high"`, `perTurnEffort: null`) and 23 `<synthetic>` ones. Which one is the effort actually sent is **unknown**.
- **Changes over time [C]:**
  - 2.1.97 and 2.1.98: entries carry "final token usage instead of streaming placeholders".
  - 2.1.152: `cache_creation_input_tokens` reading 0, fixed.
  - 2.1.212: effort recorded on each assistant message, so transcripts before 2.1.212 have no `effort`.
  - 2.1.300: transcripts also record each request's system prompt, tools and parameters, so files are larger.
  - 2.1.307: "Fixed subagent transcripts recording placeholder token usage", so subagent usage before 2.1.307 is unreliable.
  - 2.1.311: `-p` and SDK entries written out of order, fixed.
  - 2.1.323: subagent transcripts after a WorktreeCreate hook saved apart, fixed.
- **Also [D]:** the file at `transcript_path` "is written asynchronously and may lag the in-memory conversation". Whether the file is complete at the moment SessionEnd runs was **not tested**. The hook should tolerate a last line that is cut off.

## 6. Windows, `CLAUDE_CONFIG_DIR` and managed settings

- **Shell [D]** (docs/hooks#command-hook-fields):
  - A command hook's `shell` defaults to `"bash"`, which "runs the command in Git Bash on Windows and in `sh` on macOS and Linux". Without Git Bash, Windows uses `"powershell"`.
  - The exec form (`args`, no shell) needs a real `.exe` on Windows. `node` plus a script path is the documented pattern. [C] 2.1.139 added `args`; an older version ignores it and runs `command` alone.
  - `CLAUDE_CODE_GIT_BASH_PATH` points Claude Code at `bash.exe`.
  - [C] 2.1.47: hooks moved from `cmd.exe` to Git Bash. 2.1.120: Git Bash is no longer required, and PowerShell is used when it's absent.
- **`~` expansion: [NF].** The docs' examples use `~/` in shell-form commands. Git Bash and `sh` expand it, and PowerShell expands `~` only as a path argument to its own cmdlets, so how `node ~/.forecaster/…` behaves there is not established. An absolute path written at install time, such as `%USERPROFILE%\.forecaster\recordUsage.js`, resolved by the app, avoids the question.
- **`node` on `PATH`: [NF].** The hook inherits Claude Code's environment, and nothing documents more. If Claude Code was started from somewhere without Node on `PATH`, `node` won't be found, so the installer could write the absolute path of the Node that runs the app.
- **Where settings live [D]** (docs/settings):
  - `~/.claude` is `%USERPROFILE%\.claude` on Windows.
  - With `CLAUDE_CONFIG_DIR` set, "settings, session history, and plugins" move there: both `settings.json` and `projects/`. It is honoured in the shell, user and managed settings, but not in a project's or local `env` [C 2.1.251].
  - `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1` removes `CLAUDE_CONFIG_DIR` from the environment hooks see. Read `transcript_path` from stdin rather than rebuilding it.
- **Managed settings [D]** (docs/managed-settings):
  - macOS: `/Library/Application Support/ClaudeCode/managed-settings.json`.
  - Linux and WSL: `/etc/claude-code/`.
  - Windows: `C:\Program Files\ClaudeCode\`. The legacy `C:\ProgramData` is not read.
  - Also: `managed-settings.d/`, the macOS profile `com.anthropic.claudecode`, the `HKLM`/`HKCU\SOFTWARE\Policies\ClaudeCode` registry key, and server-managed settings.
  - `allowManagedHooksOnly` blocks user hooks.

## 7. GitHub Actions with `anthropics/claude-code-action`

- **How it runs Claude [A]:**
  - It calls the Agent SDK's `query()` (`base-action/src/run-claude-sdk.ts`), not `claude -p`, and installs the CLI to `~/.local/bin`.
  - It sets `CLAUDE_CODE_ENTRYPOINT=claude-code-github-action` and `CLAUDE_CODE_ACTION=1`.
  - It doesn't set `CLAUDE_CONFIG_DIR` or `persistSession`. With the SDK's default, transcripts are written to the runner's `~/.claude/projects/`.
  - `settingSources` defaults to `user`, `project` and `local`.
- **Left on the runner?**
  - [A] Nothing in the action deletes `~/.claude` or `~/.claude/projects`. Its cleanup removes a signing key, prompt folders, `.claude-pr/`, the OIDC token folder, and files it restored from the base branch.
  - So a later step in the same job should find the transcripts under `~/.claude/projects/`. This was **not run on a runner**. A GitHub-hosted runner's disk is gone after the job.
- **Another source [A]:** `execution_file` (`$RUNNER_TEMP/claude-execution-output.json`) is a JSON array of every SDK message, including the final `result` with its `session_id` and usage.
- **Caveats [A]:**
  - The action's `settings` input is shallow-merged into `~/.claude/settings.json`, so a `hooks` key there replaces any hooks already in the file.
  - `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1` is set when `allowed_non_write_users` is used.
  - Whether SessionEnd fires inside the action is **[NF]**. The CI step reads the transcripts afterwards, so it doesn't depend on that.
  - Pull-request checkouts are detached, so expect `gitBranch: "HEAD"` (finding 8).

## The cases ccusage found

Research date: 2026-12-20, for [#596](https://github.com/random11235/forecaster-next-gen/issues/596). On 2026-12-19, a read of [ccusage](https://github.com/ccusage/ccusage)'s Claude adapter (v20.1.3) found four cases the reading rules (ADRs [0009](../adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md) and [0011](../adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md)) might miss. Each was checked here.

### Where this comes from

- **[O]** observed on the machine that ran #596: a GitHub Actions runner with Claude Code **2.1.331**, the only version on it. It held four transcript files, 100 assistant lines and 34 distinct responses in all:
  - #596's own session, run by the factory (`entrypoint: "sdk-cli"`);
  - a copy of that session under another id, made by hand with `sed` for the experiment, and a headless `claude -p --resume <copy> --fork-session` run of it. The run had no sign-in, so its only new turn was a `<synthetic>` API error, but Claude Code copied the history into the fork's file first;
  - a headless run that failed for want of a sign-in.

  The runner had no sign-in, so nothing that needs the API could be run: no `/btw`, no `/compact` or auto-compact, no advisor call. `/branch` answered "isn't available in this environment" under `-p`, and the Agent SDK's `fork_conversation` control request answered `unsupported`.
- **[B]** Claude Code 2.1.331's own code: the JavaScript bundled in its binary (`@anthropic-ai/claude-code/bin/claude.exe`), read with `strings`. Its names are minified, so the code is quoted by what it does, not by name. This says what that version writes, not what older versions wrote.
- **[R]** ccusage's report, as the ticket gives it ([ccusage #913](https://github.com/ccusage/ccusage/issues/913) for `/btw`). Not read here: #596 was built with no access to GitHub.

The redacted transcripts are in [`test/recording/fixtures/transcripts/`](../../test/recording/fixtures/transcripts/README.md), marked real or constructed.

| Case                                              | On a real transcript                 | In 2.1.331's code                                                       | So                                                                             |
| ------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `/btw` replays a response under a new `requestId` | Not seen: no `/btw` file here        | Ruled out: a side question writes no transcript                         | Key on `message.id`, which counts a replay once in any version that writes one |
| Advisor usage in `message.usage.iterations`       | Not seen: no advisor use here        | Confirmed: `advisor_message` iterations, apart from the response's own  | Hold a turn whose `iterations` has a type other than `message`                 |
| Auto-compact copies with zeroed counts            | Not seen: no compacted session here  | Confirmed: copies with the four top-level counts set to 0               | Drop a line whose four counts are all 0                                        |
| Forks mark copies with `forkedFrom.sessionId`     | Confirmed for `--fork-session`'s copy, marked by `requestSessionId`, not `forkedFrom` | Confirmed: `/branch` and the SDK's fork write `forkedFrom`              | Counted once already; a line names the session that made the request           |

### 1. `/btw` side questions, and the response key

- [R] ccusage: `/btw` side-question files replay a parent's responses with the same `message.id` and a new `requestId`, cache reads included.
- [B] 2.1.331 asks a side question as a one-turn fork of the conversation with `skipTranscript: true` and `querySource: "side_question"`, no tools and no cache write. Nothing about it reaches a transcript. The Agent SDK's `askSideQuestion` sends the same request (`side_question`) to the CLI, so it writes none either.
- [O] No file here holds a side question.
- **So:** ruled out for 2.1.331. Which versions wrote the files ccusage saw is **[NF]**, and a sweep reads transcripts up to 30 days old, which may come from an older version.
- [O] On every real line here, `message.id` and `requestId` pair one to one: 34 `message.id`s, 34 `requestId`s, none shared. A response's content-block lines share both, and a fork's copies keep both. The 2026-12-07 survey counted distinct responses by the pair too (finding 4).
- **The response key Claude Code needs is `message.id`, with `requestId` still read.** A replay that keeps `message.id` and changes `requestId` differs by `requestId`, and by the pair, so either would count it twice. `message.id` counts it once, and loses nothing the others catch: no real line gives one `message.id` two requests. `requestId` stays a field read, so a line without one is held as today: only `<synthetic>` lines lack it (finding 7's table), and those are dropped first.

### 2. Advisor usage in `message.usage.iterations`

- [R] ccusage: advisor usage sits in `message.usage.iterations` under its own model, and reading the top-level counts misses it.
- [B] An item of `iterations` has a `type`: `message`, `fallback_message`, `advisor_message` or `compaction`. Claude Code's own count of context takes the top-level counts, or the last iteration that is neither `advisor_message` nor `compaction`. A separate function lists the `advisor_message` iterations. The advisor's model is the `advisorModel` setting, apart from the session's model.
- [O] All 100 real lines carry `iterations`. Each holds one item, of type `message`, whose four counts equal the top-level ones. No `message` item names a model.
- **So:** the shape is confirmed in 2.1.331's code, not on a transcript. Whether the top-level counts include the advisor's tokens, and which keys an `advisor_message` item carries, are **[NF]**. A reader of the top-level counts alone would record a turn that used the advisor without the advisor's tokens, under the session's model: the loss ADR 0009 exists to prevent.

### 3. Auto-compact copies a response with zeroed top-level counts

- [R] ccusage: after auto-compact, Claude Code copies a response with zeroed top-level counts.
- [B] 2.1.331's compaction code copies the messages it keeps with new `uuid`s. Each assistant copy keeps `message.id`, `requestId` and the rest of the entry, and sets `input_tokens`, `output_tokens`, `cache_creation_input_tokens` and `cache_read_input_tokens` to 0, leaving the rest of `usage`, `iterations` included, as it was. Claude Code's own count ignores `iterations` where the four top-level counts sum to 0.
- [O] No session here was compacted. The 2026-12-07 survey found one response whose later line had every count lower than its earlier one (finding 5), which may have been such a copy.
- **So:** confirmed in 2.1.331's code, not on a transcript. The copy is a later line of the same response, so ADR 0011's "a response's tokens are its last line's" would record it with no tokens, and a writer that saw the original first would skip the copy only by luck of order. A reader falling back to `iterations` when the top-level counts are 0 would count the copy's tokens a second time.

### 4. Forks mark copied entries

- [R] ccusage: Agent SDK forks mark copied entries with `forkedFrom.sessionId`.
- [O] `claude -p --resume <S> --fork-session` copied the history of `S` into a new file `F`. Each copied assistant line keeps its `uuid`, `message.id`, `requestId`, usage, `timestamp` and `version`, takes `sessionId: F`, and gains `requestSessionId: S`. None has `forkedFrom`. The 18 assistant lines copied matched the source's line for line.
- [B] `/branch`, and the fork the Agent SDK asks for, write each copy with `forkedFrom: {sessionId: S, messageUuid}` and `requestSessionId`. Claude Code's own answer to "which session made this request" is `requestSessionId`, else `forkedFrom.sessionId`, else `sessionId`.
- **So:** confirmed. The copies are counted once already, by the response key across files (finding 4). What changes is which session a line names: by `sessionId`, a copy recorded from `F` first, say by `F`'s hook when `S`'s never ran, names `F`, and the same response read from `S` first names `S`. Naming the session that made the request, as Claude Code does, makes the same response the same line whichever file is read first.

## Sources

- Claude Code docs, read 2026-12-07:
  - [hooks](https://code.claude.com/docs/en/hooks): `#sessionend`, `#timeouts`, `#command-hook-fields`, `#workspace-trust`
  - [sessions](https://code.claude.com/docs/en/sessions): `#where-transcripts-are-stored`, `#branch-a-session`
  - [settings-reference](https://code.claude.com/docs/en/settings-reference): `#cleanupperioddays`, `#desktopsessioncleanupperioddays`
  - [claude-directory](https://code.claude.com/docs/en/claude-directory): `#cleaned-up-automatically`
  - [headless](https://code.claude.com/docs/en/headless)
  - [cli-reference](https://code.claude.com/docs/en/cli-reference)
  - [how-claude-code-works](https://code.claude.com/docs/en/how-claude-code-works): `#resume-or-fork-sessions`
  - [monitoring-usage](https://code.claude.com/docs/en/monitoring-usage)
  - [settings](https://code.claude.com/docs/en/settings)
  - [managed-settings](https://code.claude.com/docs/en/managed-settings)
  - [env-vars](https://code.claude.com/docs/en/env-vars)
  - [agent-sdk/hooks](https://code.claude.com/docs/en/agent-sdk/hooks)
  - [github-actions](https://code.claude.com/docs/en/github-actions)
- Claude Code [CHANGELOG](https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md), through 2.1.337. The versions are cited inline.
- [anthropics/claude-code-action](https://github.com/anthropics/claude-code-action), main: `action.yml`, `base-action/src/run-claude-sdk.ts`, `base-action/src/parse-sdk-options.ts`, `base-action/src/execution-file.ts`, `base-action/src/setup-claude-code-settings.ts`, `src/entrypoints/run.ts`.
- Observations [O] on this machine, 2026-12-07:
  - a field and count survey of `~/.claude/projects` (2.1.227 to 2.1.337);
  - five headless 2.1.337 runs, with `claude-haiku-5-5`, in an empty scratch directory: run, `--resume`, `--continue`, SIGINT and SIGTERM;
  - two runs measuring the SessionEnd time limit.
- For [the cases ccusage found](#the-cases-ccusage-found), 2026-12-20:
  - the four transcript files on #596's runner, Claude Code 2.1.331, and its `--fork-session` run;
  - Claude Code 2.1.331's binary, read with `strings`;
  - ccusage's Claude adapter, v20.1.3, as #596 reports it, and [ccusage #913](https://github.com/ccusage/ccusage/issues/913).

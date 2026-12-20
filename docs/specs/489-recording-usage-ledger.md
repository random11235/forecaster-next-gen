# Spec #489: the ledger

The ledger of [Spec: Recording usage turns on with one click](489-recording-usage.md), kept in a file of its own for the repo's file-size limit. Published, it sits in #489's body under **Implementation Decisions**, as its section **The ledger**. The owner chose this format on 2026-12-20.

### What a line is

- **One line per model response.** Each computer keeps a ledger of the responses it recorded, in JSON Lines: one JSON object per line, UTF-8, keys in a fixed order, so the same response is always the same bytes. It is append-only, and lives in the app's data folder, outside any repo and outside Claude Code's folder, in one file per month of the response's `time`, such as `usage/2026-12.jsonl`.
- **The ticket is an optional label.** A line names the ticket its turn's branch names, or none. Costing doesn't need a ticket: a line with none counts on this computer as usage all the same.
- **OpenTelemetry's names and meanings.** Keys follow OpenTelemetry's gen-ai attribute names where the meaning matches, as flat dotted keys. Forecaster's own keys sit under `forecaster.`. Token counts take OpenTelemetry's meanings: input includes both cache kinds, and output includes reasoning. `cost/` prices uncached input as input less cache read and cache write. The gen-ai conventions are still marked development, so the ledger depends on no OpenTelemetry library or schema URL, and keeps its own key if OpenTelemetry renames one, until a new version adopts it.

### The fields

| Key                                                                             | Required | Meaning                                                                                                                                         |
| ------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `forecaster.record.version`                                                     | yes      | The line format's version, `1`.                                                                                                                 |
| `forecaster.record.id`                                                          | yes      | The dedupe key: `<harness>:` plus the sha256 hex of the harness's response key.                                                                 |
| `forecaster.record.kind`                                                        | yes      | `response`, or `run` for a whole run read from a `result` event, which has no per-response ids.                                                 |
| `forecaster.recorder`                                                           | yes      | `hook`, `sweep`, `ci`, `cli` or `otel`.                                                                                                         |
| `time`                                                                          | yes      | When the response happened, from the transcript's `timestamp`, as a UTC instant.                                                                |
| `forecaster.recorded_at`                                                        | yes      | When the line was written.                                                                                                                      |
| `forecaster.harness.name`, `forecaster.harness.version`                         | yes      | As agent setups name the harness (`claudeCode`), and its version.                                                                               |
| `gen_ai.provider.name`                                                          | yes      | OpenTelemetry's value, such as `anthropic`.                                                                                                     |
| `gen_ai.response.model`                                                         | yes      | The model id exactly as the agent wrote it, normalised when read ([#470](https://github.com/random11235/forecaster-next-gen/issues/470)).       |
| `gen_ai.request.reasoning.level`                                                | yes      | The effort, or `null` where none is named.                                                                                                      |
| `gen_ai.conversation.id`                                                        | yes      | The agent's session id: the session that made the request, so a fork's copy keeps its original's. A subagent's lines take their session's.      |
| `gen_ai.usage.input_tokens`                                                     | yes      | All input, cache included.                                                                                                                      |
| `gen_ai.usage.cache_read.input_tokens`, `gen_ai.usage.cache_write.input_tokens` | yes      | Each part of input.                                                                                                                             |
| `gen_ai.usage.output_tokens`                                                    | yes      | All output, reasoning included.                                                                                                                 |
| `gen_ai.usage.reasoning.output_tokens`                                          | no       | Part of output, where the agent reports it.                                                                                                     |
| `forecaster.usage.cache_write_1h.input_tokens`                                  | no       | Part of cache write, where the agent splits 1-hour writes from 5-minute ones.                                                                   |
| `forecaster.speed`                                                              | no       | `fast` or `normal`, where the agent reports it.                                                                                                 |
| `forecaster.ticket`                                                             | no       | `{"tracker": "github", "project": "<owner>/<repo>", "ref": "214"}`, or Jira's site, project key and issue key. Absent where no ticket is named. |

Counts are integers of 0 or more, and a line whose cache counts exceed its input is unreadable. The repo publishes the line's JSON Schema, version 1, beside `cost-usage-records.md`, so other tools can read the ledger. A line never names a milestone: a ticket can move between milestones, so usage by milestone joins lines to the tracker's tickets when it is read.

### Each response once

[ADR 0011](../adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md)'s guarantee stays: each response counts once.

- **The id names the response, not the recorder.** For Claude Code the response key is `message.id`, with `requestId` still read ([ADR 0011](../adr/0011-each-response-is-counted-once-whichever-recorder-saw-it.md)). [#596](https://github.com/random11235/forecaster-next-gen/issues/596)'s check found that a `/btw` replay, as ccusage reports it, keeps `message.id` under a new `requestId`, so `requestId`, or the two together, would count it twice; Claude Code 2.1.331 writes no such file ([the research](../research/claude-code-recording-hook.md#the-cases-ccusage-found)).
- **The ledger is the memory.** A writer skips a response whose id is already in the ledger, in any month's file, and a response already there isn't rewritten. This replaces the outbox's set of `requestId`s. A ledger lost with its transcripts still on disk is rebuilt with the same ids.
- **Run lines give way to response lines.** A `run` line for session `S` counts only where no `response` line names `S`: ADR 0011's `S` against `S/…` rule, moved into the ledger.

### Versions

A reader reads lines strictly, as [ADR 0009](../adr/0009-transcripts-are-read-strictly-and-held-not-guessed.md) reads transcripts, and knows every version up to its own. Adding a field is a new version, and a field's meaning never changes within one. A line of a newer version than the reader knows stops it, as a newer file does ([the hook](489-recording-usage-hook.md)).

### Privacy

- **Never on a line:** prompt or response content, tool names and arguments, file paths, `cwd`, the git branch, the remote URL, hostnames, OS user names, emails, and account or organisation ids.
- **The branch is read, never kept.** Only the ticket it names is kept, so a branch named after a customer or an incident stays in the machine's git.
- **The ticket's project** is on the line, as a ticket number alone is ambiguous across repos. It is posted only to that project's own tracker.
- **Session ids are hashed on export.** Whatever leaves the computer carries the sha256 of the session id, never the id that names the transcript file.
- **No machine id.** Nothing on a line or in a comment says which computer or person recorded it. A team store may add a machine id to what it receives, if it needs one: that is its own spec's call.

### Exporting to tickets

- **One summed comment per ticket.** For each ticket with lines not yet exported, the exporter writes one usage comment under the marker `Forecaster usage record v2` (`"version": 2`), naming its ticket, summing tokens per model and keeping harness and effort, which may be `null`. Its run id is `<sha256 of the session id>/<uuid>`, given when the comment is queued. An export sums one session's new lines, and never lines from two month files.
- **Lines with no ticket are never exported.** They count on this computer only; the CI step's go with its runner, and its log gives only their count. A team store, which could take them, is left to a later spec and its own ADR.
- **The export log.** For each month, beside its ledger file, the computer logs each comment's run id and the ledger ids it summed. A line counts as exported once its ticket accepts its comment. When this app reads comments back, it skips a run id in the log, as its lines already count.

### Retention

- **12 months by default.** When it starts, the app deletes each whole month file once every day in it is more than 12 months old, with that month's export log. On 2026-12-20, `2025-11.jsonl` and older go, and `2025-12.jsonl` stays. Once a month's export log is gone, its posted comments count from the tracker again.
- **Never an unexported ticket's line.** A line that names a ticket but isn't exported yet stays until it is, or until the developer removes its comment from the page. A month file holding one is kept until then.
- **One setting.** The number of months lives in one setting, read by the app and the hook. No page changes it yet: a later ticket can let the developer choose. Shortening it deletes months for good, and lengthening it can't bring them back.
- No writer records a response from a month already past the cutoff, so a transcript kept longer than the ledger isn't recorded again.
- Comments already posted, and comments queued, aren't touched. Reference sets come from posted comments, so retention doesn't limit them. It does limit usage with no ticket, and the usage of a developer who records but never posts.
- Claude Code keeps transcripts 30 days by default (`cleanupPeriodDays`), so the ledger is the computer's only long-term history of its usage. The page says how long it is kept.

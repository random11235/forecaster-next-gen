# Transcript fixtures for parity with ccusage

Written for [#611](https://github.com/random11235/forecaster-next-gen/issues/611). [`ccusageParity.test.ts`](../../ccusageParity.test.ts) sweeps each case through `recording/` and checks it against what [ccusage](https://github.com/ccusage/ccusage) 20.1.4 counted on the same transcripts. ccusage is neither a runtime nor a dev dependency: its numbers were taken by hand and are written into the test.

Each folder is one Claude Code `projects/<project>/` folder, as in [`../transcripts/`](../transcripts/README.md), whose folders the test uses too. A file is named by its session id. `two-project-folders/` holds two project folders, `a/` and `b/`, with one session's transcript in each. `fork-copy/` is `../transcripts/fork-session/`'s copy `…0002` alone, real. Every other file here is constructed: lines in the shape Claude Code 2.1.331 writes, on `main`, content `[redacted]`, each response 3 input, 2,000 cache write and 10,000 cache read tokens.

| Folder                      | The edge case                                                     | Forecaster beside ccusage                                                  |
| --------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `streamed-last-most/`       | A response streamed over three lines, its output growing          | Same                                                                       |
| `streamed-last-fewer/`      | A response whose last line has less output than its first         | Differs: the last line’s tokens (ADR 0011), where ccusage keeps the most   |
| `one-message-two-requests/` | One `message.id` under two `requestId`s in one file               | Differs: one response (ADR 0011), where ccusage counts two                 |
| `two-project-folders/`      | One session's transcript in two project folders                   | Same                                                                       |
| `non-json-line/`            | A line that isn't JSON, before the last                           | Same                                                                       |
| `cut-off-last-line/`        | A last line cut off mid-write                                     | Differs: held with the response before it (ADRs 0009, 0011)                |
| `api-error/`                | An API error: `<synthetic>`, `isApiErrorMessage`, every count 0   | Same totals; the line is dropped (ADR 0009)                                |
| `synthetic-with-tokens/`    | A `<synthetic>` line with tokens, which Claude Code doesn't write | Differs: dropped (ADR 0009), where ccusage counts it                       |
| `no-request-id/`            | A response's line with no `requestId`                             | Differs: held (ADR 0009), where ccusage counts it                          |
| `no-message-id/`            | A response's two lines with no `message.id`                       | Differs: held (ADR 0009), where ccusage counts each line                   |
| `no-timestamp/`             | A response's line with no `timestamp`                             | Same totals; held (ADR 0009), where ccusage skips it                       |
| `no-usage/`                 | A response's line with no `message.usage`                         | Same totals; held (ADR 0009), where ccusage skips it                       |
| `fork-copy/`                | A `--fork-session` copy, read without its source                  | Differs: names the source session (ADR 0011), where ccusage names the copy |

## Running ccusage by hand

Lay the case's project folders out under one `projects/` folder, and point `CLAUDE_CONFIG_DIR` at its parent:

```sh
d=$(mktemp -d) && mkdir "$d/projects"
cp -r test/recording/fixtures/ccusage/streamed-last-most "$d/projects/p1"
CLAUDE_CONFIG_DIR="$d" npx ccusage@20.1.4 claude session --json --offline
```

ccusage's `inputTokens` is uncached input. The ledger's `gen_ai.usage.input_tokens` includes both cache kinds, so the test compares it less cache read and cache write. ccusage lists no response ids: the responses it counts are those whose tokens make up its totals.

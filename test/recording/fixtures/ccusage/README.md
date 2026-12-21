# Transcript fixtures for parity with ccusage

Written for [#611](https://github.com/random11235/forecaster-next-gen/issues/611). [`ccusageParity.test.ts`](../../ccusageParity.test.ts) sweeps each case through `recording/` and checks it against what [ccusage](https://github.com/ccusage/ccusage) 20.1.4 counted on the same transcripts. ccusage is neither a runtime nor a dev dependency: its numbers were taken by hand and are written into the test.

Each folder is one Claude Code `projects/<project>/` folder, as in [`../transcripts/`](../transcripts/README.md), whose folders the test uses too. A file is named by its session id. `two-project-folders/` holds two project folders, `a/` and `b/`, with one session's transcript in each. `fork-copy/` is `../transcripts/fork-session/`'s copy `…0002` alone, real. Every other file here is constructed: lines in the shape Claude Code 2.1.331 writes, on `main`, content `[redacted]`, each response 3 input, 2,000 cache write and 10,000 cache read tokens.

| Folder                      | The edge case                                                     |
| --------------------------- | ----------------------------------------------------------------- |
| `streamed-last-most/`       | A response streamed over three lines, its output growing          |
| `streamed-last-fewer/`      | A response whose last line has less output than its first         |
| `one-message-two-requests/` | One `message.id` under two `requestId`s in one file               |
| `two-project-folders/`      | One session's transcript in two project folders                   |
| `non-json-line/`            | A line that isn't JSON, before the last                           |
| `cut-off-last-line/`        | A last line cut off mid-write                                     |
| `api-error/`                | An API error: `<synthetic>`, `isApiErrorMessage`, every count 0   |
| `synthetic-with-tokens/`    | A `<synthetic>` line with tokens, which Claude Code doesn't write |
| `no-request-id/`            | A response's line with no `requestId`                             |
| `no-message-id/`            | A response's two lines with no `message.id`                       |
| `no-timestamp/`             | A response's line with no `timestamp`                             |
| `no-usage/`                 | A response's line with no `message.usage`                         |
| `fork-copy/`                | A `--fork-session` copy, read without its source                  |

## Running ccusage by hand

Lay the case's project folders out under one `projects/` folder, and point `CLAUDE_CONFIG_DIR` at its parent:

```sh
d=$(mktemp -d) && mkdir "$d/projects"
cp -r test/recording/fixtures/ccusage/streamed-last-most "$d/projects/p1"
CLAUDE_CONFIG_DIR="$d" npx ccusage@20.1.4 claude session --json --offline
```

ccusage's `inputTokens` is uncached input. The ledger's `gen_ai.usage.input_tokens` includes both cache kinds, so the test compares it less cache read and cache write. ccusage lists no response ids: the responses it counts are those whose tokens make up its totals.

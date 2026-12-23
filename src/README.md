# src/

Each folder here is a **module**: `app/`, `backend/`, `connectors/`, `cost/`, `engine/`, `export/`, `forecast/`, `ledger/`, `model/`, `recording/`, `secrets/`, `storage/`. What each one may import from the others is in [`docs/design/architecture-dependency-rules.md`](../docs/design/architecture-dependency-rules.md).

## Layout

- A module's **entry points** are the files at its root, such as `connectors/github.ts` or `storage/sqliteStorage.ts`. `engine/` and `forecast/` each have one, `index.ts`, which says all the module offers (`engine/` has a second, `random.ts`, for its reference vectors' test, and `forecast/` two more, `costingPort.ts`, the types-only port `cost/` implements, and `figureSet.ts`, types only: the figure set `export/` gives out, and `FiguresShown`, the port `export/` is handed it through on each showing of the Milestone forecast).
- Its implementation lives in **subfolders**, such as `forecast/lib/`, `storage/lib/` or a connector's own folder (`connectors/github/`). A subfolder is private to its module.

`backend/` is the web build's backend, run by the Cloudflare Worker for `/api/*` (ADR-0008): `backend.ts` opens it on what it is given, `worker.ts` wires Cloudflare's to it, and `migrations/` holds its D1 schema. It imports only `model/` and the GitHub endpoints the connector names, and nothing in `src/` imports it: the page reaches it over HTTP.

`export/` gives out the milestone's figures (spec #627, [`docs/design/export.md`](../docs/design/export.md)): its entry point `exporting.ts` gives the Export page's view of a figure set, which `forecast/` gathers. It also sends them to a metrics endpoint (#633). It imports only `model/`, the figure set's types and the `Secrets` interface, and only `app/exporting.ts` imports it.

`recording/` reads Claude Code's transcripts into this computer's ledger of usage records, in a folder of the app's data folder (spec #489): its entry point `recording.ts` is what the hook in `scripts/` and `app/` reach it through. It imports only `cost/usageRecord.ts`, the line's format, `secrets/recordingToken.ts`, the recording token's keychain item, opened on the keychain its caller hands it, and `connectors/postComment.ts`, which posts its usage comments.

The factory, which builds tickets with an agent, is not part of the app: it is its own module, `factory/` at the repo's root ([`docs/agents/factory.md`](../docs/agents/factory.md#the-module)). It imports nothing from `src/`, `scripts/` or `test/`, and none of them imports it.

## The rule

**Import a module only through its root files.** Code outside a module (`test/`, `scripts/`, another module) imports its entry points, never a file in one of its subfolders. A module's own files import each other freely. There are no dependency cycles.

`npm run lint:boundaries` checks this with dependency-cruiser ([`.dependency-cruiser.cjs`](../.dependency-cruiser.cjs), run by [`scripts/lintBoundaries.ts`](../scripts/lintBoundaries.ts)) over `src`, `test`, `scripts` and `factory`. It runs in `npm run check` and in CI beside the typecheck, and fails on a violation, naming the rule and the import, or on a run that cruises no modules. To fix a violation, import what you need from the module's entry point, or give the module a new entry point at its root that exports it.

Prefer several small entry points to one barrel `index.ts`: each says what it offers by its name, and importing one loads only what it needs rather than the whole module. A module whose interface is one thing, such as `engine/`'s simulation or `forecast/`'s team handle, has an `index.ts` that exports that interface and its types, the rest kept in `lib/`.

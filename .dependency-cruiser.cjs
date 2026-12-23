// @ts-check
// Module entry points and the layering between modules, enforced by dependency-cruiser: `npm run lint:boundaries` (scripts/lintBoundaries.ts), which CI
// runs beside the typecheck. src/README.md sets out the layout; docs/design/architecture-dependency-rules.md the rules.
//
// Each folder under `src/` is a module. Its ENTRY POINTS are the files at its root; its implementation lives in its
// SUBFOLDERS (`lib/`, a connector's own folder) and is private to it. Code outside a module (`test/`, `scripts/`,
// another module) imports only its entry points. A module's own files import each other freely. Several small entry
// points beat one barrel `index.ts`. Adapted from the `setup-ts-deep-modules` skill's config.

/** Where modules live: one immediate child folder per module. */
const R = 'src'

/** A module's internals: anything inside one of its subfolders. Its root files are its entry points, not matched. */
const MODULE_INTERNALS = `^${R}/[^/]+/[^/]+/`

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'entrypoint-boundary-from-app',
      comment: "Code outside src/'s modules (test/, scripts/) imports a module's entry points (its root files), never a file in its subfolders.",
      severity: 'error',
      from: { pathNot: `^${R}/` },
      to: { path: MODULE_INTERNALS },
    },
    {
      name: 'entrypoint-boundary-across-packages',
      comment: "A module's own files import each other freely, but reach another module only through its entry points.",
      severity: 'error',
      from: { path: `^${R}/([^/]+)/`, pathNot: `^${R}/[^/]+/tests/` },
      to: { path: MODULE_INTERNALS, pathNot: `^${R}/$1/` },
    },
    // The two rules about a module's own `tests/` folder can't fire while tests live in test/, but a module that adds
    // one gets them.
    {
      name: 'tests-through-entrypoints',
      comment: "A module's tests/ import entry points and their own tests/ fixtures, never any module's internals.",
      severity: 'error',
      from: { path: `^${R}/([^/]+)/tests/` },
      to: { path: MODULE_INTERNALS, pathNot: `^${R}/$1/tests/` },
    },
    {
      name: 'tests-folder-is-private',
      comment: "A module's tests/ folder is reachable only from tests.",
      severity: 'error',
      from: { pathNot: `^${R}/[^/]+/tests/` },
      to: { path: `^${R}/[^/]+/tests/` },
    },
    // The layering rules between modules: docs/design/architecture-dependency-rules.md gives each one's reason.
    {
      name: 'engine-imports-nothing',
      comment: 'engine/ imports nothing from the rest of src/.',
      severity: 'error',
      from: { path: `^${R}/engine/` },
      to: { path: `^${R}/`, pathNot: `^${R}/engine/` },
    },
    {
      name: 'app-not-engine',
      comment: 'app/ reaches forecasts through forecast/, never engine/ directly.',
      severity: 'error',
      from: { path: `^${R}/app/` },
      to: { path: `^${R}/engine/` },
    },
    {
      name: 'model-imports-only-engine',
      comment: 'model/ imports nothing from the rest of src/ but engine/, never connectors/.',
      severity: 'error',
      from: { path: `^${R}/model/` },
      to: { path: `^${R}/`, pathNot: `^${R}/(model|engine)/` },
    },
    {
      name: 'engine-types-only',
      comment: "model/, ledger/ and storage/ reach engine/ only for its types, with `import type`: storage/ to check a logged forecast's case and result.",
      severity: 'error',
      from: { path: `^${R}/(model|ledger|storage)/` },
      to: { path: `^${R}/engine/`, dependencyTypesNot: ['type-only'] },
    },
    {
      name: 'ledger-only-engine-types',
      comment: "ledger/ imports nothing from the rest of src/ but the engine's types.",
      severity: 'error',
      from: { path: `^${R}/ledger/` },
      to: { path: `^${R}/`, pathNot: [`^${R}/ledger/`, `^${R}/engine/`] },
    },
    {
      name: 'connectors-only-interface-own-folder-and-model',
      comment:
        "connectors/ import only the interface (connector.ts), what the network connectors share (remote.ts), their own connector's folder, and model/. An entry point's own folder is its connector's; it imports no other entry point.",
      severity: 'error',
      // $1 is the connector: `github` for connectors/github.ts, its second entry point connectors/githubEndpoints.ts
      // (the endpoints the backend forwards, #545) and every file in connectors/github/.
      from: { path: `^${R}/connectors/([^/]+?)(?:Endpoints)?(?:\\.ts$|/)` },
      to: { path: `^${R}/`, pathNot: [`^${R}/model/`, `^${R}/connectors/(connector|remote)\\.ts$`, `^${R}/connectors/$1/`] },
    },
    {
      name: 'forecast-only-connector-interface',
      comment:
        'forecast/ reaches connectors only through the interface (connector.ts), never a concrete connector or its entry point: app/ builds one and passes it in.',
      severity: 'error',
      from: { path: `^${R}/forecast/` },
      to: { path: `^${R}/connectors/`, pathNot: `^${R}/connectors/connector\\.ts$` },
    },
    {
      name: 'secrets-imports-nothing',
      comment: 'secrets/ imports nothing from the rest of src/.',
      severity: 'error',
      from: { path: `^${R}/secrets/` },
      to: { path: `^${R}/`, pathNot: `^${R}/secrets/` },
    },
    {
      name: 'secrets-only-from-app-and-forecast',
      comment:
        'Only app/ builds a Secrets (a team’s named secrets: its tracker token and its export key) and forecast/ and export/ take the interface (export/’s own rule), and recording/ keeps the recording token (its own rule); nothing else imports secrets/.',
      severity: 'error',
      from: { path: `^${R}/`, pathNot: `^${R}/(app|forecast|secrets|recording|export)/` },
      to: { path: `^${R}/secrets/` },
    },
    {
      name: 'forecast-only-secrets-interface',
      comment: 'forecast/ imports only the Secrets interface (secrets/secrets.ts), never a concrete Secrets.',
      severity: 'error',
      from: { path: `^${R}/forecast/` },
      to: { path: `^${R}/secrets/`, pathNot: `^${R}/secrets/secrets\\.ts$` },
    },
    {
      name: 'web-page-loads-no-secrets',
      comment:
        "The browser build's page script (app/webMain.ts) reaches nothing in secrets/ but the interfaces, secrets/secrets.ts and secrets/keychain.ts, which hold only types (verbatimModuleSyntax makes an import of them an `import type`), and the recording token's item, secrets/recordingToken.ts, which loads no keychain and is reached only through the Recording usage page's types; so the page loads nothing from secrets/.",
      severity: 'error',
      from: { path: `^${R}/app/webMain\\.ts$` },
      to: { path: `^${R}/secrets/`, pathNot: `^${R}/secrets/(secrets|keychain|recordingToken)\\.ts$`, reachable: true },
    },
    {
      name: 'package-json-only-from-app-version',
      comment: 'Only forecast/lib/appVersion.ts imports package.json: the web build gives the page it shares a package.json of the version alone.',
      severity: 'error',
      from: { path: `^${R}/`, pathNot: `^${R}/forecast/lib/appVersion\\.ts$` },
      to: { path: '^package\\.json$' },
    },
    // cost/ (docs/design/cost.md) can be left out of a build or a launch, so nothing depends on its code but app/'s
    // wiring, and it reaches the rest of the app only through the port forecast/ defines.
    {
      name: 'cost-imports-only-model-engine-and-port',
      comment: "cost/ imports only model/, the engine's interface and its random stream, and the port forecast/costingPort.ts.",
      severity: 'error',
      from: { path: `^${R}/cost/` },
      to: {
        path: `^${R}/`,
        pathNot: [`^${R}/cost/`, `^${R}/model/`, `^${R}/engine/index\\.ts$`, `^${R}/engine/random\\.ts$`, `^${R}/forecast/costingPort\\.ts$`],
      },
    },
    {
      name: 'cost-engine-and-port-types-only',
      comment: "cost/ reaches engine/index.ts only for the engine's types, and the port only for its types, with `import type`.",
      severity: 'error',
      from: { path: `^${R}/cost/` },
      to: { path: [`^${R}/engine/index\\.ts$`, `^${R}/forecast/costingPort\\.ts$`], dependencyTypesNot: ['type-only'] },
    },
    {
      name: 'forecast-imports-no-cost',
      comment: 'forecast/ imports nothing from cost/, not even types: it reaches a costing through its own port.',
      severity: 'error',
      from: { path: `^${R}/forecast/` },
      to: { path: `^${R}/cost/` },
    },
    {
      name: 'cost-only-from-app-wiring',
      comment:
        "Only app/'s wiring (app/costing.ts) imports cost/, storage/ the interface it implements, and recording/ the usage record's format (its own rule); nothing else in src/.",
      severity: 'error',
      from: { path: `^${R}/`, pathNot: [`^${R}/cost/`, `^${R}/app/costing\\.ts$`, `^${R}/storage/`, `^${R}/recording/`] },
      to: { path: `^${R}/cost/` },
    },
    {
      name: 'storage-only-cost-storage',
      comment: 'storage/ imports nothing from cost/ but the interface it implements, cost/costStorage.ts.',
      severity: 'error',
      from: { path: `^${R}/storage/` },
      to: { path: `^${R}/cost/`, pathNot: `^${R}/cost/costStorage\\.ts$` },
    },
    {
      name: 'storage-cost-storage-types-only',
      comment: 'storage/ imports cost/costStorage.ts only with `import type`.',
      severity: 'error',
      from: { path: `^${R}/storage/` },
      to: { path: `^${R}/cost/`, dependencyTypesNot: ['type-only'] },
    },
    {
      name: 'scripts-only-usage-record',
      comment: "scripts/ imports nothing from cost/ but the usage record's format, cost/usageRecord.ts, for the recorder.",
      severity: 'error',
      from: { path: '^scripts/' },
      to: { path: `^${R}/cost/`, pathNot: `^${R}/cost/usageRecord\\.ts$` },
    },
    // export/ (spec #627, docs/design/export.md) can be left out of a build, as cost/ can: its one input is the figure set
    // forecast/ gathers, whose types it imports alone, its key kept through the Secrets interface it is handed (#633),
    // and only app/'s wiring reaches it.
    {
      name: 'export-imports-only-model-figure-set-and-secrets',
      comment:
        "export/ imports nothing from the rest of src/ but model/, the figure set's types, forecast/figureSet.ts, and the Secrets interface, secrets/secrets.ts.",
      severity: 'error',
      from: { path: `^${R}/export/` },
      to: { path: `^${R}/`, pathNot: [`^${R}/export/`, `^${R}/model/`, `^${R}/forecast/figureSet\\.ts$`, `^${R}/secrets/secrets\\.ts$`] },
    },
    {
      name: 'export-figure-set-and-secrets-types-only',
      comment: 'export/ reaches forecast/figureSet.ts and secrets/secrets.ts only for their types, with `import type`.',
      severity: 'error',
      from: { path: `^${R}/export/` },
      to: { path: `^${R}/(forecast/figureSet|secrets/secrets)\\.ts$`, dependencyTypesNot: ['type-only'] },
    },
    {
      name: 'export-only-from-app-wiring',
      comment: "Only app/'s wiring (app/exporting.ts) imports export/; nothing else in src/.",
      severity: 'error',
      from: { path: `^${R}/`, pathNot: [`^${R}/export/`, `^${R}/app/exporting\\.ts$`] },
      to: { path: `^${R}/export/` },
    },
    // recording/ (spec #489, "One recording module") reads transcripts and keeps the ledger. It writes lines in cost/'s
    // format, keeps the recording token through secrets/'s item for it alone, posts usage comments through the
    // connectors' comment posting alone, and only the hook and the CI step
    // (scripts/) and the app reach it.
    {
      name: 'recording-imports-only-usage-record',
      comment:
        "recording/ imports nothing from the rest of src/ but the usage record's format, cost/usageRecord.ts, the recording token's keychain item, secrets/recordingToken.ts, and the connectors' comment posting, connectors/postComment.ts.",
      severity: 'error',
      from: { path: `^${R}/recording/` },
      to: {
        path: `^${R}/`,
        pathNot: [`^${R}/recording/`, `^${R}/cost/usageRecord\\.ts$`, `^${R}/secrets/recordingToken\\.ts$`, `^${R}/connectors/postComment\\.ts$`],
      },
    },
    {
      name: 'recording-only-from-app',
      comment: 'Only app/ imports recording/ in src/; scripts/ (the hook) may too.',
      severity: 'error',
      from: { path: `^${R}/`, pathNot: [`^${R}/(app|recording)/`] },
      to: { path: `^${R}/recording/` },
    },
    // backend/ (ADR-0008; spec #399) runs in the Worker, apart from the page: it holds the EM's GitHub tokens, so it
    // reaches the app only for model/'s types and constants, and GitHub only through the endpoints the connector names.
    {
      name: 'backend-imports-only-model-and-github-endpoints',
      comment:
        'backend/ imports nothing from the rest of src/ but model/ and the GitHub endpoints the connector names (connectors/githubEndpoints.ts); never secrets/.',
      severity: 'error',
      from: { path: `^${R}/backend/` },
      to: { path: `^${R}/`, pathNot: [`^${R}/backend/`, `^${R}/model/`, `^${R}/connectors/githubEndpoints\\.ts$`] },
    },
    {
      name: 'backend-imported-by-nothing',
      comment: 'Nothing else in src/ imports backend/: the page reaches it only over HTTP, at /api/*.',
      severity: 'error',
      from: { path: `^${R}/`, pathNot: `^${R}/backend/` },
      to: { path: `^${R}/backend/` },
    },
    // The factory (factory/, docs/agents/factory.md) is a module apart from the app: src/, its scripts and its tests.
    // It may import Sandcastle and Node's built-ins.
    {
      name: 'factory-imports-no-app',
      comment: 'factory/ imports nothing from the app: src/, scripts/ or test/.',
      severity: 'error',
      from: { path: '^factory/' },
      to: { path: '^(src|scripts|test)/' },
    },
    {
      name: 'app-imports-no-factory',
      comment: 'The app (src/, scripts/, test/) imports nothing from factory/.',
      severity: 'error',
      from: { path: '^(src|scripts|test)/' },
      to: { path: '^factory/' },
    },
    {
      name: 'no-circular',
      comment: 'No dependency cycles.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.json' },
    // dependency-cruiser reads only TypeScript below 7, and with its default parser on TypeScript 7 cruises nothing
    // and passes; swc parses the sources instead.
    parser: 'swc',
    // `import type` counts as a dependency too.
    tsPreCompilationDeps: true,
    enhancedResolveOptions: { extensions: ['.ts', '.js', '.json'] },
  },
}

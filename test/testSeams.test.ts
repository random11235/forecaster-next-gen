import { dirname } from 'node:path'
import { describe, expect, test } from 'vitest'
import { importsBeside } from './importScan.js'

// Each test folder imports from src/ only the entry points of the seam docs/design/architecture-test-seams.md assigns it,
// and what that seam's tests read through. TEST_SEAMS is the one list.

/** Seam B's one entry point (`forecast/index.ts`), what goes in through it, and the helpers its tests read through. */
const SEAM_B = [
  'forecast/index.js',
  // What goes in: the stored facts and the ledger, through storage.
  'storage/storage.js',
  'storage/sqliteStorage.js',
  'storage/webStorage.js',
  'ledger/ledger.js',
  'model/',
  // Read through: the canned connector, its interface's types, and openMemorySecrets.
  'connectors/canned.js',
  'connectors/connector.js',
  'secrets/memorySecrets.js',
]

/**
 * Each test folder (`test/<folder>/`, `''` for test/'s own files) and the files under `src/` its files may import, as
 * `importsAt` gives them; one ending in `/` allows that folder's root files. A folder not here may import nothing from `src/`.
 */
const TEST_SEAMS: Record<string, readonly string[]> = {
  // Seam A, and the PRNG checked against its reference vectors, which Seam A can't show.
  engine: ['engine/index.js', 'engine/random.js'],
  forecast: SEAM_B,
  // trackerScenario.ts and tempDatabase.ts, which forecast/ and app/ tests share, reach only what Seam B reaches.
  '': SEAM_B,
  // Seam C: the interface, each connector's entry point (the canned one, GitHub's, Jira's), connectors/remote.js that the
  // network connectors share, the GitHub endpoints the backend's proxy forwards (connectors/githubEndpoints.js), posting a
  // comment with a recording token (connectors/postComment.js), and the connection a connector is built from (model/connection.js).
  connectors: [
    'connectors/connector.js',
    'connectors/canned.js',
    'connectors/github.js',
    'connectors/githubEndpoints.js',
    'connectors/jira.js',
    'connectors/postComment.js',
    'connectors/remote.js',
    'model/connection.js',
  ],
  // Seam D: the costing, through its entry points: opening it, what it stores in, and models.dev's prices; opened on
  // storage/'s own cost store, in an in-memory SQLite file.
  cost: ['cost/index.js', 'cost/costStorage.js', 'cost/modelsDev.js', 'cost/usageRecord.js', 'storage/sqliteStorage.js'],
  // The Storage contract and the migration tests, through each storage's opening, and the types it keeps: the ledger's
  // and cost's.
  storage: ['storage/storage.js', 'storage/sqliteStorage.js', 'storage/webStorage.js', 'ledger/ledger.js', 'cost/costStorage.js', 'model/'],
  // Seam E: the Worker's backend, through its entry point, opened on an in-memory D1 and a canned GitHub; and the
  // Worker's own entry, for the settings it reads from Cloudflare's (#543).
  backend: ['backend/backend.js', 'backend/worker.js'],
  secrets: ['secrets/secrets.js', 'secrets/memorySecrets.js', 'secrets/keychainSecrets.js', 'secrets/recordingToken.js'],
  // recording/ (spec #489): reading transcripts into the ledger, through its entry point, on a real temp folder (#601);
  // its recording tokens in a keychain held in memory, the fake openRecording is handed in the OS keychain's place (#605).
  recording: ['recording/recording.js', 'secrets/memorySecrets.js'],
  // The export seam (spec #627): export/'s entry point, driven with hand-written figure sets.
  export: ['export/exporting.js'],
  // The app as it launches, local server or web build, with what it is built on, and the version its footer shows; the
  // routes the local server answers with, and the web build's page script, which its page's tests answer and run
  // in-process (#237); each screen's render function, which its component test calls with a view (#236); and the
  // headers the Worker serves the web build's page with (#541); and the move from the Pages site, both its sides (#542);
  // and turning recording on and off, launched on a real temp folder (#603).
  app: [
    'app/launch.js',
    'app/recordingSwitch.js',
    'app/contentSecurity.js',
    'app/costing.js',
    'app/exporting.js',
    'app/routes.js',
    'app/webApp.js',
    'app/webMain.js',
    'app/pagesMove.js',
    'app/inputsScreen.js',
    'app/agentSetupsScreen.js',
    'app/milestoneForecastScreen.js',
    'app/howItWorksScreen.js',
    'app/queryStepSection.js',
    'app/candidatesSection.js',
    'app/setupSection.js',
    'app/connectSection.js',
    'app/paceTrendGraph.js',
    'forecast/index.js',
    'storage/storage.js',
    'storage/sqliteStorage.js',
    'storage/webStorage.js',
    'model/',
    'connectors/canned.js',
    'connectors/connector.js',
    'secrets/secrets.js',
    'secrets/memorySecrets.js',
  ],
}

type Exception = { file: string; imported: string; why: string }

/** Imports outside their folder's seam that stay, each a test reading through a second seam on purpose; each says why. */
const ALLOWED_BEYOND_SEAM: Exception[] = [
  {
    file: 'test/forecast/milestoneForecastView.test.ts',
    imported: 'engine/index.js',
    why: 'the pace trend case expects the dates Seam A gives for the typed counts, an independent check of what Seam B shows',
  },
  {
    file: 'test/forecast/forecastingForTest.ts',
    imported: 'cost/index.js',
    why: "Seam B's handle costs with the real costing, as app/'s wiring opens it, to check it passes its cost calls on",
  },
  {
    file: 'test/app/recordingSwitch.test.ts',
    imported: 'recording/recording.js',
    why: 'a run is recorded as the hook records it, and the ledger read back, to check the page shows the last run and stopping keeps the ledger',
  },
  {
    file: 'test/app/recordingPosting.test.ts',
    imported: 'recording/recording.js',
    why: 'a run is recorded as the hook records it, posting nothing, so the page’s Post now, Post again and Remove post it',
  },
  {
    file: 'test/scripts/sessionEndHook.test.ts',
    imported: 'secrets/memorySecrets.js',
    why: 'the hook is handed a keychain in memory in the OS keychain’s place, as recording/’s seam is, to post whatever the tracker answers',
  },
  {
    file: 'test/app/windowsRecording.test.ts',
    imported: 'secrets/keychainSecrets.js',
    why: 'the app is launched on the OS keychain itself, Windows Credential Manager, which the built hook then reads: the check is of that keychain (#624)',
  },
  ...['test/storage/migrations.beforeTheMvp.test.ts', 'test/storage/migrations.v6to9.test.ts', 'test/storage/migrations.v21.test.ts'].map((file) => ({
    file,
    imported: 'forecast/index.js',
    why: "a migrated file is checked by what the forecast reads back from it, through Seam B's views",
  })),
]

/** Imports outside their folder's seam, kept until each is fixed; each says why it is still here. */
const TEMPORARY_EXCEPTIONS: Exception[] = []

describe('test seams', () => {
  test("each test folder imports from src/ only its seam's entry points and the helpers that seam reads through", () => {
    const allowedIn = (file: string, imported: string) => {
      const parts = file.split('/')
      const allowed = TEST_SEAMS[parts.length > 2 ? parts[1]! : ''] ?? []
      return allowed.some((entry) => (entry.endsWith('/') ? dirname(imported) === entry.slice(0, -1) : imported === entry))
    }
    const excepted = (file: string, imported: string) =>
      [...ALLOWED_BEYOND_SEAM, ...TEMPORARY_EXCEPTIONS].some((ex) => ex.file === file && ex.imported === imported)
    const outside = importsBeside('test').filter(({ file, imported }) => !imported.startsWith('../') && !allowedIn(file, imported) && !excepted(file, imported))

    expect(outside).toEqual([])
  })

  test('each exception is still needed', () => {
    const imports = importsBeside('test')
    const fixed = [...ALLOWED_BEYOND_SEAM, ...TEMPORARY_EXCEPTIONS].filter(
      (ex) => !imports.some(({ file, imported }) => file === ex.file && imported === ex.imported),
    )

    expect(fixed).toEqual([])
  })
})

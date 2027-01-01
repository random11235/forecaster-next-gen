import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // agents' git worktrees under .claude/, and a Stryker sandbox left in .stryker-tmp/, each hold a full copy of the
    // repo and its tests
    exclude: [...configDefaults.exclude, '.claude/**', '.stryker-tmp/**'],
    // `npm run build:web` once, before any test file: the smoke and web build tests read what it writes
    globalSetup: ['test/buildOnce.ts'],
    // before each test file: none of git's own variables, which name the real repo when a git hook runs the tests
    setupFiles: ['test/withoutGitHookEnv.ts'],
    // every test's limit, in place of Vitest's 5 seconds, for the tests that start Node, dependency-cruiser or git on a
    // loaded machine: at a load average of 31.79 a lint-boundaries test that takes 1.6 seconds alone ran past 5 (#675).
    // A test that sets its own limit keeps it, and vitest.stryker.config.ts sets Stryker's over this one.
    testTimeout: 30_000,
    // the same room, in place of Vitest's 10 seconds, for the before and after hooks that start git
    hookTimeout: 30_000,
    // with --coverage (`npm run test:coverage`): what the tests run, failing a little below the figures at #101
    coverage: {
      // the web build's page script too: its tests run it in happy-dom, in Vitest's own process (#237); the code alone,
      // not the backend's SQL migrations (#543)
      include: ['src/**/*.ts'],
      reporter: ['text', 'html'],
      thresholds: { statements: 92, branches: 88, functions: 94, lines: 92 },
    },
  },
})

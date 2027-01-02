// Mutation testing: `npm run test:mutation` mutates the source lines a branch changes and the source its changed tests
// name (scripts/mutateDiff.ts);
// `npx stryker run` mutates all of it. The report is in reports/mutation/. CI shares a run out across machines
// (scripts/mutationParts.ts); `MUTATION_PART=1/1 MUTATION_MODE=static npx stryker run` runs its scheduled run's static
// mutants on one.
/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  testRunner: 'vitest',
  // as `npm test` runs them: tests that set process.env.TZ need a process of their own, not Stryker's default threads.
  // The config file is `npm test`'s with a longer time limit for a test and no benchmark (#673).
  vitest: { pool: 'forks', configFile: 'vitest.stryker.config.ts' },
  // the initial test run of all of src/ instrumented takes longer than Stryker's default 5 minutes (#673)
  dryRunTimeoutMinutes: 120,
  // The scheduled run's parts alone (.github/actions/mutation-part sets it, #688): Stryker reads the results of the
  // part's last run from reports/stryker-incremental.json, tests only the mutants whose code or tests changed since,
  // and writes the file again at the end, or when a signal stops it.
  incremental: process.env.MUTATION_INCREMENTAL === 'true',
  mutate: ['src/**/*.ts'],
  // parts first, so the reporters after it see its share: on CI it leaves to run only the mutants this machine runs
  // (scripts/mutationParts.ts); with no MUTATION_PART it does nothing.
  plugins: ['@stryker-mutator/*', './scripts/mutationParts.ts'],
  // json: reports/mutation/mutation.json, for scripts/mutationSummary.ts and scripts/mergeMutationReports.ts
  reporters: ['parts', 'html', 'clear-text', 'progress', 'json'],
  // Stryker rewrites tsconfig.json's `extends` and `references` paths through TypeScript's JS API, which
  // TypeScript 7 no longer has. Ours has neither, so it names no file here and Stryker skips the rewrite.
  tsconfigFile: 'no-tsconfig-to-rewrite.json',
}

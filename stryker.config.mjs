// Mutation testing: `npm run test:mutation` mutates the source lines a branch changes (scripts/mutateDiff.ts);
// `npx stryker run` mutates all of it. The report is in reports/mutation/. CI shares a run out across machines
// (scripts/mutationParts.ts); `MUTATION_PART=1/1 MUTATION_MODE=static npx stryker run` runs its scheduled run's static
// mutants on one.
/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  testRunner: 'vitest',
  // as `npm test` runs them: tests that set process.env.TZ need a process of their own, not Stryker's default threads
  vitest: { pool: 'forks' },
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

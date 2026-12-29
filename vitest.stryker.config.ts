// The tests as Stryker runs them (stryker.config.mjs names this file): `npm test`'s, less what instrumenting src/ for
// mutants breaks (#673). Instrumented code runs many times slower, the engine about 50 times with every mutant of src/
// in it.
import { defineConfig, mergeConfig } from 'vitest/config'
import base from './vitest.config.ts'

export default mergeConfig(
  base,
  defineConfig({
    test: {
      // the forecasts that run to the 156-week horizon pass Vitest's 5 seconds a test on CI's runners. Stryker sets
      // each mutant's own time limit from how long its tests took in the initial run, so this one only has to be long.
      testTimeout: 600_000,
      // a test that sets its own time limit for `npm test` reads this to leave it to the one above
      env: { INSTRUMENTED_FOR_MUTANTS: '1' },
      // times the engine against its 100 ms budget, which instrumented code can't meet, as `npm run test:coverage`
      // leaves it out
      exclude: ['test/engine/benchmark.test.ts'],
    },
  }),
)

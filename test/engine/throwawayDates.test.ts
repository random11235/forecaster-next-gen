// TEMPORARY, for PR #726's evidence run: a test-only change that names the source it is aimed at.
// Mutation targets: src/engine/lib/dates.ts, src/engine/lib/gone.ts
import { expect, test } from 'vitest'
import { periodEndDate } from '../../src/engine/index.js'

test('the end of the second two-week period after 4 January is 1 February', () => {
  expect(periodEndDate('2027-01-04', 14, 2)).toBe('2027-02-01')
})

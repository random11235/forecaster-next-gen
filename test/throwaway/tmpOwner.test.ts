// Throwaway, for #670's evidence run only: skips where /tmp is owned by the current user, as under bwrap's --tmpfs /tmp.
import { statSync } from 'node:fs'
import { userInfo } from 'node:os'
import { expect, test } from 'vitest'

test.skipIf(statSync('/tmp').uid === userInfo().uid)('needs a /tmp owned by another user', () => {
  expect(statSync('/tmp').uid).not.toBe(userInfo().uid)
})

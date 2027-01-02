import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// How a part that runs out of time stops Stryker, pinned on the workflows' text: Stryker writes what it tested to its
// incremental file on one signal and nothing on a second (#688), which only a run on GitHub's runners shows.
const read = (path: string): string => readFileSync(new URL(`../../.github/${path}`, import.meta.url), 'utf8')

test('a part that carries results over gets its stop signal once: a shell traps it, and no npx or npm passes it on', () => {
  expect(read('actions/mutation-part/action.yml')).toContain('timeout --kill-after=1m "${MINUTES}m" bash -c "trap : TERM; $COMMAND"')
  expect(read('workflows/mutation-static.yml')).toMatch(/^ +incremental: true\n +command: node_modules\/\.bin\/stryker run\b/m)
})

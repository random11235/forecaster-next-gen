import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { FIGURES } from '../../src/export/exporting.js'

// The design doc's table of the figures' names (docs/design/export.md) is held against export/'s one list of them.

test('the design doc’s table lists each figure export/ gives out, by its name, what it is, per what and its unit', () => {
  const doc = readFileSync(new URL('../../docs/design/export.md', import.meta.url), 'utf8')
  const table =
    doc
      .split('\n## Figures\n')[1]
      ?.split('\n')
      .filter((line) => line.startsWith('| `')) ?? []

  const rows = table.map((line) =>
    line
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.trim().replace(/^`|`$/g, '')),
  )

  expect(rows).toEqual(FIGURES.map(({ name, said, per, unit }) => [name, said, per, unit]))
})

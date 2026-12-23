import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { ATTRIBUTES, FIGURES } from '../../src/export/exporting.js'

// The design doc's tables of the figures' names and the attributes the push sends (docs/design/export.md) are each
// held against export/'s one list of them.

const doc = readFileSync(new URL('../../docs/design/export.md', import.meta.url), 'utf8')

/** The rows of the doc's table in the section `heading` opens, each a list of its cells, with no code quotes. */
const tableIn = (heading: string): string[][] =>
  (doc.split(`\n## ${heading}\n`)[1]?.split('\n## ')[0]?.split('\n') ?? [])
    .filter((line) => line.startsWith('| `'))
    .map((line) =>
      line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim().replace(/^`|`$/g, '')),
    )

test('the design doc’s table lists each figure export/ gives out, by its name, what it is, per what and its unit', () => {
  expect(tableIn('Figures')).toEqual(FIGURES.map(({ name, said, per, unit }) => [name, said, per, unit]))
})

test('the design doc’s table lists each attribute the push sends, by its key, what it is and whether on the resource or a figure', () => {
  expect(tableIn('Sending')).toEqual(ATTRIBUTES.map(({ key, said, on }) => [key, said, on]))
})

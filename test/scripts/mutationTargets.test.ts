import { describe, expect, test } from 'vitest'
import { declaredTargets, isTestFile, mutatePatterns, mutationTargets, nothingToMutate } from '../../scripts/mutationTargets.ts'

/**
 * `git diff -U0` of one file, as mutateDiff.ts asks for it, with the given hunks. `from` is the path it had, or
 * undefined for a new file; `header` is the file's extended header (`new file mode`, `rename from`), and `paths` how
 * its `---`/`+++` lines name it, when git quotes or pads them.
 */
function diffOf(
  path: string,
  hunks: string[][],
  {
    from = path,
    header = ['index 1111111..2222222 100644'],
    paths = [`a/${from}`, `b/${path}`],
  }: {
    from?: string | undefined
    header?: string[]
    paths?: [string, string]
  } = {},
): string {
  return [
    `diff --git a/${from ?? path} b/${path}`,
    ...header,
    ...(hunks.length === 0 ? [] : [`--- ${from === undefined ? '/dev/null' : paths[0]}`, `+++ ${paths[1]}`]),
    ...hunks.flat(),
  ].join('\n')
}

describe('the lines a branch mutates', () => {
  test('a changed source file is mutated on the lines it changed', () => {
    const diff = diffOf('src/engine/pace.ts', [
      ['@@ -10,2 +10,3 @@ export function pace() {', '+a', '+b', '+c'],
      ['@@ -40 +41 @@', '+d'],
    ])

    expect(mutationTargets(diff, [])).toEqual(['src/engine/pace.ts:10-12', 'src/engine/pace.ts:41-41'])
  })

  test('an added line that starts like a file header is still a line of the same file', () => {
    const diff = diffOf('src/engine/pace.ts', [
      ['@@ -10 +10,2 @@', '+++ b/src/other.ts', '+-- a/src/other.ts'],
      ['@@ -40 +41 @@', '+d'],
    ])

    expect(mutationTargets(diff, [])).toEqual(['src/engine/pace.ts:10-11', 'src/engine/pace.ts:41-41'])
  })

  test('a new file is mutated throughout', () => {
    const diff = diffOf('src/engine/pace.ts', [['@@ -0,0 +1,30 @@', '+line']], { from: undefined, header: ['new file mode 100644'] })

    expect(mutationTargets(diff, [])).toEqual(['src/engine/pace.ts:1-30'])
  })

  test('a file not yet added to git is mutated throughout', () => {
    expect(mutationTargets('', ['src/engine/pace.ts'])).toEqual(['src/engine/pace.ts'])
  })

  test('a file moved with no change is not mutated, and the next file is mutated on its own lines', () => {
    const moved = diffOf('src/pace/pace.ts', [], {
      from: 'src/forecast/pace.ts',
      header: ['similarity index 100%', 'rename from src/forecast/pace.ts', 'rename to src/pace/pace.ts'],
    })
    const changed = diffOf('src/engine/growth.ts', [['@@ -3 +3 @@', '+x']])

    expect(mutationTargets(`${moved}\n${changed}`, [])).toEqual(['src/engine/growth.ts:3-3'])
  })

  test('a file moved and changed is mutated on the lines it changed', () => {
    const diff = diffOf('src/pace/pace.ts', [['@@ -1 +1 @@', "-import { x } from './x.js'", "+import { x } from '../x/index.js'"]], {
      from: 'src/forecast/pace.ts',
      header: ['similarity index 90%', 'rename from src/forecast/pace.ts', 'rename to src/pace/pace.ts', 'index 1111111..2222222 100644'],
    })

    expect(mutationTargets(diff, [])).toEqual(['src/pace/pace.ts:1-1'])
  })

  test('lines only removed leave nothing to mutate', () => {
    expect(mutationTargets(diffOf('src/engine/pace.ts', [['@@ -10,2 +9,0 @@', '-a', '-b']]), [])).toEqual([])
  })

  test('a path git pads with a tab, or quotes, is read as the path it names', () => {
    const spaced = diffOf('src/engine/a b.ts', [['@@ -1 +1 @@', '+x']], { paths: ['a/src/engine/a b.ts\t', 'b/src/engine/a b.ts\t'] })
    const quoted = diffOf('src/engine/"q".ts', [['@@ -2 +2 @@', '+x']], {
      paths: ['"a/src/engine/\\"q\\".ts"', '"b/src/engine/\\"q\\".ts"'],
    })

    expect(mutationTargets(`${spaced}\n${quoted}`, [])).toEqual(['src/engine/a b.ts:1-1', 'src/engine/"q".ts:2-2'])
  })

  test('files outside src, and files in it that are not TypeScript, are not mutated', () => {
    const changed = [
      'test/engine/pace.test.ts',
      'scripts/checkChanges.ts',
      'docs/design/README.md',
      'package.json',
      'src/connectors/canned/demoFixture.json',
      'src/app/styles.css',
    ]
    const diff = changed.map((path) => diffOf(path, [['@@ -1 +1 @@', '+x']])).join('\n')

    expect(mutationTargets(diff, changed)).toEqual([])
  })

  test("the web build's page script is mutated like the rest of the source, as its tests run it (#237)", () => {
    const diff = diffOf('src/app/webMain.ts', [['@@ -1 +1 @@', '+x']])

    expect(mutationTargets(diff, ['src/app/webMain.ts'])).toEqual(['src/app/webMain.ts:1-1', 'src/app/webMain.ts'])
  })
})

describe('the source a changed test names as its mutation targets', () => {
  const inSrc = (path: string): boolean => ['src/cost/setups.ts', 'src/cost/forecast.ts'].includes(path)
  const testOf = (file: string, ...lines: string[]) => ({ file, source: [...lines, "import { test } from 'vitest'", ''].join('\n') })

  test('a changed test names source files to mutate throughout, or on the lines it gives', () => {
    const tests = [testOf('test/cost/setups.test.ts', '// Mutation targets: src/cost/setups.ts, src/cost/forecast.ts:10-40')]

    expect(declaredTargets(tests, inSrc)).toEqual({
      declared: [
        { target: 'src/cost/setups.ts', tests: ['test/cost/setups.test.ts'] },
        { target: 'src/cost/forecast.ts:10-40', tests: ['test/cost/setups.test.ts'] },
      ],
      refused: [],
    })
  })

  test('a target two tests name, or one names twice, is mutated once and lists each test', () => {
    const tests = [
      testOf('test/cost/a.test.ts', '// Mutation targets: src/cost/setups.ts', '  // Mutation targets: src/cost/setups.ts'),
      testOf('test/cost/b.test.ts', '// Mutation targets: src/cost/setups.ts'),
    ]

    expect(declaredTargets(tests, inSrc).declared).toEqual([{ target: 'src/cost/setups.ts', tests: ['test/cost/a.test.ts', 'test/cost/b.test.ts'] }])
  })

  test('a line that says "static too" names source whose static mutants run as well, whichever line names it first', () => {
    const tests = [
      testOf('test/cost/a.test.ts', '// Mutation targets: src/cost/setups.ts, src/cost/forecast.ts'),
      testOf('test/cost/b.test.ts', '// Mutation targets, static too: src/cost/setups.ts'),
    ]

    expect(declaredTargets(tests, inSrc).declared).toEqual([
      { target: 'src/cost/setups.ts', tests: ['test/cost/a.test.ts', 'test/cost/b.test.ts'], staticToo: true },
      { target: 'src/cost/forecast.ts', tests: ['test/cost/a.test.ts'] },
    ])
  })

  test('a changed test that names none leaves nothing to mutate', () => {
    const tests = [testOf('test/cost/setups.test.ts', "const text = '// Mutation targets: src/cost/setups.ts'")]

    expect(declaredTargets(tests, inSrc)).toEqual({ declared: [], refused: [] })
  })

  test.each([
    ['a file src/ lacks', 'src/cost/gone.ts'],
    ['a file outside src/', 'scripts/check.ts'],
    ['a pattern of files', 'src/cost/*.ts'],
    ['lines that end before they start', 'src/cost/setups.ts:9-3'],
    ['one line number, not a range', 'src/cost/setups.ts:9'],
  ])('%s is refused, named with its test, and the rest are still mutated', (_, entry) => {
    const tests = [testOf('test/cost/setups.test.ts', `// Mutation targets: ${entry}, src/cost/forecast.ts`)]

    expect(declaredTargets(tests, inSrc)).toEqual({
      declared: [{ target: 'src/cost/forecast.ts', tests: ['test/cost/setups.test.ts'] }],
      refused: [{ entry, test: 'test/cost/setups.test.ts' }],
    })
  })

  test('only a test file under test/ counts as a changed test', () => {
    const changed = ['test/cost/setups.test.ts', 'test/cost/costing.ts', 'src/cost/setups.ts', 'factory/test/factoryGate.test.ts', 'test/README.md']

    expect(changed.filter(isTestFile)).toEqual(['test/cost/setups.test.ts'])
  })
})

describe('what one run mutates, of changed lines and named targets', () => {
  test('a file named throughout is mutated once, not on its changed lines as well', () => {
    const changed = ['src/cost/setups.ts:3-4', 'src/engine/pace.ts:10-12', 'src/cost/new.ts']

    expect(mutatePatterns(changed, ['src/cost/setups.ts', 'src/cost/new.ts'])).toEqual(['src/engine/pace.ts:10-12', 'src/cost/new.ts', 'src/cost/setups.ts'])
  })

  test('named lines join the changed lines of the same file; lines named in a file changed throughout add nothing', () => {
    const changed = ['src/cost/setups.ts:3-4', 'src/cost/new.ts']

    expect(mutatePatterns(changed, ['src/cost/setups.ts:20-30', 'src/cost/new.ts:1-5'])).toEqual([
      'src/cost/setups.ts:3-4',
      'src/cost/new.ts',
      'src/cost/setups.ts:20-30',
    ])
  })
})

describe('the line a run with nothing to mutate ends on', () => {
  test('says no source changed and no changed test names any, on the one line the merged summary shows', () => {
    expect(nothingToMutate('origin/main', [])).toBe(
      'No source lines added or changed since origin/main, and no changed test names source to mutate (`// Mutation targets: src/…`): nothing to mutate.',
    )
  })

  test('names what a changed test named that is not source, so a mistyped path does not pass as nothing', () => {
    const line = nothingToMutate('origin/main', [{ entry: 'src/cost/gone.ts', test: 'test/cost/a.test.ts' }])

    expect(line).toContain(': nothing to mutate. **Not mutated:** `src/cost/gone.ts`, which `test/cost/a.test.ts` names')
    expect(line).not.toContain('\n')
  })
})

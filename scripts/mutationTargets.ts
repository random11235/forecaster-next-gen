// What a mutation run of a branch mutates (scripts/mutateDiff.ts): the source lines it changes, and the source its
// changed tests name. A test names the source it is aimed at in a comment line of its own:
//
//   // Mutation targets: src/cost/lib/agentSetups.ts, src/cost/usageRecord.ts:60-125
//
// Each is a TypeScript file under src/, mutated throughout, or on the lines given as `:start-end`. While the line
// stays, every branch that changes that test mutates them, so a branch that only adds tests still shows which mutants
// its tests catch (#474 was such work, and its run mutated nothing).
//
// CI leaves static mutants to the scheduled run (scripts/mutationParts.ts). `// Mutation targets, static too: …` has
// the pull request run the named source's as well, each on every test: four parts test about 17 a minute between
// them, so name lines, not a large file.

const SOURCE = /^src\/.*\.ts$/
/** A `git diff -U0` hunk header: the lines it adds start at `start` and run for `count`, 1 when it's left out. */
const HUNK = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/
/** The escapes git uses in a quoted path, besides 3-digit octal bytes. */
const ESCAPES: Record<string, string> = { '"': '"', '\\': '\\', a: '\x07', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v' }

/**
 * What Stryker should mutate, as its `--mutate` patterns: the lines `diff` (`git diff -U0`, with `a/` and `b/`
 * prefixes) adds or changes in the TypeScript source the tests run, as `path:start-end` ranges, and each of the
 * `untracked` files throughout. Mutating only those lines, not each changed file throughout, keeps a branch that moves
 * files from mutating code it didn't change: a file moved unchanged has no lines to mutate.
 */
export function mutationTargets(diff: string, untracked: string[]): string[] {
  const targets: string[] = []
  let path: string | undefined
  // a file's header runs from `diff --git` to its first hunk: only there is `+++ ` its path, not an added line
  let inHeader = false
  for (const line of diff.split('\n')) {
    if (line.startsWith('diff --git ')) {
      ;[path, inHeader] = [undefined, true]
    } else if (inHeader && line.startsWith('+++ ')) {
      ;[path, inHeader] = [newPath(line.slice('+++ '.length)), false]
    } else if (!inHeader) {
      const hunk = HUNK.exec(line)
      if (!hunk || path === undefined || !isMutationSource(path)) continue
      const start = Number(hunk[1])
      const count = hunk[2] === undefined ? 1 : Number(hunk[2])
      if (count > 0) targets.push(`${path}:${start}-${start + count - 1}`)
    }
  }
  return [...targets, ...untracked.filter(isMutationSource)]
}

/** The path a `+++ ` line names: git pads a path with spaces with a tab, and quotes one with special characters. */
function newPath(named: string): string | undefined {
  const path = named.startsWith('"') ? unquote(named.replace(/\t$/, '')) : named.replace(/\t$/, '')
  return path.startsWith('b/') ? path.slice('b/'.length) : undefined
}

/** A path git quoted, C-style: octal escapes are the bytes of its UTF-8. */
function unquote(quoted: string): string {
  const bytes: number[] = []
  const body = quoted.slice(1, -1)
  for (let i = 0; i < body.length; i++) {
    if (body[i] !== '\\') {
      bytes.push(...Buffer.from(body[i]!))
    } else if (/[0-7]{3}/.test(body.slice(i + 1, i + 4))) {
      bytes.push(parseInt(body.slice(i + 1, i + 4), 8))
      i += 3
    } else {
      bytes.push(...Buffer.from(ESCAPES[body[i + 1]!] ?? body[i + 1]!))
      i += 1
    }
  }
  return Buffer.from(bytes).toString('utf8')
}

/** The TypeScript source the tests run, which a mutation run mutates. */
function isMutationSource(path: string): boolean {
  return SOURCE.test(path)
}

const TEST = /^test\/.*\.test\.ts$/
const DECLARATION = /^\s*\/\/ Mutation targets(, static too)?:(.*)$/gm
const TARGET = /^(.+?)(?::(\d+)-(\d+))?$/

/** A target the changed tests name, as a `--mutate` pattern, the tests that name it, and whether any says static too. */
export type Declared = { target: string; tests: string[]; staticToo?: true }
/** What a changed test named that can't be mutated, as written, and that test. */
export type Refused = { entry: string; test: string }
/** What the changed tests name: mutateDiff.ts records it in declared.json, for the summary. */
export type Declarations = { declared: Declared[]; refused: Refused[] }

/** Whether a changed file is a test whose `// Mutation targets:` lines count. */
export function isTestFile(path: string): boolean {
  return TEST.test(path)
}

/**
 * The targets `tests`, the changed tests with their text, name in their `// Mutation targets:` lines, each once with
 * every test naming it. One that isn't a file `isSource` knows, or whose lines aren't `start-end` in order, is refused
 * rather than passed to Stryker, which would take a mistyped path as a pattern matching nothing and mutate nothing.
 */
export function declaredTargets(tests: { file: string; source: string }[], isSource: (path: string) => boolean): Declarations {
  const declared = new Map<string, { tests: Set<string>; staticToo: boolean }>()
  const refused: Refused[] = []
  for (const { file, source } of tests) {
    for (const [, staticToo, list = ''] of source.matchAll(DECLARATION)) {
      for (const entry of list
        .split(',')
        .map((each) => each.trim())
        .filter(Boolean)) {
        const [, path = '', start, end] = TARGET.exec(entry) ?? []
        if (isMutationSource(path) && isSource(path) && (start === undefined || Number(start) <= Number(end))) {
          const target = declared.get(entry) ?? { tests: new Set(), staticToo: false }
          declared.set(entry, { tests: target.tests.add(file), staticToo: target.staticToo || staticToo !== undefined })
        } else {
          refused.push({ entry, test: file })
        }
      }
    }
  }
  const all = [...declared].map(([target, { tests, staticToo }]): Declared => ({ target, tests: [...tests], ...(staticToo && { staticToo }) }))
  return { declared: all, refused }
}

/** The file a `--mutate` pattern is of, and whether the pattern is the whole file, not lines of it. */
function patternOf(target: string): { path: string; whole: boolean } {
  const ranged = /^(.+):\d+-\d+$/.exec(target)
  return { path: ranged?.[1] ?? target, whole: !ranged }
}

/**
 * The `--mutate` patterns of one run: the `changed` lines and the `declared` targets, each once, and a file mutated
 * throughout without lines of it beside it, which the summary would count as mutated twice.
 */
export function mutatePatterns(changed: string[], declared: string[]): string[] {
  const all = [...new Set([...changed, ...declared])]
  const whole = new Set(
    all
      .map(patternOf)
      .filter((pattern) => pattern.whole)
      .map((pattern) => pattern.path),
  )
  return all.filter((target) => patternOf(target).whole || !whole.has(patternOf(target).path))
}

/** The targets the changed tests named that weren't mutated, on one line of Markdown. */
export function notMutated(refused: Refused[]): string {
  const named = refused.map(({ entry, test }) => `\`${entry}\`, which \`${test}\` names`).join('; ')
  return `**Not mutated:** ${named}. A target is a TypeScript file under \`src/\`, throughout or on lines given as \`:start-end\`.`
}

/** The line a run with nothing to mutate prints, and CI's summary shows alone: scripts/mergeMutationReports.ts finds it. */
export function nothingToMutate(base: string, refused: Refused[]): string {
  const nothing = `No source lines added or changed since ${base}, and no changed test names source to mutate (\`// Mutation targets: src/…\`): nothing to mutate.`
  return refused.length === 0 ? nothing : `${nothing} ${notMutated(refused)}`
}

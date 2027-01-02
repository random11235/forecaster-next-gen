// Mutation tests the source a branch changes or aims its tests at, rather than all of src/, which takes much longer:
// the source lines it adds or changes, and the source files its changed tests name in a `// Mutation targets:` line
// (scripts/mutationTargets.ts picks both). So a branch that only adds tests shows which mutants they catch.
// The changes are everything since the merge-base with <base> (main by default), committed or not,
// new files included. A file moved without `git mv` is untracked until it's added, so it's mutated throughout until then.
// `npm run test:mutation` or `node scripts/mutateDiff.ts [base]`; the report is in reports/mutation/, with the targets
// in targets.json and what the tests named in declared.json beside it, for scripts/mutationSummary.ts.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { mergeBase } from './mergeBase.ts'
import { declaredTargets, isTestFile, mutatePatterns, mutationTargets, nothingToMutate, notMutated } from './mutationTargets.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
// a large branch's diff is more than execFileSync's default 1 MB of output, as in checkChanges.ts
const git = (...args: string[]): string => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
const paths = (output: string): string[] => output.split('\0').filter(Boolean)

const base = process.argv[2] ?? 'main'
const baseCommit = mergeBase(root, base, 'pass the branch this one merges into: `npm run test:mutation -- <branch>`')
// Added, copied, modified or renamed files: a deleted file has nothing to mutate. Renames are found, so a moved file's
// unchanged lines aren't mutated. The prefixes are pinned, as diff.noprefix or diff.mnemonicPrefix would change them.
const diff = git(
  ...['-c', 'core.quotePath=false', 'diff', '-U0', '--find-renames', '--diff-filter=ACMR', '--no-color', '--no-ext-diff'],
  ...['--src-prefix=a/', '--dst-prefix=b/', baseCommit],
)
const untracked = paths(git('ls-files', '--others', '--exclude-standard', '-z'))
// the changed tests, as they are in the working tree: each may name source to mutate
const changed = paths(git('-c', 'core.quotePath=false', 'diff', '--name-only', '-z', '--find-renames', '--diff-filter=ACMR', baseCommit))
const tests = [...new Set([...changed, ...untracked])].filter((file) => isTestFile(file) && existsSync(`${root}${file}`))
const declarations = declaredTargets(
  tests.map((file) => ({ file, source: readFileSync(`${root}${file}`, 'utf8') })),
  (path) => existsSync(`${root}${path}`),
)
const targets = mutatePatterns(
  mutationTargets(diff, untracked),
  declarations.declared.map(({ target }) => target),
)

if (targets.length === 0) {
  console.log(nothingToMutate(base, declarations.refused))
  process.exit(0)
}

// written before Stryker runs, so a run that stops early still says what it set out to mutate
mkdirSync(`${root}reports/mutation`, { recursive: true })
writeFileSync(`${root}reports/mutation/targets.json`, `${JSON.stringify(targets)}\n`)
writeFileSync(`${root}reports/mutation/declared.json`, `${JSON.stringify(declarations)}\n`)
console.log(
  `Mutating the source changed since ${base} and the source its changed tests name, as lines (path:start-end) or whole files:\n${targets.map((t) => `  ${t}`).join('\n')}\n`,
)
if (declarations.refused.length > 0) console.log(`${notMutated(declarations.refused)}\n`)
try {
  // the parts plugin (scripts/mutationParts.ts) runs these targets' static mutants too, as their tests asked
  const staticToo = declarations.declared.filter((target) => target.staticToo).map(({ target }) => target)
  const env = { ...process.env, MUTATION_STATIC_TOO: staticToo.join(',') }
  execFileSync('npx', ['stryker', 'run', '--mutate', targets.join(',')], { cwd: root, stdio: 'inherit', env })
} catch {
  process.exit(1)
}

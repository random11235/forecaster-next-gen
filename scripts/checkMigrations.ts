// Migration check: a branch adds at most one step to MIGRATIONS and edits none that main has released.
// Compares src/storage/lib/migrations.ts at HEAD with the same file at the merge-base with released main (MAIN_REF,
// origin/main, or the ref passed as the first argument), never CHECK_BASE: on a ticket into an integration branch, that
// branch's unreleased step is the ticket's to extend. Steps are found by their `// N:` comment, numbered from 1.
// Run with `npm run check:migrations`; exits 1 with the reason when the branch breaks either rule.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { MAIN_REF, MAIN_REF_HINT, mergeBase } from './mergeBase.ts'
import { FORMER_MIGRATIONS_FILE, MIGRATIONS_FILE, migrationSteps } from './migrationSteps.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' })

const given = process.argv[2]
const mainRef = given ?? MAIN_REF
const base = mergeBase(root, mainRef, given === undefined ? MAIN_REF_HINT : `${MAIN_REF_HINT}, or pass a branch this repo has`)
/** The migrations' source at `ref`: in MIGRATIONS_FILE, or, at a ref from before they moved, FORMER_MIGRATIONS_FILE. */
const migrationsAt = (ref: string): string =>
  git('ls-tree', '--name-only', ref, MIGRATIONS_FILE).trim() === '' ? git('show', `${ref}:${FORMER_MIGRATIONS_FILE}`) : git('show', `${ref}:${MIGRATIONS_FILE}`)
const released = migrationSteps(migrationsAt(base), `${mainRef} (${base.slice(0, 7)})`)
const branch = migrationSteps(readFileSync(new URL(`../${MIGRATIONS_FILE}`, import.meta.url), 'utf8'), 'HEAD')

const problems: string[] = []
released.forEach((step, i) => {
  if (branch[i] !== step) problems.push(`step ${i + 1} is released on ${mainRef}; append a new step instead of editing it`)
})
const added = branch.length - released.length
if (added > 1) {
  problems.push(
    `this branch adds ${added} steps (${released.length + 1}–${branch.length}); a branch into main adds at most one, ` + 'so fold them into one step',
  )
}
if (added < 0) problems.push(`this branch removes released steps ${branch.length + 1}–${released.length}`)

if (problems.length > 0) {
  console.error(`Migration check failed (${MIGRATIONS_FILE}):\n${problems.map((p) => `- ${p}`).join('\n')}`)
  process.exit(1)
}
console.log(`Migration check passed: ${released.length} released steps unchanged, ${added} added.`)

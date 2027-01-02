// Makes the reports of a mutation run's parts (scripts/mutationParts.ts) one: one report, one score and one list of
// survivors, or, when a part is missing, a summary saying which, with no score, as a partial one would pass for the
// whole. CI's `mutation` job runs it on the parts' artifacts:
// `node scripts/mergeMutationReports.ts <parts directory> <parts> [static]`. It writes the merged report to
// reports/mutation/ (mutation.json, mutation.html, and targets.json and declared.json, which it writes even when a part
// is missing), prints the summary, and exits 1 when a part is missing.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { onAnotherPart, testedElsewhere } from './mutationParts.ts'
import { mutationSummary, type MutationReport } from './mutationSummary.ts'
import type { Declarations } from './mutationTargets.ts'

/** What one part left: how its run ended, after how long and under what limit, its log, and its report if it wrote one. */
export type PartRun = {
  outcome: 'completed' | 'timed-out' | 'failed'
  seconds: number
  minutes: number
  log: string
  report?: MutationReport
  targets?: string[]
  declarations?: Declarations
}

type Mutant = MutationReport['files'][string]['mutants'][number]

const NOTHING = /^.*nothing to mutate.*$/m

/** m:ss */
const time = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/** Why a part has no report to merge, or undefined when it has one. */
function problem(run: PartRun | undefined, name: string): string | undefined {
  if (run === undefined) return `${name} is missing: its job stopped before it uploaded its report.`
  if (run.outcome === 'completed' && run.report) return undefined
  const progress = run.log.match(/^.*Mutation testing.*$/gm)?.at(-1)
  const last = progress === undefined ? '' : ` Its last progress: \`${progress.trim()}\``
  // Stryker's line when, stopped, it wrote the results it had to its incremental file (.github/actions/mutation-part)
  const kept = run.log.includes('Saved a partial incremental report') ? ' It kept what it tested: its next run carries on from there.' : ''
  if (run.outcome === 'timed-out') return `${name} ran out of time (${run.minutes} minutes) before its report.${last}${kept}`
  return `${name} stopped before its report.${last}`
}

/**
 * Each mutant once, from the part that ran it. A part's report lists every mutant: those another part runs, or the
 * other kind of run tests, are left out. `unrun` counts mutants each part left to another; `twice`, those run on two.
 */
function merge(reports: MutationReport[]): { report: MutationReport; unrun: number; twice: number } {
  const files: MutationReport['files'] = {}
  let [unrun, twice] = [0, 0]
  for (const [path, file] of Object.entries(reports[0]?.files ?? {})) {
    const copies = new Map<string, Mutant[]>()
    for (const report of reports) {
      for (const m of report.files[path]?.mutants ?? []) copies.set(m.id, [...(copies.get(m.id) ?? []), m])
    }
    const mutants: Mutant[] = []
    for (const all of copies.values()) {
      const own = all.filter((m) => !testedElsewhere(m.statusReason))
      // one a part ran, rather than one it left as static, should the parts' dry runs have disagreed on it
      const kept = own.find((m) => m.status !== 'Ignored') ?? own[0]
      if (kept) mutants.push(kept)
      else if (all.some((m) => onAnotherPart(m.statusReason))) unrun++
      if (own.filter((m) => m.status !== 'Ignored').length > 1) twice++
    }
    files[path] = { ...file, mutants }
  }
  return { report: { ...reports[0], files }, unrun, twice }
}

/**
 * The one result of `parts`, a run's parts in order (undefined for one that left nothing), of a pull request's
 * changes or of the scheduled run of the static mutants. `ok` is false when a part is missing.
 */
export function mergeParts(parts: (PartRun | undefined)[], mode: 'changes' | 'static'): { ok: boolean; summary: string; report?: MutationReport } {
  const nothing = parts.map((run) => run?.log.match(NOTHING)?.[0]).find((line) => line !== undefined)
  if (nothing !== undefined) return { ok: true, summary: nothing.trim() }

  const name = (index: number): string => `Part ${index + 1} of ${parts.length}`
  const times = [
    '| Part | Outcome | Time |',
    '| --- | --- | ---: |',
    ...parts.map(
      (run, i) =>
        `| ${i + 1} of ${parts.length} | ${run === undefined ? 'missing' : { completed: 'finished', 'timed-out': 'ran out of time', failed: 'failed' }[run.outcome]} | ${run ? time(run.seconds) : ''} |`,
    ),
  ].join('\n')
  const problems = parts.map((run, i) => problem(run, name(i))).filter((p) => p !== undefined)
  const reports = parts.map((run) => run?.report).filter((r) => r !== undefined)
  const merged = problems.length === 0 ? merge(reports) : undefined
  if (merged && (merged.unrun > 0 || merged.twice > 0)) {
    problems.push(
      `The parts disagree on which runs which mutant: ${merged.unrun} mutant${merged.unrun === 1 ? '' : 's'} ran on no part, and ${merged.twice} on more than one.`,
    )
  }
  if (!merged || problems.length > 0) {
    return { ok: false, summary: [...problems, '', 'No score: one from the other parts would leave these out.', '', times].join('\n') }
  }
  const targets = mode === 'changes' ? (parts.find((run) => run?.targets)?.targets ?? []) : undefined
  const declarations = parts.find((run) => run?.declarations)?.declarations
  return { ok: true, summary: [times, '', mutationSummary(merged.report, targets, declarations)].join('\n'), report: merged.report }
}

/**
 * Stryker's HTML report of `report`, as its html reporter writes it, from the report app it ships: package.json pins
 * mutation-testing-elements to the version @stryker-mutator/core depends on.
 */
function html(report: MutationReport): string {
  const app = readFileSync(createRequire(import.meta.url).resolve('mutation-testing-elements/dist/mutation-test-elements.js'), 'utf8')
  const json = JSON.stringify(report).replace(/</g, '<"+"')
  return `<!DOCTYPE html>\n<html>\n<head><meta charset="utf-8"><script>${app}</script></head>\n<body>\n<mutation-test-report-app titlePostfix="Stryker"></mutation-test-report-app>\n<script>document.querySelector('mutation-test-report-app').report = ${json}</script>\n</body>\n</html>\n`
}

if (import.meta.main) {
  // Each part's artifact holds its reports/mutation/: part.json (outcome, seconds, minutes), mutation.txt, its log, and
  // Stryker's mutation.json and mutateDiff.ts's targets.json and declared.json when it wrote them.
  const [dir = 'parts', count = '4', mode = 'changes'] = process.argv.slice(2)
  const read = (path: string): unknown => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : undefined)
  const parts = Array.from({ length: Number(count) }, (_, i): PartRun | undefined => {
    const at = join(dir, `mutation-part-${i + 1}`)
    const part = read(join(at, 'part.json')) as Omit<PartRun, 'log'> | undefined
    if (part === undefined) return undefined
    const log = existsSync(join(at, 'mutation.txt')) ? readFileSync(join(at, 'mutation.txt'), 'utf8') : ''
    const [report, targets] = [read(join(at, 'mutation.json')), read(join(at, 'targets.json'))] as [MutationReport?, string[]?]
    const declarations = read(join(at, 'declared.json')) as Declarations | undefined
    return { ...part, log, ...(report && { report }), ...(targets && { targets }), ...(declarations && { declarations }) }
  })
  const { ok, summary, report } = mergeParts(parts, mode === 'static' ? 'static' : 'changes')
  // targets.json even when a part is missing, so a run that stopped still says what it set out to mutate
  mkdirSync('reports/mutation', { recursive: true })
  const targets = parts.find((run) => run?.targets)?.targets
  if (targets) writeFileSync('reports/mutation/targets.json', `${JSON.stringify(targets)}\n`)
  const declarations = parts.find((run) => run?.declarations)?.declarations
  if (declarations) writeFileSync('reports/mutation/declared.json', `${JSON.stringify(declarations)}\n`)
  if (report) {
    writeFileSync('reports/mutation/mutation.json', `${JSON.stringify(report)}\n`)
    writeFileSync('reports/mutation/mutation.html', html(report))
  }
  console.log(summary)
  process.exit(ok ? 0 : 1)
}

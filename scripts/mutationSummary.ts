// The Markdown CI's job summary shows for a mutation run (scripts/mutateDiff.ts): its score, how many lines it mutated
// and how many static mutants it left for the scheduled run (scripts/mutationParts.ts), its mutants by status, and each
// survivor, so survivors can be measured before we decide what to do about them
// (docs/research/mutation-survivors.md). For the source the changed tests name (scripts/mutationTargets.ts) it adds each
// file's count and every mutant tested in it, so a pull request that only adds tests shows what they catch.

import { existsSync, readFileSync } from 'node:fs'
import { LEFT_FOR_SCHEDULE } from './mutationParts.ts'
import { notMutated, type Declarations } from './mutationTargets.ts'

/** The fields of Stryker's JSON report (mutation-testing-report-schema) the summary reads. */
export type MutationReport = {
  files: Record<string, { source: string; mutants: ReportedMutant[] }>
}

type ReportedMutant = {
  id: string
  mutatorName: string
  replacement?: string
  status: string
  statusReason?: string
  location: { start: { line: number; column: number }; end: { line: number; column: number } }
}

const RANGE = /^(.+):(\d+)-(\d+)$/
/** The statuses of a mutant the tests ran, or could have: caught, or a survivor. */
const TESTED = ['Killed', 'Timeout', 'Survived', 'NoCoverage']

/** Code as one cell of a Markdown table row: on one line, its `|` escaped so it doesn't end the cell. */
const cell = (code: string): string => code.replace(/\s*\n\s*/g, ' ').replaceAll('|', '\\|')

/** Stryker's mutation score: the share of the mutants a test could catch, Ignored and errors aside, that one did. */
function score(byStatus: Map<string, number>): string {
  const count = (...statuses: string[]): number => statuses.reduce((sum, status) => sum + (byStatus.get(status) ?? 0), 0)
  const [caught, missed] = [count('Killed', 'Timeout'), count('Survived', 'NoCoverage')]
  return caught + missed === 0 ? 'n/a' : `${((100 * caught) / (caught + missed)).toFixed(2)}%`
}

/**
 * The section on the source the changed tests name: a row a file with its mutants by how they ended, then every mutant
 * tested in it by line, folded, so what a test written to catch a mutant did to it can be read here.
 */
function declaredSection(report: MutationReport, { declared, refused }: Declarations): string[] {
  if (declared.length === 0 && refused.length === 0) return []
  const files = new Map<string, { lines: string[]; tests: Set<string>; staticToo: boolean }>()
  for (const { target, tests, staticToo } of declared) {
    const range = RANGE.exec(target)
    const file = files.get(range?.[1] ?? target) ?? { lines: [], tests: new Set(), staticToo: false }
    if (range) file.lines.push(`${range[2]}-${range[3]}`)
    file.staticToo ||= staticToo === true
    for (const test of tests) file.tests.add(test)
    files.set(range?.[1] ?? target, file)
  }
  const rows: string[] = []
  const lists: string[] = []
  for (const [path, { lines, tests, staticToo }] of files) {
    const mutants = report.files[path]?.mutants ?? []
    const count = (...statuses: string[]): number => mutants.filter((m) => statuses.includes(m.status)).length
    const left = mutants.filter((m) => m.statusReason === LEFT_FOR_SCHEDULE).length
    const named = [...tests].map((test) => `\`${test}\``).join(', ')
    rows.push(
      `| \`${path}\`${lines.length === 0 ? '' : ` lines ${lines.join(', ')}`}${staticToo ? ', static too' : ''} | ${named} | ${count('Killed')} | ${count('Timeout')} | ${count('Survived')} | ${count('NoCoverage')} | ${left} |`,
    )
    const tested = mutants.filter((m) => TESTED.includes(m.status)).sort((a, b) => a.location.start.line - b.location.start.line)
    if (tested.length === 0) continue
    lists.push(
      '',
      `<details><summary><code>${path}</code>: ${count('Killed', 'Timeout')} caught, ${count('Survived', 'NoCoverage')} not</summary>`,
      '',
      '| Line | Mutator | Replacement | Status |',
      '| ---: | --- | --- | --- |',
      ...tested.map((m) => `| ${m.location.start.line} | ${m.mutatorName} | \`${cell(m.replacement ?? '')}\` | ${m.status} |`),
      '',
      '</details>',
    )
  }
  return [
    '',
    '#### The source the changed tests name',
    '',
    'A test this pull request changes names each file below in a `// Mutation targets:` line, so it was mutated throughout, or on the lines shown, changed or not. Its static mutants, each run on every test, are left for the scheduled run unless the line says `// Mutation targets, static too:`.',
    ...(rows.length === 0
      ? []
      : [
          '',
          '| Target | Named by | Killed | Timed out | Survived | No coverage | Static, left |',
          '| --- | --- | ---: | ---: | ---: | ---: | ---: |',
          ...rows,
          ...lists,
        ]),
    ...(refused.length === 0 ? [] : ['', notMutated(refused)]),
  ]
}

/**
 * The summary of a run of `report` over `targets`, the `--mutate` patterns mutateDiff.ts passed (`path:start-end`), or
 * of the scheduled run of the static mutants, which has none. `declarations` is what the changed tests named. A survivor is a mutant no test caught: Survived, or
 * NoCoverage when no test ran it.
 */
export function mutationSummary(report: MutationReport, targets?: string[], declarations?: Declarations): string {
  const linesMutated = (targets ?? []).reduce((lines, target) => {
    const range = RANGE.exec(target)
    if (range) return lines + Number(range[3]) - Number(range[2]) + 1
    // a new file, mutated throughout: each line of its source, the last ending in a newline or not
    const source = report.files[target]?.source ?? ''
    return lines + source.split('\n').length - (source.endsWith('\n') ? 1 : 0)
  }, 0)
  const mutants = Object.entries(report.files).flatMap(([path, file]) => file.mutants.map((m) => ({ path, ...m })))
  const survivors = mutants.filter((m) => m.status === 'Survived' || m.status === 'NoCoverage')
  const byStatus = new Map<string, number>()
  for (const m of mutants) byStatus.set(m.status, (byStatus.get(m.status) ?? 0) + 1)
  const rate = linesMutated === 0 ? 0 : survivors.length / linesMutated
  const left = mutants.filter((m) => m.statusReason === LEFT_FOR_SCHEDULE).length

  return [
    targets === undefined
      ? `**Mutation score:** ${score(byStatus)} · **Mutants:** ${mutants.length} · **Survivors:** ${survivors.length}`
      : `**Mutation score:** ${score(byStatus)} · **Lines mutated:** ${linesMutated} · **Mutants:** ${mutants.length} · **Survivors:** ${survivors.length}, ${rate.toFixed(2)} per line mutated`,
    ...(targets === undefined ? [] : ['', `**Left for the scheduled run:** ${left} static mutant${left === 1 ? '' : 's'}, which Stryker runs every test on`]),
    '',
    '| Status | Mutants |',
    '| --- | ---: |',
    ...[...byStatus].map(([status, count]) => `| ${status} | ${count} |`),
    '',
    ...(survivors.length === 0
      ? ['No survivors.']
      : [
          '| File | Line | Mutator | Status | Replacement |',
          '| --- | ---: | --- | --- | --- |',
          ...survivors.map((m) => `| \`${m.path}\` | ${m.location.start.line} | ${m.mutatorName} | ${m.status} | \`${cell(m.replacement ?? '')}\` |`),
        ]),
    ...(declarations === undefined ? [] : declaredSection(report, declarations)),
  ].join('\n')
}

if (import.meta.main) {
  // `node scripts/mutationSummary.ts`, after `npm run test:mutation`: prints the summary of reports/mutation/
  const read = (name: string): unknown => JSON.parse(readFileSync(new URL(`../reports/mutation/${name}`, import.meta.url), 'utf8'))
  const declarations = existsSync(new URL('../reports/mutation/declared.json', import.meta.url)) ? (read('declared.json') as Declarations) : undefined
  console.log(mutationSummary(read('mutation.json') as MutationReport, read('targets.json') as string[], declarations))
}

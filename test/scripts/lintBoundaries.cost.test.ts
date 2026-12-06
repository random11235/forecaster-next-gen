import { describe, expect, test } from 'vitest'
import { standInRepo } from './boundariesRepo.ts'

// The rules for cost/ (docs/design/architecture-dependency-rules.md): it can be left out of a build, so only app/'s
// wiring imports its code, and it reaches the app only through forecast/'s port. Each shown to bite on an import
// breaking it in a stand-in repo, and to let through what it allows.
const repo = standInRepo()

/** A module file exporting one value, for an import to reach. */
const exporting = (name: string) => `export const ${name} = 1\n`

/** cost/ as it stands, beside the files it may reach: the port, the engine's interface and random stream, model/. */
const costModule = {
  'src/forecast/costingPort.ts': 'export type CostingPort = number\n',
  'src/engine/index.ts': 'export type Trial = number\nexport const run = 1\n',
  'src/engine/random.ts': exporting('stream'),
  'src/model/team.ts': exporting('team'),
  'src/cost/costStorage.ts': 'export type CostStorage = number\n',
  'src/cost/usageRecord.ts': exporting('record'),
  'src/cost/index.ts': exporting('openCosting'),
}

/** Lints the stand-in repo's src/ and scripts/ after writing cost/ and `files`. */
function lintWith(files: Record<string, string>) {
  repo.write({ ...costModule, ...files })
  return repo.lint('src', ...(Object.keys(files).some((file) => file.startsWith('scripts/')) ? ['scripts'] : []))
}

/** Expects `files` to break `rule`, naming it, and fail. */
function expectBreaks(rule: string, files: Record<string, string>): void {
  const { code, output } = lintWith(files)

  expect(output).toContain(rule)
  expect(code).not.toBe(0)
}

describe('cost/', () => {
  test("importing model/, the engine's types, its random stream and the port's types passes; so does app/'s wiring importing cost/", () => {
    const { code, output } = lintWith({
      'src/cost/lib/draw.ts': [
        "import { team } from '../../model/team.ts'",
        "import type { Trial } from '../../engine/index.ts'",
        "import { stream } from '../../engine/random.ts'",
        "import type { CostingPort } from '../../forecast/costingPort.ts'",
        'export const draw = (trial: Trial, port: CostingPort) => trial + port + team + stream',
        '',
      ].join('\n'),
      'src/app/costing.ts': "import { openCosting } from '../cost/index.ts'\nexport const costing = openCosting\n",
      'src/storage/costStore.ts': "import type { CostStorage } from '../cost/costStorage.ts'\nexport type Store = CostStorage\n",
      'scripts/recordUsage.ts': "import { record } from '../src/cost/usageRecord.ts'\nexport const recorded = record\n",
    })

    expect(output).toContain('no dependency violations found')
    expect(code).toBe(0)
  })

  test.each([
    ['storage/', 'src/storage/storage.ts'],
    ["forecast/'s code", 'src/forecast/index.ts'],
    ['connectors/', 'src/connectors/connector.ts'],
    ['secrets/', 'src/secrets/secrets.ts'],
    ['app/', 'src/app/html.ts'],
  ])('importing %s fails, even as types', (_, file) => {
    expectBreaks('cost-imports-only-model-engine-and-port', {
      [file]: 'export type Other = number\n',
      'src/cost/lib/draw.ts': `import type { Other } from '../../${file.slice(4)}'\nexport type Draw = Other\n`,
    })
  })

  test.each([
    ["the engine's code", "import { run } from '../../engine/index.ts'\nexport const draw = run\n"],
    ['the port, but for its types', "import '../../forecast/costingPort.ts'\nexport const draw = 1\n"],
  ])('importing %s fails', (_, source) => {
    expectBreaks('cost-engine-and-port-types-only', { 'src/cost/lib/draw.ts': source })
  })
})

describe('who imports cost/', () => {
  test('forecast/ importing cost/ fails, even as types', () => {
    expectBreaks('forecast-imports-no-cost', {
      'src/forecast/lib/view.ts': "import type { CostStorage } from '../../cost/costStorage.ts'\nexport type View = CostStorage\n",
    })
  })

  test('app/ importing cost/ outside its wiring fails, even as types', () => {
    expectBreaks('cost-only-from-app-wiring', {
      'src/app/routes.ts': "import type { CostStorage } from '../cost/costStorage.ts'\nexport type Route = CostStorage\n",
    })
  })

  test('storage/ importing cost/ but the interface it implements fails', () => {
    expectBreaks('storage-only-cost-storage', {
      'src/storage/costStore.ts': "import { openCosting } from '../cost/index.ts'\nexport const store = openCosting\n",
    })
  })

  test('storage/ importing the interface but with `import type` fails', () => {
    expectBreaks('storage-cost-storage-types-only', { 'src/storage/costStore.ts': "import '../cost/costStorage.ts'\nexport const store = 1\n" })
  })

  test('scripts/ importing cost/ but the usage record fails', () => {
    expectBreaks('scripts-only-usage-record', {
      'scripts/recordUsage.ts': "import { openCosting } from '../src/cost/index.ts'\nexport const recorded = openCosting\n",
    })
  })
})

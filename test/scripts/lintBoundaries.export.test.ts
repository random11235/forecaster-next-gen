import { describe, expect, test } from 'vitest'
import { standInRepo } from './boundariesRepo.ts'

// The rules for export/ (docs/design/architecture-dependency-rules.md): it can be left out of a build, so only app/'s
// wiring imports it, and its one input is the figure set, whose types alone it reaches, as it does the Secrets interface. Each shown to bite on an import
// breaking it in a stand-in repo, and to let through what it allows.
const repo = standInRepo()

/** export/ as it stands, beside the files it may reach: the figure set's types, the Secrets interface, and model/. */
const exportModule = {
  'src/forecast/figureSet.ts': 'export type FigureSet = number\n',
  'src/secrets/secrets.ts': 'export type Secrets = number\n',
  'src/model/team.ts': 'export const team = 1\n',
  'src/export/exporting.ts': 'export const exportView = 1\n',
}

/** Lints the stand-in repo's src/ after writing export/ and `files`. */
function lintWith(files: Record<string, string>) {
  repo.write({ ...exportModule, ...files })
  return repo.lint('src')
}

/** Expects `files` to break `rule`, naming it, and fail. */
function expectBreaks(rule: string, files: Record<string, string>): void {
  const { code, output } = lintWith(files)

  expect(output).toContain(rule)
  expect(code).not.toBe(0)
}

describe('export/', () => {
  test("importing model/, the figure set's types and the Secrets interface passes; so does app/'s wiring importing export/", () => {
    const { code, output } = lintWith({
      'src/export/lib/file.ts': [
        "import { team } from '../../model/team.ts'",
        "import type { FigureSet } from '../../forecast/figureSet.ts'",
        "import type { Secrets } from '../../secrets/secrets.ts'",
        'export const file = (set: FigureSet, secrets: Secrets) => set + secrets + team',
        '',
      ].join('\n'),
      'src/app/exporting.ts': "import { exportView } from '../export/exporting.ts'\nexport const page = exportView\n",
    })

    expect(output).toContain('no dependency violations found')
    expect(code).toBe(0)
  })

  test.each([
    ["forecast/'s handle", 'src/forecast/index.ts'],
    ['storage/', 'src/storage/storage.ts'],
    ['cost/', 'src/cost/index.ts'],
    ["secrets/' keychain", 'src/secrets/keychainSecrets.ts'],
    ['app/', 'src/app/html.ts'],
  ])('importing %s fails, even as types', (_, file) => {
    expectBreaks('export-imports-only-model-figure-set-and-secrets', {
      [file]: 'export type Other = number\n',
      'src/export/lib/file.ts': `import type { Other } from '../../${file.slice(4)}'\nexport type File = Other\n`,
    })
  })

  test.each([
    ['the figure set', 'forecast/figureSet.ts'],
    ['the Secrets interface', 'secrets/secrets.ts'],
  ])('importing %s but for its types fails', (_, file) => {
    expectBreaks('export-figure-set-and-secrets-types-only', { 'src/export/lib/file.ts': `import '../../${file}'\nexport const file = 1\n` })
  })
})

describe('who imports export/', () => {
  test.each([
    ['app/ outside its wiring', 'src/app/routes.ts', '../export/exporting.ts'],
    ['forecast/', 'src/forecast/lib/view.ts', '../../export/exporting.ts'],
  ])('%s importing export/ fails, even as types', (_, file, path) => {
    expectBreaks('export-only-from-app-wiring', { [file]: `import type { exportView } from '${path}'\nexport type Route = typeof exportView\n` })
  })
})

import { describe, expect, test } from 'vitest'
import { standInRepo } from './boundariesRepo.ts'

// The rules for backend/ (docs/design/architecture-dependency-rules.md; #543): it runs in the Worker and holds the
// EM's GitHub tokens, so it reaches only model/ and the GitHub endpoints the connector names, and nothing else in src/
// imports it. Each shown to bite on an import breaking it in a stand-in repo, and to let through what it allows.
const repo = standInRepo()

const exporting = (name: string) => `export const ${name} = 1\n`

/** backend/ as it stands, beside the files it may reach, and those it may not. */
const backendModule = {
  'src/model/team.ts': exporting('team'),
  'src/connectors/githubEndpoints.ts': exporting('endpoints'),
  'src/connectors/github.ts': exporting('github'),
  'src/secrets/secrets.ts': 'export type Secrets = number\n',
  'src/app/html.ts': exporting('html'),
  'src/backend/backend.ts': exporting('openBackend'),
}

function lintWith(files: Record<string, string>) {
  repo.write({ ...backendModule, ...files })
  return repo.lint('src')
}

function expectBreaks(rule: string, files: Record<string, string>): void {
  const { code, output } = lintWith(files)

  expect(output).toContain(rule)
  expect(code).not.toBe(0)
}

describe('backend/', () => {
  test('importing model/ and the GitHub endpoints passes', () => {
    const { code, output } = lintWith({
      'src/backend/lib/proxy.ts': [
        "import { team } from '../../model/team.ts'",
        "import { endpoints } from '../../connectors/githubEndpoints.ts'",
        'export const proxy = team + endpoints',
        '',
      ].join('\n'),
    })

    expect(output).toContain('no dependency violations found')
    expect(code).toBe(0)
  })

  test.each([
    ['secrets/, even as types', 'src/secrets/secrets.ts', 'import type { Secrets as Imported }'],
    ['a connector', 'src/connectors/github.ts', 'import { github as Imported }'],
    ['app/', 'src/app/html.ts', 'import { html as Imported }'],
  ])('importing %s fails', (_, file, imports) => {
    expectBreaks('backend-imports-only-model-and-github-endpoints', {
      'src/backend/lib/proxy.ts': `${imports} from '../../${file.slice(4)}'\nexport const proxy: unknown = null as unknown as typeof Imported\n`,
    })
  })

  test('the page importing backend/ fails, even as types', () => {
    expectBreaks('backend-imported-by-nothing', {
      'src/app/webMain.ts': "import type { openBackend } from '../backend/backend.ts'\nexport type Opened = typeof openBackend\n",
    })
  })
})

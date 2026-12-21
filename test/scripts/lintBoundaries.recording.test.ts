import { describe, expect, test } from 'vitest'
import { standInRepo } from './boundariesRepo.ts'

// The rules for recording/ (docs/design/architecture-dependency-rules.md): it imports from the rest of src/ only the
// usage record's format, cost/usageRecord.ts, the recording token's item and the connectors' comment posting, and only app/ and scripts/ (the hook) import it. Each shown to bite on
// an import breaking it in a stand-in repo, and to let through what it allows.
const repo = standInRepo()

/** recording/ as it stands, beside cost/'s entry points. */
const recordingModule = {
  'src/cost/usageRecord.ts': 'export const writeUsageRecord = 1\n',
  'src/cost/index.ts': 'export const openCosting = 1\n',
  'src/model/team.ts': 'export const team = 1\n',
  'src/connectors/postComment.ts': 'export const postComment = 1\n',
  'src/connectors/github.ts': 'export const github = 1\n',
  'src/recording/recording.ts': "import { writeUsageRecord } from '../cost/usageRecord.ts'\nexport const openRecording = writeUsageRecord\n",
}

/** Lints the stand-in repo's src/ and scripts/ after writing recording/ and `files`. */
function lintWith(files: Record<string, string>) {
  repo.write({ ...recordingModule, ...files })
  return repo.lint('src', ...(Object.keys(files).some((file) => file.startsWith('scripts/')) ? ['scripts'] : []))
}

function expectBreaks(rule: string, files: Record<string, string>): void {
  const { code, output } = lintWith(files)

  expect(output).toContain(rule)
  expect(code).not.toBe(0)
}

test('recording/ importing the usage record and the comment posting, and app/ and the hook importing recording/, pass', () => {
  const { code, output } = lintWith({
    'src/recording/lib/post.ts': "import { postComment } from '../../connectors/postComment.ts'\nexport const post = postComment\n",
    'src/app/recordingPage.ts': "import { openRecording } from '../recording/recording.ts'\nexport const page = openRecording\n",
    'scripts/sessionEndHook.ts': "import { openRecording } from '../src/recording/recording.ts'\nexport const hook = openRecording\n",
  })

  expect(output).toContain('no dependency violations found')
  expect(code).toBe(0)
})

describe('recording/ importing', () => {
  test.each([
    ["cost/'s other entry points", 'src/cost/index.ts'],
    ['model/', 'src/model/team.ts'],
    ['a connector’s reads', 'src/connectors/github.ts'],
  ])('%s fails', (_, file) => {
    const name = file.endsWith('index.ts') ? 'openCosting' : file.endsWith('github.ts') ? 'github' : 'team'
    expectBreaks('recording-imports-only-usage-record', {
      'src/recording/lib/read.ts': `import { ${name} as one } from '../../${file.slice(4)}'\nexport const read = one\n`,
    })
  })
})

test('a module but app/ importing recording/ fails', () => {
  expectBreaks('recording-only-from-app', {
    'src/model/recorded.ts': "import { openRecording } from '../recording/recording.ts'\nexport const recorded = openRecording\n",
  })
})

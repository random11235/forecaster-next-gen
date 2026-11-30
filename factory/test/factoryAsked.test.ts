import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { workflowEnv } from './workflowConfig.ts'

/** The modules `entry` imports, transitively: factory files it imports by path, and the packages any of them import. */
function importsOf(entry: string): { scripts: Set<string>; packages: Set<string> } {
  const scripts = new Set<string>()
  const packages = new Set<string>()
  const visit = (path: string) => {
    if (scripts.has(path)) return
    scripts.add(path)
    const source = readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')
    for (const { groups } of source.matchAll(/^(?:import|export)[^'"]*?from '(?<from>[^']+)'/gm)) {
      const from = groups?.from ?? ''
      if (from.startsWith('./')) visit(`factory/${from.slice(2)}`)
      else packages.add(from)
    }
  }
  visit(entry)
  return { scripts, packages }
}

// factory.yml's `ask` decides before it installs anything, so a comment that asks nothing costs no `npm ci`
test('the decision whether a comment asks the factory a question imports no package, only Node', () => {
  const { scripts, packages } = importsOf('factory/factoryAsked.ts')

  expect(scripts).toContain('factory/factoryQuestion.ts')
  expect([...packages].filter((name) => !name.startsWith('node:'))).toEqual([])
})

// The entry script, run as factory.yml's `asked` step runs it, with the workflow's env: which comment it reads, by the
// env the step sets. Which comments ask is factoryQuestion.test.ts's.
describe('the decision, as the `asked` step makes it', () => {
  let dir = ''
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'factory-asked-'))
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  const asked = (name: string, payload: object, env: Record<string, string>): string => {
    writeFileSync(join(dir, name), JSON.stringify(payload))
    writeFileSync(join(dir, 'output'), '')
    execFileSync(process.execPath, ['factory/factoryAsked.ts'], {
      cwd: new URL('../..', import.meta.url),
      env: { PATH: process.env.PATH, ...workflowEnv(), GITHUB_OUTPUT: join(dir, 'output'), ...env },
      stdio: 'pipe',
    })
    return readFileSync(join(dir, 'output'), 'utf8')
  }

  test('reads the review comment the relay named, when REVIEW_COMMENT_JSON is set, and names it to reply under', () => {
    const reviewComment = {
      id: 9001,
      body: '@claude why this line?',
      user: { login: 'owner', type: 'User' },
      author_association: 'OWNER',
      html_url: 'https://github.com/o/r/pull/42#discussion_r9001',
      pull_request_url: 'https://api.github.com/repos/o/r/pulls/42',
      path: 'changes/389.md',
      line: 3,
      diff_hunk: '@@ -0,0 +1,3 @@\n+a\n+b\n+c',
    }

    expect(
      asked('review-comment.json', reviewComment, { REVIEW_COMMENT_JSON: join(dir, 'review-comment.json'), GITHUB_EVENT_PATH: join(dir, 'none.json') }),
    ).toBe('asked=true\nissue=42\nreview=9001\nasker=owner\nasked_at=https://github.com/o/r/pull/42#discussion_r9001\n')
  })

  test("reads GitHub's event otherwise, naming no review comment for a question in the Conversation tab", () => {
    const event = {
      issue: { number: 7, pull_request: {} },
      comment: { body: '@claude done?', user: { login: 'owner', type: 'User' }, author_association: 'OWNER', html_url: 'https://c/1' },
    }

    expect(asked('event.json', event, { GITHUB_EVENT_PATH: join(dir, 'event.json') })).toBe('asked=true\nissue=7\nreview=\nasker=owner\nasked_at=https://c/1\n')
  })
})

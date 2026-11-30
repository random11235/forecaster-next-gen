import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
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

// The entry script, run as factory.yml's `asked` step runs it, with the workflow's env and what the step was handed
describe('the decision, as the `asked` step makes it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'factory-asked-'))
  const onLine = (body: string, association = 'OWNER', login = 'owner', type = 'User') => ({
    id: 9001,
    body,
    user: { login, type },
    author_association: association,
    html_url: 'https://github.com/o/r/pull/42#discussion_r9001',
    pull_request_url: 'https://api.github.com/repos/o/r/pulls/42',
    path: 'changes/389.md',
    line: 3,
    diff_hunk: '@@ -0,0 +1,3 @@\n+a\n+b\n+c',
  })
  const asked = (env: Record<string, string>): string => {
    const output = join(dir, `output-${Math.random()}`)
    writeFileSync(output, '')
    execFileSync(process.execPath, ['factory/factoryAsked.ts'], {
      cwd: new URL('../..', import.meta.url),
      env: { PATH: process.env.PATH, ...workflowEnv(), GITHUB_OUTPUT: output, ...env },
      stdio: 'pipe',
    })
    return readFileSync(output, 'utf8')
  }
  const relayed = (comment: object): string => {
    const file = join(dir, `review-comment-${Math.random()}.json`)
    writeFileSync(file, JSON.stringify(comment))
    return asked({ REVIEW_COMMENT_JSON: file, GITHUB_EVENT_PATH: join(dir, 'no-event.json') })
  }

  test('names the PR and the review comment to reply under, for an inline question from the owner or a collaborator', () => {
    expect(relayed(onLine('@claude why this line?'))).toBe(
      'asked=true\nissue=42\nreview=9001\nasker=owner\nasked_at=https://github.com/o/r/pull/42#discussion_r9001\n',
    )
    expect(relayed(onLine('@claude why?', 'COLLABORATOR', 'helper'))).toMatch(/^asked=true\nissue=42\nreview=9001\nasker=helper\n/)
  })

  test("asks nothing for an inline mention from anyone else, an inline comment without one, a bot's, or the factory's own reply", () => {
    expect(relayed(onLine('@claude why?', 'NONE'))).toBe('asked=false\n')
    expect(relayed(onLine('Why this line?'))).toBe('asked=false\n')
    expect(relayed(onLine('@claude why?', 'OWNER', 'github-actions[bot]', 'Bot'))).toBe('asked=false\n')
    expect(relayed(onLine(`${workflowEnv().MARK}\n@owner asked [here](https://c/1): @claude said so.`))).toBe('asked=false\n')
  })

  test('names no review comment for a question in the Conversation tab', () => {
    const file = join(dir, 'event.json')
    writeFileSync(
      file,
      JSON.stringify({
        issue: { number: 7, pull_request: {} },
        comment: { body: '@claude done?', user: { login: 'owner', type: 'User' }, author_association: 'OWNER', html_url: 'https://c/1' },
      }),
    )

    expect(asked({ GITHUB_EVENT_PATH: file })).toBe('asked=true\nissue=7\nreview=\nasker=owner\nasked_at=https://c/1\n')
  })
})

// The factory's review of a whole spec (factory/factorySpecReview.ts), run by .github/workflows/factory.yml's `review`
// job once bwrap's probe has passed: Claude Code, in Sandcastle's bwrap() sandbox, with tools that only read files
// (factory/factorySandcastle.ts), once for each review, one after the other, in SPEC_DIR, a checkout of spec/<n>. This
// script and all it imports are the default branch's: nothing of spec/<n> runs. The sandbox holds no GitHub token, only
// the OAuth one, and `propose` puts what this writes in the PR's body.
//
// Into OUT_DIR it writes `review.md`, the section. Into LOG_DIR go each agent's stream-json (`<kind>.jsonl`) and
// Sandcastle's logs. A review that fails says so in its place in the section, and the script still ends well, so the
// PR opens. The other inputs are environment variables too: CLAUDE_CODE_OAUTH_TOKEN, SPEC_JSON and SPEC_COMMENTS_JSON
// (the spec and its comments, which hold its decision log), STAT_FILE and DIFF_FILE (`git diff --numstat` and `git diff`
// of spec/<n> against where it left BASE), BASE and RUN_URL.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { factoryConfig } from './factoryConfig.ts'
import { buildOutcome } from './factoryOutcome.ts'
import type { Answered } from './factoryQuestion.ts'
import { readOnlyAgent, runInSandbox } from './factorySandcastle.ts'
import { REFUSED_PATHS } from './factoryTree.ts'
import { REVIEWS, reviewPrompt, reviewSection, type Reviewed } from './factorySpecReview.ts'
import type { Spec, Ticket } from './factoryTicket.ts'

const config = factoryConfig()

const env = (name: string): string => {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set`)
  return value
}
const read = (name: string): string => readFileSync(env(name), 'utf8')

const logDir = env('LOG_DIR')
const outDir = env('OUT_DIR')
mkdirSync(logDir, { recursive: true })
mkdirSync(outDir, { recursive: true })

const spec: Spec = { issue: JSON.parse(read('SPEC_JSON')) as Ticket, comments: (JSON.parse(read('SPEC_COMMENTS_JSON')) as Spec['comments'][]).flat() }
const changes = { base: env('BASE'), stat: read('STAT_FILE'), diff: read('DIFF_FILE') }

// As a build's tree (factory/factoryTree.ts): Sandcastle reads a tree's .sandcastle/.env into the sandbox's env
const refused = REFUSED_PATHS.find((path) => existsSync(join(env('SPEC_DIR'), path)))

const reviewed: Partial<Reviewed> = {}
for (const { kind } of REVIEWS) {
  const transcript = join(logDir, `${kind}.jsonl`)
  const sandcastleLog = join(logDir, `${kind}-sandcastle.log`)
  let answered: Answered
  try {
    if (refused) throw new Error(`the branch holds ${refused}, which the factory won't run an agent on`)
    const ran = await runInSandbox({
      name: `review-${kind}-${spec.issue.number}`,
      prompt: reviewPrompt(kind, spec, changes),
      agent: readOnlyAgent(config.reviewModel, { oauthToken: env('CLAUDE_CODE_OAUTH_TOKEN'), maxBudgetUsd: config.reviewBudgetUsd }),
      cwd: env('SPEC_DIR'),
      idleTimeoutSeconds: config.reviewIdleSeconds,
      logPath: sandcastleLog,
      onLine: (line) => appendFileSync(transcript, `${line}\n`),
    })
    answered = { stdout: ran.stdout }
  } catch (error: unknown) {
    console.error(error)
    const lines = existsSync(transcript) ? readFileSync(transcript, 'utf8').split('\n') : []
    const outcome = buildOutcome({ error }, lines)
    answered = { why: 'why' in outcome ? outcome.why.split('\n')[0]!.slice(0, 300) : 'the agent failed' }
    console.log(`::warning::The ${kind} review of spec/${spec.issue.number} did not finish: ${answered.why}`)
  }
  reviewed[kind] = answered
}
writeFileSync(join(outDir, 'review.md'), `${reviewSection(reviewed as Reviewed, `spec/${spec.issue.number}`, env('RUN_URL'))}\n`)

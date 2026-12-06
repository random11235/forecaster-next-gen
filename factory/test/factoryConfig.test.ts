import { expect, test } from 'vitest'
import { factoryConfig } from '../factoryConfig.ts'
import { workflowEnv } from './workflowConfig.ts'

test('the config fails on a value the workflow left unset, naming it', () => {
  const { CHECK_COMMAND: _, ...env } = workflowEnv()

  expect(() => factoryConfig(env)).toThrow('CHECK_COMMAND is not set')
})

test("recording usage is off until the workflow sets the recorder and the effort, which must be one of Claude Code's", () => {
  const env = workflowEnv()

  expect(factoryConfig(env)).toMatchObject({ recordUsage: undefined, effort: undefined })
  expect(factoryConfig({ ...env, RECORD_USAGE: 'node "$RUNNER_TEMP/recordUsage.js"', EFFORT: 'xhigh' })).toMatchObject({
    recordUsage: 'node "$RUNNER_TEMP/recordUsage.js"',
    effort: 'xhigh',
  })
  expect(() => factoryConfig({ ...env, EFFORT: 'huge' })).toThrow('EFFORT is not one of low, medium, high, xhigh, max: huge')
})

import { expect, test } from 'vitest'
import { factoryConfig } from '../factoryConfig.ts'
import { workflowEnv } from './workflowConfig.ts'

test('the config fails on a value the workflow left unset, naming it', () => {
  const { CHECK_COMMAND: _, ...env } = workflowEnv()

  expect(() => factoryConfig(env)).toThrow('CHECK_COMMAND is not set')
})

test("recording usage is off unless the workflow sets the recorder and the effort, which must be one of Claude Code's", () => {
  const { RECORD_USAGE: _, EFFORT: __, ...env } = workflowEnv()

  expect(factoryConfig(env)).toMatchObject({ recordUsage: undefined, effort: undefined })
  expect(factoryConfig({ ...env, RECORD_USAGE: 'node "$RUNNER_TEMP/recordUsage.js"', EFFORT: 'xhigh' })).toMatchObject({
    recordUsage: 'node "$RUNNER_TEMP/recordUsage.js"',
    effort: 'xhigh',
  })
  expect(() => factoryConfig({ ...env, EFFORT: 'huge' })).toThrow('EFFORT is not one of low, medium, high, xhigh, max: huge')
})

// docs/agents/factory-usage.md: the factory records its builds' usage, at the effort its builds ran at before EFFORT
test("the workflow records its builds' usage, bundling the recorder, at medium effort", () => {
  const { recordUsage, effort } = factoryConfig(workflowEnv())

  expect(effort).toBe('medium')
  expect(recordUsage).toContain('esbuild scripts/recordUsage.ts')
  expect(recordUsage).toMatch(/&& node "\$RUNNER_TEMP\/recordUsage\.js"$/)
})

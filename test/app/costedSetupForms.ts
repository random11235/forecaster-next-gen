// A setup added, its usage and prices typed, and the forecast costed with it: the Agent setups forms a web-build test
// posts, in order, to see the forecast costed.

const USAGE = Object.fromEntries(
  ['input', 'output', 'cacheWrite', 'cacheRead'].flatMap((kind) => [
    [`${kind}-low`, '1000000'],
    [`${kind}-high`, '1000000'],
  ]),
)

/** Each form's path and fields. */
export const COSTED_SETUP_FORMS: readonly (readonly [path: string, fields: Record<string, string>])[] = [
  ['/agent-setups/add', { harness: 'claudeCode', effort: 'medium', provider: 'anthropic', model: 'claude-opus-5-5' }],
  ['/agent-setups/usage', { setup: '1', ...USAGE }],
  ['/agent-setups/prices', { setup: '1', input: '5', output: '25', cacheWrite: '6.25', cacheRead: '0.5' }],
  ['/agent-setups/cost-with', { setup: '1' }],
]

import { expect, test } from 'vitest'
import { assistantLine, GITHUB_TEAM, recordingForTest } from './recordingForTest.ts'

// The model a usage comment names (spec #489, "Exporting to tickets"; ADR 0014): a plain model id as the transcript
// gives it, never an ARN, path or account id, which a transcript names a model by on some clouds. Its tokens post
// either way, and the ledger keeps the model as the agent wrote it.
const at = recordingForTest()

const ARN = 'arn:aws:bedrock:eu-west-1:123456789012'

test.each([
  ['claude-opus-5-5', 'claude-opus-5-5'],
  ['claude-opus-5-5[1m]', 'claude-opus-5-5[1m]'],
  ['us.anthropic.claude-sonnet-4-20250514-v1:0', 'us.anthropic.claude-sonnet-4-20250514-v1:0'],
  ['claude-sonnet-4@20250514', 'claude-sonnet-4@20250514'],
  ['gpt-oss-120b', 'gpt-oss-120b'],
  [`${ARN}:inference-profile/eu.anthropic.claude-sonnet-4-20250514-v1:0`, 'eu.anthropic.claude-sonnet-4-20250514-v1:0'],
  [`${ARN}:application-inference-profile/a1b2c3d4e5f6`, 'unrecognised-model'],
  ['claude-for-123456789012', 'unrecognised-model'],
  ['dev@acme.example', 'unrecognised-model'],
  ['/home/dev/claude models/one', 'unrecognised-model'],
])('%s posts as %s, its tokens with it', async (model, posted) => {
  at.remote('https://github.com/acme/shop.git')
  await at.open().setTeams([GITHUB_TEAM])
  await at.open().saveToken({ team: GITHUB_TEAM.id, token: 'github_pat_11AAAAAAA0abcdefghijklmnopqrstuvwxyz' })
  const entry = JSON.parse(assistantLine({ gitBranch: '214-checkout' }, { output_tokens: 50 })) as { message: { model: string } }
  entry.message.model = model

  await at.open().record(at.session(at.transcript('one', [JSON.stringify(entry)])))

  const body = at.posts[0]?.body ?? ''
  const { models } = JSON.parse(/```json\n([^]*?)\n```/.exec(body)?.[1] ?? '{}') as { models?: unknown }
  expect(models).toEqual([{ provider: 'anthropic', id: posted, tokens: expect.objectContaining({ output: 50 }) }])
  expect((await at.open().lines()).map((line) => line['gen_ai.response.model'])).toEqual([model])
})

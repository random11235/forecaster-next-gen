import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { MODELS_DEV_URL, modelsDevPrices } from '../../src/cost/modelsDev.js'

// models.dev's price source, on a fetch answering as models.dev does: fixtures/modelsDevApi.json is its api.json, cut down.
const API_JSON = readFileSync(new URL('./fixtures/modelsDevApi.json', import.meta.url), 'utf8')

/** A fetch answering `body` with `status`, keeping each URL it was asked for. */
function answering(body: string, status = 200) {
  const asked: string[] = []
  const fetch = async (url: string | URL | Request) => (asked.push(String(url)), new Response(body, { status }))
  return { asked, fetch: fetch as typeof globalThis.fetch }
}

describe("models.dev's prices", () => {
  test('reads api.json: each provider’s models, priced per million tokens, a price it lists none for, or below 0, missing, and the day each was released, if a date', async () => {
    const { asked, fetch } = answering(API_JSON)

    const read = await modelsDevPrices(fetch).read()

    expect(asked).toEqual([MODELS_DEV_URL])
    expect(read).toEqual({
      ok: true,
      models: [
        {
          provider: 'anthropic',
          id: 'claude-opus-5-5',
          name: 'Claude Opus 5.5',
          prices: { input: 5, output: 25, cacheWrite: 6.25, cacheRead: 0.5 },
          releasedOn: '2026-09-22',
        },
        {
          provider: 'anthropic',
          id: 'claude-haiku-5-5',
          name: 'Claude Haiku 5.5',
          prices: { input: 1, output: 5, cacheWrite: undefined, cacheRead: undefined },
          releasedOn: '2026-10-07',
        },
        { provider: 'openai', id: 'gpt-6', name: 'GPT-6', prices: { input: 1.25, output: 10, cacheWrite: undefined, cacheRead: 0.125 } },
        { provider: 'openai', id: 'preview', name: 'Preview', prices: { input: undefined, output: undefined, cacheWrite: undefined, cacheRead: undefined } },
      ],
    })
  })

  test.each([
    ['answers an error', answering('', 503).fetch, 'models.dev answered 503'],
    ['answers with no catalogue', answering('[]').fetch, 'models.dev answered with no catalogue'],
    [
      "can't be reached",
      (async () => Promise.reject(new TypeError('fetch failed'))) as typeof globalThis.fetch,
      "models.dev couldn't be reached: TypeError: fetch failed",
    ],
  ])('fails, saying why, when models.dev %s', async (_, fetch, reason) => {
    expect(await modelsDevPrices(fetch).read()).toEqual({ ok: false, reason })
  })
})

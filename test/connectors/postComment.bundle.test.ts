import { build } from 'esbuild'
import { expect, test } from 'vitest'

// The recording hook bundles the comment-posting entry point: it must bring in none of the connectors' read code.

test('bundling postComment.ts takes in only it and its own folder, no read code and no package', async () => {
  const { metafile } = await build({
    entryPoints: ['src/connectors/postComment.ts'],
    bundle: true,
    write: false,
    metafile: true,
    platform: 'node',
    format: 'esm',
    logLevel: 'silent',
  })
  const inputs = Object.keys(metafile.inputs)
  expect(inputs).toContain('src/connectors/postComment.ts')
  expect(inputs.filter((input) => input !== 'src/connectors/postComment.ts' && !input.startsWith('src/connectors/postComment/'))).toEqual([])
})

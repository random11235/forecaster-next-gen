import { describe, expect, test } from 'vitest'
import { route } from '../../src/app/routes.js'
import { forecastingForTest } from '../forecast/forecastingForTest.js'
import { all, byRole, render, text } from './dom.js'

// The Recording usage page (spec #451): reached from Agent setups' Usage per ticket section, not the sidebar, and only
// where the team's handle costs.

const PAGE = '/agent-setups/recording-usage'

/** The page `path` answers with, on a handle that costs. */
async function page(path: string) {
  const reply = await route({ method: 'GET', path }, await forecastingForTest({ costing: true }))
  if (reply.kind !== 'html') throw new Error(`${path} answers with no screen: ${reply.kind}`)
  return render(reply.html)
}

describe('where the handle costs', () => {
  test('Agent setups’ Usage per ticket section links Recording usage', async () => {
    const team = await forecastingForTest({ costing: true })
    await route(
      { method: 'POST', path: '/agent-setups/add', form: new URLSearchParams({ harness: 'claudeCode', effort: 'high', provider: 'anthropic', model: 'm' }) },
      team,
    )
    const reply = await route({ method: 'GET', path: '/agent-setups?setup=1' }, team)
    const usage = byRole(render(reply.kind === 'html' ? reply.html : ''), 'region', { name: /Usage per ticket/ })

    expect(byRole(usage, 'link', { name: 'Recording usage' }).getAttribute('href')).toBe(PAGE)
  })

  test('the page says how to run the recorder for headless Claude Code, with each argument and an example', async () => {
    const shown = await page(PAGE)

    expect(text(byRole(shown, 'heading', { name: 'Recording usage' }))).toBe('Recording usage')
    expect(all(byRole(shown, 'table', { name: 'The recorder’s arguments' }), 'th').map(text)).toEqual([
      '--ticket',
      '--harness',
      '--harness-version',
      '--effort',
      '--timestamp',
      '--print',
    ])
    expect(text(shown)).toContain('claude -p "Build ticket 123" --output-format json')
    expect(text(shown)).toContain('| node dist/recordUsage.js --ticket 123 --harness claudeCode')
    expect(text(byRole(shown, 'navigation'))).not.toContain('Recording usage')
  })
})

test('where it costs nothing, the page is not found', async () => {
  expect(await route({ method: 'GET', path: PAGE }, await forecastingForTest())).toEqual({ kind: 'notFound' })
})

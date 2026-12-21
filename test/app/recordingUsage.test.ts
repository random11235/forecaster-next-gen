import { describe, expect, test } from 'vitest'
import { route } from '../../src/app/routes.js'
import { forecastingForTest } from '../forecast/forecastingForTest.js'
import { all, byRole, hasRole, render, text } from './dom.js'

// The Recording usage page (specs #451 and #489): reached from Agent setups' Usage per ticket section, not the sidebar,
// and only where the team's handle costs. Turning recording on and off: recordingSwitch.test.ts.

const PAGE = '/agent-setups/recording-usage'

/** The page `path` answers with, on a handle that costs, with no recording switch: the browser build's. */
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

  test('the page opens with why, then the three steps, in order', async () => {
    const shown = await page(PAGE)

    expect(text(byRole(shown, 'heading', { name: 'Recording usage' }))).toBe('Recording usage')
    expect(all(byRole(shown, 'list'), 'h2').map(text)).toEqual([
      'Record on this computer',
      'Post to your tickets',
      'Write CI runs’ usage to their tickets Optional',
    ])
    expect(text(byRole(shown, 'navigation'))).not.toContain('Recording usage')
  })

  test('without the app to switch it, Record on this computer says recording needs the app, with no button', async () => {
    const step = byRole(await page(PAGE), 'region', { name: 'Record on this computer' })

    expect(text(step)).toContain('Recording needs the Forecaster app on your computer')
    expect(hasRole(step, 'link', { name: 'Turn on recording' })).toBe(false)
  })

  test('Other ways to record, collapsed, says how to run the command-line recorder, with each argument and an example', async () => {
    const shown = await page(PAGE)
    const other = shown.querySelector('details')

    expect(other?.hasAttribute('open')).toBe(false)
    expect(other?.querySelector('summary')?.textContent).toBe('Other ways to record')
    expect([...(other?.querySelectorAll('th') ?? [])].map(text)).toEqual(['--ticket', '--harness', '--harness-version', '--effort', '--timestamp', '--print'])
    expect(other?.textContent).toContain('| node dist/recordUsage.js --ticket 123 --harness claudeCode')
  })
})

test('where it costs nothing, the page is not found', async () => {
  expect(await route({ method: 'GET', path: PAGE }, await forecastingForTest())).toEqual({ kind: 'notFound' })
})

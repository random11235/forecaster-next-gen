import { afterEach, describe, expect, test } from 'vitest'
import { HTMLDetailsElement, HTMLElement, HTMLInputElement } from 'happy-dom'
import { route } from '../../src/app/routes.js'
import { forecastingForTest } from '../forecast/forecastingForTest.js'
import { openPage, type BrowserPage } from './browserPage.js'
import { change, clickSubmitting } from './fieldEvents.js'

// The Agent setups screen's script, run in happy-dom against the routes with costing: what a save in place leaves on
// the screen as it was, so nothing moves that the EM didn't move (spec #641).

const ADD = { harness: 'claudeCode', effort: 'medium', pick: 'anthropic/claude-opus-5-5' }
/** models.dev's catalogue, listing the setup's model with its prices, so it needs none typed. */
const OPUS = { provider: 'anthropic', id: 'claude-opus-5-5', name: 'Claude Opus 5.5', prices: { input: 5, output: 25, cacheWrite: 6.25, cacheRead: 0.5 } }

let page: BrowserPage | undefined
afterEach(async () => {
  await page?.close()
  page = undefined
})

/** The setup's form, open in happy-dom, a setup added, with the `prices` typed for it. */
async function openSetup(prices?: Record<string, string>): Promise<BrowserPage> {
  const team = await forecastingForTest({ costing: { read: async () => ({ ok: true, models: [OPUS] }) } })
  await route({ method: 'GET', path: '/agent-setups' }, team)
  await route({ method: 'POST', path: '/agent-setups/add', form: new URLSearchParams(ADD) }, team)
  if (prices) await route({ method: 'POST', path: '/agent-setups/prices', form: new URLSearchParams({ setup: '1', ...prices }) }, team)
  page = await openPage({ answer: (request) => route(request, team) }, '/agent-setups?setup=1')
  return page
}

describe('the Agent setups screen’s saves in place', () => {
  test('Override prices, opened, stays open as a price typed in it saves', async () => {
    const shown = await openSetup()
    const override = shown.find('#prices details.override', HTMLDetailsElement)
    override.open = true

    change(shown.find('#prices input[name=input]', HTMLInputElement), '4')
    await shown.settled()

    expect(shown.find('#prices .message', HTMLElement).textContent).toBe('Saved')
    expect(shown.find('#prices details.override', HTMLDetailsElement).open).toBe(true)
  })

  describe('two typed prices models.dev reads differently, each with its chip', () => {
    const chip = (shown: BrowserPage, kind: string): HTMLDetailsElement =>
      shown.find(`#prices details.reads-differently[data-kind=${kind}]`, HTMLDetailsElement)

    test('a save leaves open only the chip the EM opened', async () => {
      const shown = await openSetup({ input: '4', output: '20' })
      chip(shown, 'output').open = true

      change(shown.find('#prices input[name=cacheRead]', HTMLInputElement), '0.4')
      await shown.settled()

      expect(shown.find('#prices .message', HTMLElement).textContent).toBe('Saved')
      expect(chip(shown, 'output').open).toBe(true)
      expect(chip(shown, 'input').open).toBe(false)
      expect(chip(shown, 'cacheRead').open).toBe(false)
    })

    test('following models.dev from one chip opens no other', async () => {
      const shown = await openSetup({ input: '4', output: '20' })
      chip(shown, 'input').open = true

      clickSubmitting(shown, '#prices button[form="follow-input"]')
      await shown.settled()

      expect(shown.document.querySelector('#prices details.reads-differently[data-kind=input]')).toBeNull()
      expect(chip(shown, 'output').open).toBe(false)
    })
  })
})

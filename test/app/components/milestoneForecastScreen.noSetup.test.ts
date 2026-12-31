import { describe, expect, test } from 'vitest'
import { forecastingForTest } from '../../forecast/forecastingForTest.js'
import { all, allByRole, byRole, hasRole, one, text } from '../dom.js'
import { drawn, entered, forecast } from './milestoneForecastScreenHarness.js'

// The Milestone forecast screen with no costed setup (spec #701, ticket #705): with a costing, the Cost section says
// Cost needs an agent setup and links to Agent setups; opened without one, the screen has no Cost section. Drawn from
// the views Seam B gives.

/** Checkout v2's forecast, 100 tickets at 4–8 a week from 1 Sep 2026, from a team opened with a costing or without. */
async function forecastWith({ costing }: { costing: boolean }) {
  const team = await entered('100', ['4', '8'], { team: await forecastingForTest({ costing, clock: { now: '2026-08-24T09:00:00Z' } }) })
  return forecast(await team.milestoneForecastView())
}

describe('with a costing and no costed setup', () => {
  test('a region headed Cost follows When it could finish, holding one line and a link to Agent setups, and no figure', async () => {
    const page = drawn(await forecastWith({ costing: true }))
    const regions = allByRole(page, 'region').map((region) => region.getAttribute('aria-label'))
    const section = byRole(page, 'region', { name: 'Cost' })

    expect(regions.indexOf('Cost')).toBeGreaterThan(regions.indexOf('Forecast'))
    expect(section.closest('aside')).toBeNull()
    expect(text(one(section, 'h2'))).toBe('Cost')
    expect(all(section, 'p').map(text)).toEqual(['Cost needs an agent setup: add one, and cost the forecast with it, on Agent setups.'])
    expect(byRole(section, 'link', { name: 'Agent setups' }).getAttribute('href')).toBe('/agent-setups')
    expect(text(section)).not.toContain('$')
  })

  test('the headline, lede, finish chart and date table are as without a costing', async () => {
    const costing = drawn(await forecastWith({ costing: true }))
    const without = drawn(await forecastWith({ costing: false }))
    const shown = (page: typeof costing) => [text(one(page, 'header')), ...['Forecast', 'Finish graph'].map((name) => text(byRole(page, 'region', { name })))]

    expect(shown(costing)).toEqual(shown(without))
    expect(text(one(costing, 'header'))).not.toMatch(/Cost|Agent setups/)
  })
})

describe('without a costing', () => {
  test('there is no Cost section and no link to Agent setups', async () => {
    const page = drawn(await forecastWith({ costing: false }))

    expect(hasRole(page, 'region', { name: 'Cost' })).toBe(false)
    expect(hasRole(page, 'link', { name: 'Agent setups' })).toBe(false)
  })
})

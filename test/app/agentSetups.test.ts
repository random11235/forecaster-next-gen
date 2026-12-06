import { describe, expect, test } from 'vitest'
import { route } from '../../src/app/routes.js'
import { forecastingForTest } from '../forecast/forecastingForTest.js'
import { allByRole, byRole, one, render, text } from './dom.js'

// The routes' Agent setups screen, at /agent-setups, and the sidebar linking it on every screen, only where the
// team's handle costs (spec #451): the local server launched without cost, and the web build without it, have neither.

/** The sidebar's links on the screen `path` answers with. */
async function sidebarOf(costing: boolean, path: string, form?: Record<string, string>): Promise<string[]> {
  const team = await forecastingForTest({ costing })
  const reply = await route(form ? { method: 'POST', path, form: new URLSearchParams(form) } : { method: 'GET', path }, team)
  if (reply.kind !== 'html') throw new Error(`${path} answers with no screen: ${reply.kind}`)
  return allByRole(byRole(render(reply.html), 'navigation'), 'link').map(text)
}

describe('where the handle costs', () => {
  test('/agent-setups answers with the Agent setups screen, empty', async () => {
    const reply = await route({ method: 'GET', path: '/agent-setups' }, await forecastingForTest({ costing: true }))

    expect(reply.kind === 'html' && reply.status).toBe(200)
    expect(reply.kind === 'html' && text(one(render(reply.html), 'h1'))).toBe('No agent setups yet.')
  })

  test.each([
    ['the Milestone forecast', '/', undefined],
    ['Inputs', '/inputs', undefined],
    ['How it works', '/how-it-works', undefined],
    ['Inputs, a form refused', '/inputs/pace', { low: '9', high: '2' }],
  ])('%s links Agent setups in its sidebar, between Inputs and How it works', async (_, path, form) => {
    expect(await sidebarOf(true, path, form)).toEqual(['Milestone forecast', 'Inputs', 'Agent setups', 'How it works'])
  })
})

describe('where it costs nothing', () => {
  test('/agent-setups is not found, and no sidebar links it', async () => {
    const team = await forecastingForTest()

    expect(await route({ method: 'GET', path: '/agent-setups' }, team)).toEqual({ kind: 'notFound' })
    expect(await sidebarOf(false, '/inputs')).toEqual(['Milestone forecast', 'Inputs', 'How it works'])
  })
})

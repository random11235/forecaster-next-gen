import { describe, expect, test } from 'vitest'
import type { CostContext, CostingPort } from '../../src/forecast/index.js'
import type { MarkedTicket } from '../../src/forecast/index.js'
import { checkoutFixture, forecastingForTest } from './forecastingForTest.js'

// The costing's reads of the tracker, through the team's handle (Seam B): the context it calls the costing with reads
// tickets by ref through the team's connection (#604), as it reads marked comments; or says why it can't.

const DONE: MarkedTicket = { id: 'I_3', url: 'https://github.com/shop-team/shop/issues/3', finishedAt: '2026-11-10T10:00:00Z', comments: [] }

/** A handle whose costing keeps the context Agent setups is shown with, and that context. */
async function contextOf(options: Parameters<typeof forecastingForTest>[0] = {}) {
  let seen: CostContext | undefined
  const costingPort = {
    agentSetupsView: async (context: CostContext) => ((seen = context), { setups: [], harnesses: [], catalogue: [] }),
  } as unknown as CostingPort
  const team = await forecastingForTest({ fixture: { ...checkoutFixture(), commented: [DONE] }, ...options, costingPort })
  await team.agentSetupsView()
  if (!seen) throw new Error('the costing was never called')
  return { team, context: seen }
}

describe('a read of tickets by ref, for the costing', () => {
  test('reads them through the team’s connection, with no marked comment', async () => {
    const { context } = await contextOf({ connected: true })

    expect(await context.readTickets?.(['3', '4'])).toEqual({ ok: true, tickets: [{ id: 'I_3', url: DONE.url, finishedAt: DONE.finishedAt }] })
  })

  test('with no connection, says so', async () => {
    const { context } = await contextOf()

    expect(await context.readTickets?.(['3'])).toEqual({ ok: false, failure: 'notConnected' })
  })

  test('with the keychain failing to give the token, says so', async () => {
    const { team, context } = await contextOf({ connected: true })
    team.fails.token = true

    expect(await context.readTickets?.(['3'])).toEqual({ ok: false, failure: 'keychainFailed' })
  })

  test('a tracker’s failure is the read’s', async () => {
    const { context } = await contextOf({ connected: true, fixture: { ...checkoutFixture(), commented: { failure: 'unavailable' } } })

    expect(await context.readTickets?.(['3'])).toEqual({ ok: false, failure: 'unavailable' })
  })

  test('the browser build reads none', async () => {
    const { context } = await contextOf({ browser: true })

    expect(context.readTickets).toBeUndefined()
  })
})

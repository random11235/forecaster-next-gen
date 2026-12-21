import { expect, test } from 'vitest'
import { openAppCosting } from '../../src/app/costing.js'
import { renderAgentSetupsScreen } from '../../src/app/agentSetupsScreen.js'
import type { UsageRecord } from '../../src/app/recordingSwitch.js'
import { openSqliteStorage } from '../../src/storage/sqliteStorage.js'
import { render, text } from './dom.js'

// app/'s wiring of this computer's ledger into costing (spec #489, "Counted at once"; #604): the lines recording/ reads
// are handed to cost/ through the costing port with each call of the local build, whose context reads the tracker, and
// never with the browser build's. How cost/ counts them is Seam D's (test/cost/ledgerUsage.test.ts).

const LINE: UsageRecord = {
  'forecaster.record.version': 1,
  'forecaster.record.id': `claudeCode:${'0'.repeat(64)}`,
  'forecaster.record.kind': 'response',
  'forecaster.recorder': 'hook',
  time: '2026-12-20T05:39:31.373Z',
  'forecaster.recorded_at': '2026-12-20T09:00:00.000Z',
  'forecaster.harness.name': 'claudeCode',
  'forecaster.harness.version': '2.1.331',
  'gen_ai.provider.name': 'anthropic',
  'gen_ai.response.model': 'claude-opus-5-5',
  'gen_ai.request.reasoning.level': 'high',
  'gen_ai.conversation.id': '00000000-0000-4000-8000-000000000001',
  'gen_ai.usage.input_tokens': 1102,
  'gen_ai.usage.cache_read.input_tokens': 1000,
  'gen_ai.usage.cache_write.input_tokens': 100,
  'gen_ai.usage.output_tokens': 50,
}

function costing(lines: UsageRecord[] = [LINE, LINE, { ...LINE, 'forecaster.record.id': `claudeCode:${'1'.repeat(64)}` }]) {
  const storage = openSqliteStorage(':memory:')
  storage.saveTeam({ id: 'team', name: 'My team', source: 'manual', sourceRef: '', installedAt: '2026-12-20T09:00:00Z' })
  const opened = openAppCosting(
    storage,
    () => Promise.reject(new Error('Nothing is fetched.')),
    { now: () => '2026-12-20T09:00:00Z', timeZone: 'UTC' },
    async () => lines,
  )
  if (!opened) throw new Error('no costing')
  return opened
}

const LOCAL = { teamId: 'team', today: '2026-12-20', readMarked: async () => ({ ok: true as const, tickets: [], incomplete: false }) }

test('the local build’s Agent setups counts the ledger’s lines, saying those naming no ticket', async () => {
  const view = await costing().agentSetupsView(LOCAL)

  expect(view.records?.noTicket).toBe(2)
  expect(text(render(renderAgentSetupsScreen(view)))).toContain('2 responses in this computer’s ledger name no ticket: counted in no ticket’s usage.')
})

test('one response naming no ticket is said in the singular', async () => {
  const view = await costing([LINE]).agentSetupsView(LOCAL)

  expect(text(render(renderAgentSetupsScreen(view)))).toContain('1 response in this computer’s ledger names no ticket: counted in no ticket’s usage.')
})

test('every call that counts usage is handed the ledger: a submit, a read of records and the forecast’s cost', async () => {
  const opened = costing()
  await opened.readRecords(LOCAL)
  const submitted = await opened.submit(LOCAL, { kind: 'readRecords' })

  expect(submitted).toEqual({ saved: true, opening: {} })
  expect((await opened.agentSetupsView(LOCAL)).records).toMatchObject({ noTicket: 2, readAt: '2026-12-20T09:00:00Z' })
  expect(
    await opened.costForecast({ context: LOCAL, trials: [], seed: 1, startDate: '2026-12-01', periodDays: 7, maxPeriods: 4, percentiles: [50] }),
  ).toBeUndefined()
})

test('the Recording usage page counts the tickets worked with mixed setups through the local build’s context, as Agent setups does', async () => {
  const opened = costing()

  expect(await opened.recordingUsageView(LOCAL)).toMatchObject({ mixed: (await opened.agentSetupsView(LOCAL)).records?.mixed })
  expect(await opened.recordingUsageView({ teamId: 'team', today: '2026-12-20' })).not.toHaveProperty('mixed')
})

test('the browser build’s context, which reads no tracker, is handed no ledger', async () => {
  expect((await costing().agentSetupsView({ teamId: 'team', today: '2026-12-20' })).records).toBeUndefined()
})

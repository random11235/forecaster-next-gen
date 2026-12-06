import { describe, expect, test } from 'vitest'
import { renderAgentSetupsScreen } from '../../../src/app/agentSetupsScreen.js'
import { allByRole, byRole, one, render, text } from '../dom.js'

describe('the Agent setups screen', () => {
  test('with no setups, says so, and lists none', () => {
    const page = render(renderAgentSetupsScreen({ setups: [] }))

    expect(text(one(page, 'h1'))).toBe('No agent setups yet.')
    expect(page.querySelector('main ul')).toBeNull()
  })

  test('lists each setup by its name', () => {
    const page = render(renderAgentSetupsScreen({ setups: [{ name: 'Claude Code · Opus 5.5 · medium' }, { name: 'Codex · GPT-6 · high' }] }))

    expect(text(one(page, 'h1'))).toBe('Agent setups')
    expect(allByRole(byRole(page, 'region', { name: 'Agent setups' }), 'listitem').map(text)).toEqual([
      'Claude Code · Opus 5.5 · medium',
      'Codex · GPT-6 · high',
    ])
  })
})

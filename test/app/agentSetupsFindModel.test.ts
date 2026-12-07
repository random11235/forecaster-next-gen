import { afterEach, describe, expect, test } from 'vitest'
import { HTMLInputElement, HTMLSelectElement, KeyboardEvent } from 'happy-dom'
import { renderAgentSetupsScreen } from '../../src/app/agentSetupsScreen.js'
import type { AgentSetupsView } from '../../src/forecast/index.js'
import { openPage, type BrowserPage } from './browserPage.js'
import { typed } from './fieldEvents.js'

// Add a setup's find box (#475), run in happy-dom: models.dev lists a model under dozens of providers, so typing narrows
// the picker to the models whose name, provider or id holds each word typed. The screen is answered as rendered from a
// view, as the canned app fetches no catalogue.

const VIEW: AgentSetupsView = {
  setups: [],
  adding: { harness: '', effort: '', provider: '', model: '' },
  harnesses: [{ harness: 'claudeCode', name: 'Claude Code', efforts: ['medium'], provider: 'anthropic' }],
  catalogue: [
    { provider: 'anthropic', id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' },
    { provider: 'anthropic', id: 'claude-opus-5-5', name: 'Claude Opus 5.5' },
    { provider: 'openai', id: 'gpt-6', name: 'GPT-6' },
    { provider: 'kilo', id: 'anthropic/claude-opus-5-5', name: 'Claude Opus 5.5' },
  ],
}

let page: BrowserPage | undefined
afterEach(async () => {
  await page?.close()
  page = undefined
})

async function openAdding(): Promise<BrowserPage> {
  const html = renderAgentSetupsScreen(VIEW)
  page = await openPage({ answer: async () => ({ kind: 'html', status: 200, html }) }, '/agent-setups?add')
  return page
}

/** The picker's groups as the page holds them now: each provider's label and its options' values. */
const groups = (shown: BrowserPage): [string | null, string[]][] =>
  [...shown.find('select[name=pick]', HTMLSelectElement).querySelectorAll('optgroup')].map((group) => [
    group.getAttribute('label'),
    [...group.querySelectorAll('option')].map((option) => option.getAttribute('value') ?? ''),
  ])

const findBox = (shown: BrowserPage): HTMLInputElement => shown.find('input[type=search]', HTMLInputElement)

describe('Add a setup’s find box', () => {
  test('is shown by the script, and narrows the picker to the models holding each word typed, a provider left with none dropped', async () => {
    const shown = await openAdding()
    expect(findBox(shown).closest('label')?.hasAttribute('hidden')).toBe(false)

    typed(findBox(shown), 'OPUS anthropic')
    expect(groups(shown)).toEqual([
      ['anthropic', ['anthropic/claude-opus-5-5']],
      ['kilo', ['kilo/anthropic/claude-opus-5-5']],
    ])

    typed(findBox(shown), 'gpt')
    expect(groups(shown)).toEqual([['openai', ['openai/gpt-6']]])
  })

  test('keeps the model picked, and the blank, whatever is typed; cleared, lists every model again', async () => {
    const shown = await openAdding()
    const select = shown.find('select[name=pick]', HTMLSelectElement)
    select.value = 'anthropic/claude-haiku-5-5'

    typed(findBox(shown), 'gpt')
    expect(groups(shown)).toEqual([
      ['anthropic', ['anthropic/claude-haiku-5-5']],
      ['openai', ['openai/gpt-6']],
    ])
    expect(select.value).toBe('anthropic/claude-haiku-5-5')
    expect(select.options[0]?.textContent).toBe('Pick one, or add one by name below')

    typed(findBox(shown), '')
    expect(groups(shown).map(([, values]) => values.length)).toEqual([2, 1, 1])
  })

  test('Enter in it doesn’t add the setup', async () => {
    const shown = await openAdding()

    expect(findBox(shown).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))).toBe(false)
  })
})

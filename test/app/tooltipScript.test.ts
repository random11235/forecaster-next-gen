import { Window, type Element } from 'happy-dom'
import { afterEach, describe, expect, test } from 'vitest'
import type { CostShown } from '../../src/forecast/index.js'
import { renderMilestoneForecastScreen } from '../../src/app/milestoneForecastScreen.js'
import { entered, forecast } from './components/milestoneForecastScreenHarness.js'
import { watchPage } from './pageWatch.js'

// The tooltip's script (#487), run in happy-dom on the Milestone forecast screen as drawn with a cost: where a
// tooltip, left-aligned to its trigger, would cross the side column's edge or the viewport's, it aligns to the
// trigger's right edge. happy-dom does no layout, so each test places the trigger, the side column and the tooltip's
// width itself.

const COSTED: CostShown = {
  kind: 'costed',
  billing: 'metered',
  setup: { id: 2, name: 'Claude Code · claude-opus-5-5 · medium', plan: 'metered' },
  costs: [{ percent: 85, dollars: 584 }],
  split: [
    { kind: 'input', name: 'Input', share: 0.2 },
    { kind: 'output', name: 'Output', share: 0.3 },
    { kind: 'cacheWrite', name: 'Cache write', share: 0 },
    { kind: 'cacheRead', name: 'Cache read', share: 0.5 },
  ],
  perTicket: { typical: 2.1, low: 1.2, high: 3.4 },
  others: { percent: 85, setups: [] },
}

/** The screen's width, and where its side column's Agent setup section ends. */
const VIEWPORT = 1280
const SIDE_RIGHT = 1100

let window: Window | undefined
let watch: ReturnType<typeof watchPage> | undefined
afterEach(async () => {
  watch?.throwUncaught()
  await window?.happyDOM.close()
  window = undefined
})

/** The forecast screen with COSTED's cost, open with its scripts running, the viewport `viewport` wide. */
async function opened({ viewport = VIEWPORT } = {}) {
  const view = forecast(await (await entered('100', ['4', '8'])).milestoneForecastView())
  window = new Window({
    url: 'http://forecaster.test/',
    width: VIEWPORT,
    height: 800,
    settings: { enableJavaScriptEvaluation: true, suppressInsecureJavaScriptEnvironmentWarning: true },
  })
  watch = watchPage()
  watch.hear(window)
  window.document.write(renderMilestoneForecastScreen({ ...view, cost: COSTED }, { agentSetups: true }))
  await window.happyDOM.waitUntilComplete()
  const document = window.document
  Object.defineProperty(document.documentElement, 'clientWidth', { value: viewport })
  placed(document.querySelector('[data-tooltip-bound]'), SIDE_RIGHT - 310, SIDE_RIGHT)
  return document
}

/** Gives `element` a box from `left` to `right`, as a browser would lay it out. */
function placed(element: Element | null, left: number, right: number): void {
  if (!element) throw new Error('Expected an element to place')
  element.getBoundingClientRect = () => ({ left, right, top: 0, bottom: 20, x: left, y: 0, width: right - left, height: 20 }) as never
}

/** The legend's trigger for `kind`, placed from `left`, its tooltip `width` wide. */
function legendItem(document: Window['document'], kind: string, left: number, width: number): Element {
  const tooltip = document.getElementById(`cost-kind-${kind}`)
  const trigger = tooltip?.parentElement
  if (!tooltip || !trigger) throw new Error(`Expected ${kind}'s legend item`)
  placed(trigger, left, left + 60)
  Object.defineProperty(tooltip, 'offsetWidth', { value: width })
  return trigger
}

describe('a tooltip in the side column', () => {
  test('that fits, left-aligned to its trigger, stays left-aligned', async () => {
    const document = await opened()
    const item = legendItem(document, 'input', SIDE_RIGHT - 310, 256)

    item.dispatchEvent(new window!.MouseEvent('mouseover', { bubbles: true }))

    expect(item.classList.contains('tooltip-end')).toBe(false)
  })

  test('that would cross the side column’s edge aligns to its trigger’s right edge, on hover and on focus', async () => {
    const document = await opened()
    const hovered = legendItem(document, 'output', SIDE_RIGHT - 200, 256)
    const focused = legendItem(document, 'cacheRead', SIDE_RIGHT - 120, 256)

    hovered.dispatchEvent(new window!.MouseEvent('mouseover', { bubbles: true }))
    ;(focused as unknown as { focus(): void }).focus()

    expect([hovered.classList.contains('tooltip-end'), focused.classList.contains('tooltip-end')]).toEqual([true, true])
  })

  test('is placed again each time it shows, so one that fits now is left-aligned again', async () => {
    const document = await opened()
    const item = legendItem(document, 'output', SIDE_RIGHT - 200, 256)
    item.dispatchEvent(new window!.MouseEvent('mouseover', { bubbles: true }))
    placed(item, SIDE_RIGHT - 310, SIDE_RIGHT - 250)

    item.dispatchEvent(new window!.MouseEvent('mouseover', { bubbles: true }))

    expect(item.classList.contains('tooltip-end')).toBe(false)
  })

  test('that would cross the viewport’s edge, in a viewport narrower than the page, aligns to its trigger’s right edge', async () => {
    const document = await opened({ viewport: SIDE_RIGHT - 100 })
    const item = legendItem(document, 'input', SIDE_RIGHT - 310, 256)

    item.dispatchEvent(new window!.MouseEvent('mouseover', { bubbles: true }))

    expect(item.classList.contains('tooltip-end')).toBe(true)
  })

  test('a bar segment’s tooltip is placed on hover as the legend’s are', async () => {
    const document = await opened()
    const segment = document.getElementById('cost-segment-cacheRead')?.parentElement
    placed(segment ?? null, SIDE_RIGHT - 155, SIDE_RIGHT)
    Object.defineProperty(document.getElementById('cost-segment-cacheRead'), 'offsetWidth', { value: 256 })

    segment?.dispatchEvent(new window!.MouseEvent('mouseover', { bubbles: true }))

    expect(segment?.classList.contains('tooltip-end')).toBe(true)
  })
})

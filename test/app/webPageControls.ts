import { Element, HTMLInputElement } from 'happy-dom'
import type { WebPage } from './webPage.js'

// What the web build's page tests do to its page (webMain.test.ts, webMain.reading.test.ts): find a part or a field, and click.

/** The element `selector` finds, which must be there. */
export const at = (page: WebPage, selector: string): Element => page.find(selector, Element)

/** The field named `name` of the Inputs screen's form posting to `form`. */
export const field = (page: WebPage, form: string, name: string): HTMLInputElement => page.find(`form[action^="${form}"] [name="${name}"]`, HTMLInputElement)

/** Clicks `element` with the left button, and `modifiers` held; whether the page let the browser follow it. */
export function click(
  page: WebPage,
  element: Element,
  modifiers: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; altKey?: boolean; button?: number } = {},
): boolean {
  return element.dispatchEvent(new page.window.MouseEvent('click', { bubbles: true, cancelable: true, ...modifiers }))
}

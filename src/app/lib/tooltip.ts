import { escapeHtml } from '../html.js'

// The app's one tooltip (#487): a note the page draws, in any browser, over the thing it says more of, its trigger.
// The trigger carries the class `has-tooltip` and holds the tooltip as a child, so the tooltip shows on hovering it;
// a trigger the keyboard can reach also takes `describedBy`, so it shows on focus too, a tap on a touch screen
// focusing it, and is the trigger's accessible description. How it looks and where it sits are in
// docs/design/frontend-essentials.md, under Tooltips; its style is tooltipStyle.ts's, part of every page's stylesheet.

/** A tooltip saying `text`, its `id` unique on the page: a child of its trigger, an element of class `has-tooltip`. */
export const tooltip = (id: string, text: string): string => `<span class="tooltip" role="tooltip" id="${id}">${escapeHtml(text)}</span>`

/** A focusable trigger's attributes: the keyboard reaches it, and its tooltip, `id`, describes it. */
export const describedBy = (id: string): string => `tabindex="0" aria-describedby="${id}"`

/**
 * Before a tooltip shows, as its trigger is hovered or focused: aligns it to the trigger's right edge (`tooltip-end`) where,
 * left-aligned, it would cross the viewport's right edge, or its trigger's bound's: the nearest element marked
 * `data-tooltip-bound`, such as a side column. It listens on the body, which the web build replaces with each page.
 */
export const TOOLTIP_SCRIPT = `
(() => {
  const place = ({ target }) => {
    const trigger = target instanceof Element ? target.closest('.has-tooltip') : null
    const tip = trigger && trigger.querySelector(':scope > .tooltip')
    if (!tip) return
    trigger.classList.remove('tooltip-end')
    const bound = trigger.closest('[data-tooltip-bound]')
    const right = Math.min(document.documentElement.clientWidth, bound ? bound.getBoundingClientRect().right : Infinity)
    if (trigger.getBoundingClientRect().left + tip.offsetWidth > right) trigger.classList.add('tooltip-end')
  }
  document.body.addEventListener('mouseover', place)
  document.body.addEventListener('focusin', place)
})()
`

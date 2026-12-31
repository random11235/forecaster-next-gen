// What a page carries for the app's one tooltip (tooltip.ts): its style, part of every page's stylesheet (`html.ts`),
// and its script, which a screen that draws tooltips runs with its own.

/**
 * Hidden until its trigger is hovered or focused: `:focus-visible` for the keyboard, and `:focus` for a tap, which
 * browsers don't mark focus-visible; a tap elsewhere takes the focus, so hides it. Above its trigger, left-aligned to
 * it, unless the script finds it would cross its bound, when `tooltip-end` aligns it to the trigger's right edge.
 * `visibility`, not `display`, hides it, so the script can measure it before it shows.
 */
export const TOOLTIP_STYLE = `
    .has-tooltip { position: relative; }
    .has-tooltip > .tooltip {
      position: absolute; left: 0; bottom: calc(100% + 6px); z-index: 10; visibility: hidden; pointer-events: none;
      width: max-content; max-width: 16rem; padding: 6px 8px; border-radius: 4px; box-shadow: 0 2px 8px rgb(28 27 24 / 0.18);
      background: var(--ink); color: var(--page); font-size: 12px; font-weight: 400; line-height: 1.4;
      text-align: left; text-decoration: none; text-transform: none; letter-spacing: normal; white-space: normal; cursor: default;
    }
    .has-tooltip.tooltip-end > .tooltip { left: auto; right: 0; }
    .has-tooltip:hover > .tooltip, .has-tooltip:focus-visible > .tooltip, .has-tooltip:focus > .tooltip { visibility: visible; }
`

/**
 * Before a tooltip shows, as its trigger is hovered or focused: aligns it to the trigger's right edge (`tooltip-end`) where,
 * left-aligned, it would cross the viewport's right edge, or its trigger's bound's: the nearest element marked
 * `data-tooltip-bound`, such as the Cost section. It listens on the body, which the web build replaces with each page.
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

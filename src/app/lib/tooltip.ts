import { escapeHtml } from '../html.js'

// The app's one tooltip (#487): a note the page draws, in any browser, over the thing it says more of, its trigger.
// The trigger carries the class `has-tooltip` and holds the tooltip as a child, so the tooltip shows on hovering it;
// a trigger the keyboard can reach also takes `focusableTrigger`, so it shows on focus too, a tap on a touch screen
// focusing it, and is the trigger's accessible description. How it looks and where it sits are in
// docs/design/frontend-essentials.md, under Tooltips; its style and
// script are tooltipShell.ts's: the style on every page, the script on each screen that draws tooltips.

/** A tooltip saying `text`, its `id` unique on the page: a child of its trigger, an element of class `has-tooltip`. */
export const tooltip = (id: string, text: string): string => `<span class="tooltip" role="tooltip" id="${id}">${escapeHtml(text)}</span>`

/** A focusable trigger's attributes: the keyboard reaches it, and its tooltip, `id`, describes it. */
export const focusableTrigger = (id: string): string => `tabindex="0" aria-describedby="${id}"`

# Front-end design: essentials

Design date: 2026-10-14. Updated 2026-10-18 with the design grill decisions (Q1–Q31). Status: agreed in planning; not built.

**The MVP overrides the [screens](frontend-essentials-screens.md).** The MVP has the same two screens, cut down: the Milestone forecast shows the milestone's finish dates at 50/70/85/95% from its start date, the pace in use (its range, or its typed counts), a graph of when the simulations (trials) finish by period of the team's cadence with those dates marked (reversing the histogram's removal below) and the warnings on what was typed; Inputs takes the milestone's name, start date and tickets remaining, the cadence, the pace (a range or typed counts, and which the forecast uses), the milestone's ambiguity level, and the editable ambiguity ranges. The epic table, commits, measured pace, the growth sample count, workflow settings and team changes follow it.

**Capacity** sits on the Milestone forecast, beside the forecast it changes:

- **The capacity section** is folded under Pace in the sidebar, its summary line saying "none, every week usual" or how many entries there are. Open, it says "100% = the team's usual week, as in the pace", lists the team's entries earliest first (each with Remove, and a warning above 150%), takes another as one sentence ("The team is at 50% from 21 Dec to 1 Jan, or onward, for leave") and states the assumptions: pace scales in proportion, weekends don't count, overlapping entries multiply, past counts aren't adjusted. A refused sentence reopens it with the reason, keeping what was typed.
- **The comparison table.** With capacity in use, "When it could finish" gives the 50%, 85% and 95% dates with capacity and at usual capacity, and the shift between them; a quiet line under the headline says how far capacity moves the 85% date.
- **The chart's shading.** The finish graph, headed "Week by week" ("Sprint by sprint" at another cadence), shades each period whose capacity isn't 100% and labels it with its percentage, rounded; its hover text adds "At 80% capacity." and its caption explains the shading. Each bar's capacity is its period's average over the working days, as the forecast uses it.

**The pace pattern** sits under the Pace bars in the sidebar, as one folded line naming the pattern with the team's numbers ("Stepped up · about 4 a week, then 8 since 12 Oct"). Open, it says what the pattern means and what to do; when it offers an action (Start from 12 Oct, or Leave out 12 Oct), it gives the 85% date now and with the action, from the same seed, and the action's button. Too few periods to read, the line alone says so, faintly ("No pattern yet · 5 weeks is too few to tell"). An applied action is said under the line with Undo ("Counting pace from 12 Oct, after it stepped up. Undo"), and no other action is offered while it is. An action is offered even when it would leave fewer counts than the forecast needs: applied, the screen shows the too-few-counts problem to fix, with the applied action and Undo under it.

This is the minimal front-end for the Forecaster, reduced from a first prototype after review. It follows the architecture in [`../research/EM_usecase-arch.excalidraw`](../research/EM_usecase-arch.excalidraw) and the method recommended in [`../research/forecasting-approaches.md`](../research/forecasting-approaches.md). The engine is described in [`engine.md`](engine.md), and the rest of the system in [`architecture.md`](architecture.md).

v1's scope (single team, local, SQLite) is in the architecture's [v1 assumptions](architecture.md#v1-assumptions). The app is started with one command and opened in the browser. The first usable version runs on canned data, before any connector exists.

Thresholds and default ranges in these files (growth samples, pace weeks, stale weeks, finished milestones, ambiguity ranges) are set in the forecast model's [settings](forecast-model.md#layer-3-settings); this doc names them rather than repeating the numbers.

## Tooltips

The app has one tooltip, drawn by the page so it shows in any browser (#487): `tooltip(id, text)` and `focusableTrigger(id)` in `src/app/lib/tooltip.ts`, its style and script in `tooltipShell.ts`: the style is part of every page's stylesheet, and a screen that draws tooltips runs the script with its own. A note that says more of something on the screen uses it, never a native `title`, which some browsers and embedded panes never draw, Safari draws only in the active window, and the keyboard and touch screens can't reach. The Agent setup section's split by token kind uses it, and so does a metered setup's spent so far (#510); the other `title` hovers (pace bars, the candidates' sparkline, step pace, the unread dot, the finish graph's capacity) move onto it, each in a ticket of its own.

- **Its trigger** holds it as a child and carries the class `has-tooltip`; each tooltip's `id` is unique on the page. It shows on hovering the trigger. A trigger the keyboard reaches takes `focusableTrigger(id)`, `tabindex="0"` and `aria-describedby`, so the tooltip, `role="tooltip"`, is its accessible description and leaves its name as it is, and shows on focus too; on a touch screen a tap focuses it, so shows it, and a tap elsewhere hides it. There is no toggle. A trigger inside an image (`role="img"`), such as the split's bar segments, is for the mouse alone: the image's label, and a legend of focusable triggers beside it, carry the same for the keyboard and a screen reader.
- **How it looks**: plain, in the palette ([redesign 1b](redesign-1b/README.md)): `--page` on `--ink`, 12px, a soft shadow, no arrow, at most 16rem wide so its text wraps.
- **Where it sits**: above its trigger, left-aligned to it. Where it would cross the viewport's right edge, or its trigger's bound's (the nearest element marked `data-tooltip-bound`, such as the side column's section), the tooltip's script (`TOOLTIP_SCRIPT`, which the screen runs) aligns it to the trigger's right edge instead, measuring it each time it shows.
- **Not clipped**: no box between the tooltip and the page clips its overflow; the split's bar rounds its end segments' corners instead of clipping them.

## Contents

- [Principles, Decisions](frontend-essentials-decisions.md): the principles every screen follows, and the decisions behind them.
- [Screens](frontend-essentials-screens.md): what each screen shows and why.
- [The Inputs screen's setup steps](frontend-essentials-setup-steps.md): connecting, the query steps and Check, in the local server build.
- [Removed from the first prototype, Architecture changes, Open questions](frontend-essentials-history.md): what the first prototype had that was removed, the architecture changes the design asked for, and its open questions.

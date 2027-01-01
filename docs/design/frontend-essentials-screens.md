# Front-end design: screens

Part of the front-end design; see [`frontend-essentials.md`](frontend-essentials.md), its index.

## Screens

### 1. Milestone forecast (EM home)

Architecture: `displayDashboard`, `latestForecast`, `update` (forces cache refresh).

```
Checkout v2 · committed 18 Dec                 Jira data as of 13 Oct 07:10 [Refresh]
─────────────────────────────────────────────────────────────────────────────
 Gap to committed date
   67% chance by 18 Dec · 85% confident by 1 Jan (14 days after committed)

 How the gap has moved (one point per weekly forecast)
   Chance by 18 Dec   82% ─ 80% ─ 74% ─ 67%
   85% confident by   12 Dec · 15 Dec · 25 Dec · 1 Jan
                      15 Sep   22 Sep   6 Oct    13 Oct

 Pace: manual range 6–10 per week (measured pace available in 3 weeks)
 Pace counts comparable work's finished tickets
 ⚠ Refunds is in progress but isn't committed
─────────────────────────────────────────────────────────────────────────────
 Epics in this milestone   Items now   Ambiguity   Pace (4 wk)   Status
 Card vaulting              6          Low         2.0 / wk      Committed
 Refunds                   14          Medium      1.5 / wk      Not committed: wide range
 Receipts redesign          3          High        —             Blocked
```

Per-epic pace is information only and never feeds the forecast.

### 2. Inputs

Architecture: split rate estimator, `splitRatesSet/Get`, `settingsSet/Get`, `milestonesSet/Get`.

Each input saves as the EM changes it, with no save buttons: a small inline script posts the changed form, swaps in the screen's sections from the reply and says "Saved" in the section; a refusal shows its reason in its own section, keeping what was typed. Without the script the buttons show and each form posts as before. Typed counts are edited as one list.

Each section that saves as it changes has **one message place** (#646), under its hint in the label column: "Saved", "Not saved" (the Forecaster not answering) and a refusal's reason, for any of the section's forms, all show there, and nowhere else in the section. Its space is kept while it is empty, three lines of the 200 px column, which holds the longest reason (a growth range's) at both 1280 and 800 px wide, so a message appearing or going moves nothing ([principle 5](frontend-essentials-decisions.md)); the note on the section saved last goes as another saves, and its section keeps its height. It is a status region (`role="status"`), there before it has anything to say: a section swapped in keeps the place it replaces, which takes the reply's message, so a screen reader announces each message once, and the same message again (a second save) is cleared and said a moment later, so it is heard again. A refusal waits for its group of fields, the form refused, such as Pace's Low and High or a new milestone's name, start date and tickets remaining (#647): each field still saves as it changes, but a refusal answered while the focus is still in that form is held, and shows only if the form is still refused when the focus leaves it, so filling in Low and then High shows no reason between them, and leaving the range with only one filled in shows why. A refusal answered after the focus has left shows at once. The reason goes once the form saves ("Saved" takes its place); a save of another field meanwhile keeps it, and what was typed in the refused form. Back in the form, the reason stays, changing only if a new refusal gives another. A reason shown is the refused fields' description (`aria-describedby`, with `aria-invalid`), so a screen reader says it on going back to them; without the script the page shows the reason but doesn't tie it to the fields. A control clicked on the way out of the group stays where it was, as the reason shows in the kept place, so the click lands on it. Beside the range, its notes ("Enter a pace range.") keep one line's space while the range is the pace in use, so the note coming as the milestone is entered, and going as the range is, moves nothing. Without the script, a refused form's page shows the reason in the same place, and the section's label column stays in view as the page lands on the refused form, which may be far down Pace. The Agent setups screen's sections, saved by the same script, have the place too, for "Saved" and "Not saved"; their refusals still show at the top of their form.

The **Pace** section draws only the pace the forecast uses (#709): under the radios choosing it ("Pace the forecast uses"), the tracker's weeks, the range, or the typed counts with their Add count and Remove last row, and none of the others, which take no space. This replaces greying out (#429) and locking (#432) the paces not in use. Choosing another pace with the radios draws its fields in place of the old one's, so the section's height changes once, because the EM acted. A hidden pace's values are kept, not cleared, so switching back shows them as they were. A pace not in use that holds a refusal is still drawn, in full and unlocked, beside the one in use, so what was typed can be put right. Typing into the tracker's Show weeks blocks still switches pace to typed counts, which are then drawn in their place.

The Connect step, first in the local server build, is the exception: it posts only when its Connect (or Change connection) button is pressed. Its check asks the tracker, so a save as each field changes would send a half-typed repo or token to it, and refuse each keystroke as not found; and the token, never put back into the page, can't be kept between saves.

The setup steps and the query steps, in the local server build, are in [`frontend-essentials-setup-steps.md`](frontend-essentials-setup-steps.md).

| Section    | Shows                                                                                                                                   | Source                       |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| Milestones | Name, committed date, epics in rank order; commit / uncommit each epic; ambiguity per epic                                              | EM                           |
| Pace       | Manual low–high range per week; suggested range and its basis; measured pace and weeks of data once available, with the offer to switch | EM; measured as a suggestion |
| Growth     | Ambiguity ranges (editable); the number of growth samples; the suggested medium range once enough exist (decision 5)                    | EM; measured as a suggestion |
| Team       | Date of the last team change                                                                                                            | EM                           |
| Settings   | Ticketing board; which statuses mean not started / started / done / cancelled; optional commit label                                    | EM                           |
| Capacity   | Absences as a share of capacity per week (hidden until decision 8's step ships)                                                         | EM                           |

All figures above are sample data.

---
status: accepted
---

# A cadence change clears typed counts

Typed counts are the tickets the team finished in each of its past periods, so they only mean something at the cadence they were typed at. When the milestone's cadence changes, they are cleared and the Inputs screen says so; the EM types them again for the new periods, or follows the tracker, whose pace is recounted at the new cadence from its reads. We chose this because the numbers kept under a new cadence are false, and a forecast drawn from them gives no sign of it: a team's weekly counts read as per 3 days triple its pace.

## Considered Options

- **Keep them, with a warning** (#115): the milestone kept the cadence they were typed at beside its own and warned that they might not line up. Removed in #409: two cadences made it hard to tell which numbers were in which period, and the forecast used the counts anyway.
- **Keep them, unchanged** (after #409): the counts were silently read in the new periods.
- **Rescale them** to the new period length. Not chosen: it invents counts for periods nobody counted, and hides the quiet and busy ones the pace pattern reads.
- **Keep them per cadence**, paused until the cadence returns. Not chosen: a milestone has one cadence, and counts the forecast can't use would only be clutter.

## Consequences

- Clearing is one-way for the EM's data: a cadence changed back doesn't bring the counts back.
- Typed counts saved before this decision, at a cadence since changed, are still in storage; clearing them on upgrade needs a migration, which can't tell when they were typed.

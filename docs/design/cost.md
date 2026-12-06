# Cost forecasting

**Not built yet: spec [Cost forecasting](https://github.com/random11235/forecaster-next-gen/issues/451).** This is the design the spec builds; each part says what it follows. The terms are in the [glossary](../../GLOSSARY.md#costing-a-milestone), and the engine's `cost` fields in [`engine.md`](engine.md#engine-contract).

## The engine

**Not built yet: spec [Cost forecasting](https://github.com/random11235/forecaster-next-gen/issues/451).** The rules come from [How does a trial draw cost?](https://github.com/random11235/forecaster-next-gen/issues/439) and [How is a subscription costed?](https://github.com/random11235/forecaster-next-gen/issues/440). A case with no `cost` is today's, hash and results, as with capacity, so `engineVersion` doesn't change. Only 'when' draws cost; a 'howMany' case with `cost` is refused.

- **One usage draw per trial.** Usage per ticket is the milestone's average, so each trial draws it once, not per ticket. A typed range is drawn uniformly, by one `u` shared across the four token kinds and across every setup with typed ranges. Sharing `u` assumes the kinds move together exactly: an approximation, kept because it is simple and makes setups' differences show the setups. Measured tickets are drawn by a Bayesian bootstrap of their average: fresh Dirichlet weights over the setup's tickets each trial, a ticket's four kinds kept together.
- **Its own stream.** Cost draws from a random stream seeded apart from the date's, so adding, removing or changing a setup moves no date for the same seed. Every setup in a trial uses that trial's draws.
- **Metered** = the trial's grown remaining work (fractions kept) × drawn usage per kind × price per kind, summed over the kinds. Counted in every trial, those beyond the horizon too, since their work is known. Capacity doesn't change it.
- **Subscription** = seats × fee × months from the start date to the end of the period the trial finishes in, a month being 365.25 / 12 days, part months by their days. A trial beyond the horizon is costed to the horizon's end, marked `atLeast`.
- **Read at its own percentile.** Each percentile's cost is the cost's own percentile across trials, never the cost of the trials finishing on that percentile's date.
- **Breakdown.** `kindShares` is each kind's share of a trial's metered cost, averaged across trials. `perTicket` is a typed range's low and high, priced; for measured usage, the 5th to 95th percentile of the trials' drawn averages, priced.
- **Spent so far** = `unmeasuredFinished` × the trial's cost per ticket (cost ÷ grown remaining work), metered only, read at each percentile. Measured finished tickets are priced by `forecast/` from their records.
- **Limits.** At most 20 setups and 20 measured tickets each; usage, prices, seats and fees finite and 0 or more; refused otherwise.

## The forecast

_Not built yet: spec [Cost forecasting](https://github.com/random11235/forecaster-next-gen/issues/451)._ The team lists its agent setups (see **Agent setup** in the [glossary](../../GLOSSARY.md)), each a harness, a model and an effort level with a pricing plan and usage per ticket, and picks one, or none, as the costed setup. With one, `milestoneForecastView` adds `cost` to the case for every setup that can be costed (metered with four prices and usage; subscription with seats and fee), and the engine draws it in the same trials as the date ([the engine](#the-engine)). Runs the view only compares with (capacity's, each entry's effect) carry no cost.

- **Prices** belong to the model, picked from models.dev's catalogue, and are fetched through a price source given to `openForecasting`: when a view is built and the last attempt is more than `priceFetchHours` old (without waiting), and on "Fetch prices again". Only the models the team's metered setups use are saved; the catalogue is kept in memory only. A fetched price is stale `priceStaleDays` after its last successful fetch; a typed one outlasts every fetch and is never stale.
- **Usage per ticket** is typed (four ranges) or measured, its source chosen like pace's. Measured usage is the `measuredUsage.tickets` most recently finished tickets whose usage records match the setup's harness, model and effort exactly, offered once `measuredUsage.offeredFrom` are measured. Below that with Measured chosen, the typed ranges are used, saying so.
- **Spent so far** is shown only with a connected milestone for a metered setup: measured finished tickets priced from their records at today's prices, plus the engine's estimate for the rest. For a subscription it is seats × fee × the months from the start date to today.
- In US dollars only for now.

## Screens

### Cost on the Milestone forecast

_Not built yet: spec [Cost forecasting](https://github.com/random11235/forecaster-next-gen/issues/451), from the variant B prototype ([Cost on the Milestone forecast screen](https://github.com/random11235/forecaster-next-gen/issues/442))._ With a costed setup, the headline gives the date and the cost as one answer, "Starting 7 Dec 2026: 85% confident of finishing by 22 Mar 2027, for no more than $584", and the lede names the setup and its plan, "AI spend only. In US dollars." Each date row adds "and bills no more than $X" ("more than $X" for a subscription beyond the horizon). A side-column section, **Agent setup**, with Change linking to the Agent setups screen, holds the split by token kind (or the subscription's seats, fee and months to the 85% finish), the cost per ticket ("$X a ticket, typically; low–high"), spent so far (estimated), each other setup's difference at 85% with its plan label, or what it needs, and where prices come from. Stale or delisted prices show in Warnings. With no costed setup, the screen is as above.

### Agent setups

_Not built yet: spec [Cost forecasting](https://github.com/random11235/forecaster-next-gen/issues/451), from the variant B prototype ([Where are agent setups and usage entered?](https://github.com/random11235/forecaster-next-gen/issues/450))._ A screen of its own in the sidebar, between Inputs and How it works. The team's setups are listed on the left, each as harness · model · effort with its plan and usage source, the costed one badged, with Add a setup. The picked setup's form is on the right, in numbered sections saving as they change, as Inputs does:

- **01 Harness and model**: the model picked from models.dev's catalogue, or added by name.
- **02 Pricing plan**: metered, or subscription with seats, fee per seat a month and its as-of date.
- **03 Usage per ticket**: Typed or Measured, with the four ranges, the measured figures and their count, the reads-differently chip, and a link to the Recording usage page.
- **04 Prices**: metered only, read-only behind "Override prices", models.dev's beside the typed.

"Cost the forecast with this setup" and Remove sit at the form's foot. Above the list: when prices were last fetched, "Fetch prices again", when records were last read, "Read records again", and notes on records that match no setup or couldn't be read. Inputs keeps only what drives the date.

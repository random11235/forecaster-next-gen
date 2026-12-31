# Cost forecasting

**Being built: spec [Cost forecasting](https://github.com/random11235/forecaster-next-gen/issues/451).** The module's frame is built (#453): the port with `agentSetupsView`, `openCosting`, the models.dev source, the wiring in both builds, leaving cost out, and its dependency rules. So are agent setups with typed usage and typed prices (#455): the port's `agentSetupsView(context, opening?)` and `submit(context, edit)`, the Agent setups screen's list and its form's four sections, and the cost store (`CostStorage`, migration step 23). So is costing the forecast with a metered setup (#456): the costed setup, the port's `costForecast` and `rerunCost`, the draws over typed ranges, the forecast's headline, date rows and Agent setup section, the ledger's `costLog`, and How it works' section on cost. So is comparing every other setup with the costed one at 85% (#457), and subscription plans with their spent so far (#458). So are prices following models.dev (#459): the model picker, fetching, stale, typed and delisted prices, and their warnings on the forecast. So are the usage record's format, the recorder script and the Recording usage page (#460), and reading records from GitHub, with the notes on them on Agent setups (#461), and from Jira (#462). So is measured usage per ticket (#463), and a metered setup's spent so far, with the milestone query's read reaching back to the start date (#464). The rest is not built yet. This is the design of `cost/`, the module the spec adds, and the screens it gives. The terms are in the [glossary](../../GLOSSARY.md#costing-a-milestone). How `cost/` is tested, Seam D, is in [`architecture-test-seams-cost.md`](architecture-test-seams-cost.md).

Recording usage from Claude Code, the next spec ([#489](https://github.com/random11235/forecaster-next-gen/issues/489)), is built for teams on GitHub: the module `recording/`, in [`cost-usage-records-recording.md`](cost-usage-records-recording.md). Recording for teams on Jira is not in this release ([T6](usage-accuracy-recording.md#t6-jira-branches-record-with-no-ticket)).

## Contents

- [A module of its own](cost-module.md): what `cost/` owns, its port and its wiring.
- [Drawing cost](cost-drawing.md): how each trial draws a cost, and spent so far.
- [Setups, prices and measured usage](cost-setups.md): agent setups, prices from models.dev, and measured usage per ticket.
- [Usage records](cost-usage-records.md): the usage record, the recorder, and reading records from the tracker.
- [Screens](cost-screens.md): the cost on the Milestone forecast and Agent setups; [Recording usage](cost-screens-recording-usage.md).
- [Usage accuracy](usage-accuracy.md): a register of the known ways recorded usage, and the cost from it, can be wrong or incomplete.

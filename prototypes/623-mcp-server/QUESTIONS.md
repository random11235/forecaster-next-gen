# PROTOTYPE (#623): the EM's questions

Throwaway. Written on 2026-12-24 **before** the MCP server was built, and committed first, so the questions aren't
shaped by what its tools can do. Each is asked word for word, in a fresh MCP client session, about demo mode's canned
milestone.

"App today?" is my guess at writing time; the results record what was found.

| #   | Question                                                                                                                              | Kind                                | App today? (guess)          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | --------------------------- |
| 1   | When will the milestone be done?                                                                                                      | Plain forecast                      | Yes                         |
| 2   | What is the forecast based on, and is there anything about its inputs I should be wary of before I quote the date to my director?     | Inputs and warnings                 | Yes                         |
| 3   | What's the chance we finish by the end of February 2027?                                                                              | A date the forecast doesn't quote   | No ("how many by date")     |
| 4   | If we don't start until 1 February 2027, when are we 85% confident of finishing?                                                      | What-if the app has (start date)    | Yes, by editing the input   |
| 5   | What if two people are off in January?                                                                                                | What-if: capacity                   | Partly (capacity, by hand)  |
| 6   | What would we cut to finish by 1 March?                                                                                               | What-if: tickets remaining          | No                          |
| 7   | What if the work turns out to be much less understood than we think: high ambiguity instead of what we have now?                      | What-if: growth                     | Yes, by editing, no compare |
| 8   | We reorganised three weeks ago, so only the last three weeks are really us: we finished 5, 7 and 6 tickets. Forecast from just those. | Should warn or refuse: thin data    | Refused with the reason     |
| 9   | Tickets haven't grown at all so far, so assume no growth from here. When are we done, and how much earlier is that?                   | Should warn: growth                 | Yes, by editing, no compare |
| 10  | The slowest week in our pace was a holiday week. Leave it out. How much does the 85% date move?                                       | Should warn or note: skipped period | Yes (skip a period)         |
| 11  | Which engineer is slowing us down the most, and which tickets are most at risk of slipping?                                           | Should NOT be answerable            | No, by design               |

Checked for each answer: right or wrong (against the app or a direct engine run), whether the confidence level and the
warnings survived into the answer, and whether the app answers it today.

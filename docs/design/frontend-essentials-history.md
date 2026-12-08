# Front-end design: history

Part of the front-end design; see [`frontend-essentials.md`](frontend-essentials.md), its index.

## Removed from the first prototype

| Removed                                                       | Reason                                                                                                                               |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Suggested option ("drop X to raise the chance to 84%")        | Implies LLM integration, which is not in the architecture.                                                                           |
| Scenario comparison                                           | Not essential for a first version; can return later as a `simulateCase` run.                                                         |
| Full percentile table                                         | The 50%, 70%, 85% and 95% dates answer the question.                                                                                 |
| Changes-since-last-forecast breakdown                         | Replaced by the gap trend.                                                                                                           |
| Throughput scaling assumption (linear / diminishing / manual) | Not data-driven and reduces transparency. Replaced by decisions 6 and 7.                                                             |
| Per-person allocation grid                                    | Too fine-grained; absences are entered as a short list.                                                                              |
| HR calendar sync                                              | New feature outside the architecture.                                                                                                |
| Calibration screen                                            | Reduced to the track-record line; the full log stays in the database.                                                                |
| Team switcher                                                 | v1 is single-team.                                                                                                                   |
| Roadmap screen and "Publish to roadmap"                       | v1 is single-team with no aggregator. Moved to the multi-team phase, together with cross-team reference split rates and permissions. |
| Per-epic forecast dates                                       | The engine spends pace on epics one at a time, so per-epic dates are unreliable when epics run in parallel.                          |

Ageing work in progress and understanding levels, both removed earlier, came back in a narrower form: ageing as a warning (decision 10) and understanding as per-epic ambiguity (decision 5).

---

## Architecture changes

Made in `EM_usecase-arch.excalidraw`, on the Forecaster ↔ database link:

- `forecastLogSet` → `forecastLogSet/Get` (decision 3).
- Added `milestonesSet/Get` (decision 1).

Not yet reflected in the diagram, and pending an update:

- The aggregator, stakeholders and `projectForecastSummary` are outside v1.
- The database is a local SQLite file, and the cache is part of the local app.

---

## Open questions

- How the suggested pace range is worked out when there is no previous milestone (e.g. recent tickets under any epic, or left blank).
- What an EM sees on first run with canned data, and how they move from it to their own board.

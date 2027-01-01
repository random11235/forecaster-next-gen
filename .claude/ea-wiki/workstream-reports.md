# Report one workstream at a time

On 2026-12-24, up to three subagents and a factory build were reporting into one EA thread. Ralph said it was hard to track multiple simultaneous interactions in the thread. He asked, as a question and not a request, whether agents could be spawned that he could query individually. The EA answered that subagents report only to the EA, which can put follow-up questions to a finished agent, and that separate sessions per workstream were the alternative.

Ralph then asked: "report one workstream at a time under a fixed name and clear titling that I can easily locate in the thread."

What the EA adopted that day:

- Each workstream gets a fixed short name in capitals, used unchanged for its whole life. That day's were FACTORY-FIX, PR-662, TRIAGE, MCP-623, SPEC-641 and WIKI.
- Every report is one message about one workstream. It opens with a heading of the name and a status word.
- Results that land together are held and reported one at a time.
- Each message ends with one short list of what is waiting on Ralph.

The EA's interpretation, not something Ralph said: this applies whenever more than one workstream is live, not to a single-task session.

On 2026-12-24 Ralph also noted that posting to Slack or Discord might be an alternative. Nothing was set up that day; the session had no Slack or Discord tool.

A naming lesson from later on 2026-12-24: the EA had named a workstream "TRIAGE", and kept the name while the factory built [#474](https://github.com/random11235/forecaster-next-gen/issues/474). Ralph asked how [#474](https://github.com/random11235/forecaster-next-gen/issues/474) could be dying in triage while it was in progress. What the EA adopted that day: a workstream's name must not be a stage of the process. See [factory-mutation-tickets](factory-mutation-tickets.md).

A lesson of 2026-12-29 about the list that ends each message: the EA listed the wiki's [PR #677](https://github.com/random11235/forecaster-next-gen/pull/677) as waiting on Ralph in three messages after he had merged it, at 05:26 UTC. At 06:35 UTC he wrote "677 is merged". What the EA adopted that day: read a PR's state with `gh` before listing it as waiting on Ralph.

Two additions of 2027-01-01:

- Ralph asked for a title of five words or fewer with every number in a report. See [title-every-number](title-every-number.md).
- He merged [PR #707](https://github.com/random11235/forecaster-next-gen/pull/707) while the list said "Nothing on the layout PR (#707) until the fix is pushed and checked", because an earlier message had called it ready. What the EA adopted: once a PR is reported ready, a later fix goes to a follow-up branch, or the report opens with "do not merge yet". See "A lesson from PR #707's merge" in [retros](retros.md).

Related: [factory-mutation-tickets](factory-mutation-tickets.md), [watching-long-runs](watching-long-runs.md), [title-every-number](title-every-number.md), [retros](retros.md), [index](index.md).

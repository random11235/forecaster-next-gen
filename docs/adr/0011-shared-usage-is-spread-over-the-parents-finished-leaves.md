---
status: accepted
---

# Shared usage is spread over its parent's finished leaves

Under `/implement-spec`, the orchestrator's turns run on the spec's branch (`spec/228`), so they are recorded on the spec's issue, and so are a worktree subagent's turns whose worktree branch names no ticket ([ADR 0009](0009-a-turn-finds-its-ticket-from-what-is-on-disk.md), its Consequences). A spec isn't a leaf, and only leaves count, so measured usage and spent so far never read those records ([#498](https://github.com/random11235/forecaster-next-gen/issues/498)). Building a spec's tickets uses those tokens, so they are part of what its tickets took. We call usage recorded on a ticket that isn't a leaf **shared usage**, and count it as part of the leaves beneath it: each finished leaf takes an even share. We chose this because every token is to be counted once, never twice and never lost, and because a forecast that left orchestration out would under-cost every ticket built the way the measured ones were.

## The rule

No code does this yet. The build implements it and writes it into [`cost-usage-records.md`](../design/cost-usage-records.md) and [`cost-setups.md`](../design/cost-setups.md), with ADRs 0008 to 0010.

- **Shared usage** is every usage record on a parent: a spec, an epic, or any ticket with children, on GitHub its sub-issues, on Jira its child issues. The branch rule doesn't change: a branch naming a spec records on the spec.
- **Deduped first.** All the records read, a parent's and its leaves' alike, go through [ADR 0010](0010-each-response-is-counted-once-whichever-recorder-saw-it.md)'s reading rule and #451's (a run id counted once) before anything is spread. A run posted on both a leaf and its spec is counted once, on the newest ticket it was posted on, as now.
- **Spread evenly, record by record.** A parent's records are divided among its finished leaves, those beneath it through any sub-parents, in the tracker's last read. Each leaf takes a share of each record: the record's tokens of each kind, per model, divided by the number of those leaves, with the record's harness, model and effort. A share is one of that leaf's records from then on: measured usage matches it to agent setups, and spent so far prices it, as it does the leaf's own. A leaf beneath two parents, as through a sub-epic, takes a share of each.
- **Spread again on every read.** The shares follow the read: a spec with three finished tickets gives each a third of its records, and with four a quarter. Its shared usage so far is the cost of building the tickets finished so far, and of starting those still open.
- **No finished leaf yet.** A parent with none holds its records unspread. They count for no setup and aren't in spent so far until a leaf beneath it finishes. Agent setups says how many runs are held this way, beside its count of runs that match no setup.
- **Setups are matched after spreading.** A leaf whose own records and shares span more than one effort or model is measured for no setup, as the map settled for a ticket's own records. An orchestrator run on the same setup as its tickets, as `/implement-spec`'s subagents inherit the session's model and effort, keeps them measured.

| Records                                                             | Counted                                                                          |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Spec 228's orchestrator, 3M tokens; tickets 229–231 finished        | 1M more on each of 229, 230 and 231                                              |
| The same, ticket 232 still open                                     | 232 takes no share until it finishes; then each of the four takes 750k           |
| Spec 228's records, no ticket of it finished yet                    | held; no setup, not in spent so far; Agent setups counts the runs                |
| One run posted on 229 and on 228                                    | once, on the newer ticket; spread only if that is 228                            |
| Orchestrator on Opus · high, tickets on Opus · medium               | 229–231 worked with mixed setups, measured for none                              |
| Epic 300 with sub-epic 310 (leaves 311, 312) and leaf 320, finished | 300's records a third each to 311, 312, 320; 310's records half each to 311, 312 |

## Considered Options

- **Spent so far only**: shared usage priced from its own records and added to the milestone's spent so far, leaving usage per ticket as it is. Not chosen: the forecast of the tickets left would leave orchestration out, so a milestone built under `/implement-spec` would spend more than its forecast every time it's measured.
- **A separate overhead line**, shown beside usage per ticket and drawn as its own cost per ticket. Not chosen: it adds a second uncertain average for every setup and a place on every screen that shows usage per ticket, to say what spreading says already. A team that works without specs would see an empty line.
- **Spread in proportion to each leaf's own tokens**, so a heavy ticket takes more of the orchestration. Not chosen: a leaf whose turns all landed on the spec, as ADR 0009 sends an unnamed worktree's, has none of its own and would take nothing. An orchestrator's turns per ticket don't grow with the ticket's size.
- **Spread over the parent's leaves finished or not.** Not chosen: an open leaf isn't measured, so its share would be lost until it finished, and a share on a leaf that is never finished would never count.
- **Shares matched to setups by the leaf's own records**, a share of another effort or model priced at the leaf's setup. Not chosen: measured usage counts a ticket toward a setup only through the records matching it, and a share is the tokens another setup used.
- **Leaving shared usage uncounted**, as now. Not chosen: the user wants those tokens counted; specs use tokens even though they aren't forecastable tickets.

## Consequences

- The build reads each parent's leaves from the tracker, which it doesn't yet need for records: GitHub's sub-issues, Jira's child issues. A parent whose leaves can't be read holds its records as one with no finished leaf does.
- A share is counted on a leaf with no records of its own, so a ticket built entirely through a spec's session is measured, not unmeasured. Under `/implement-spec` with unnamed worktree branches, every ticket of a spec takes the same usage, its spec's total over its finished tickets: the average is right, and the spread between tickets is lost.
- A spec's usage on its finished tickets falls as more of them finish, so a ticket's measured usage moves between reads while its spec is open. Usage per ticket is an average over at most 20 measured tickets, so the move is small once a spec has several.
- An orchestrator on a different model or effort from its tickets makes them worked with mixed setups, measured for none. A team that runs specs that way gets no measured usage from them.
- A parent with records and no finished leaf leaves those tokens out of spent so far until one finishes. If none ever does, as with a spec abandoned before its first ticket, they are never counted: the cost of building no ticket.
- A leaf beneath a spec that is itself beneath an epic takes a share of both parents' records. Each record is still counted once: its shares sum to it.

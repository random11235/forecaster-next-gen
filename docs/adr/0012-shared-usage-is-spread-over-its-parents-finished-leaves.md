---
status: accepted
---

# Shared usage is spread over its parent's finished leaves

Under `/implement-spec`, the orchestrator's turns run on the spec's branch (`spec/228`), so they are recorded on the spec's issue, and so are a worktree subagent's turns whose worktree branch names no ticket ([ADR 0010](0010-a-turn-finds-its-ticket-from-what-is-on-disk.md), its Consequences). A spec isn't a leaf, and only leaves count, so measured usage and spent so far never read those records ([#498](https://github.com/random11235/forecaster-next-gen/issues/498)). Building a spec's tickets uses those tokens, so they are part of what its tickets took. We call usage recorded on a parent, a ticket with leaves beneath it, **shared usage**, and count it as part of those leaves: each finished leaf takes an even share. We chose this because every token is to be counted once, never twice and never lost, and because a forecast that left a spec's own turns out would under-cost every ticket built the way the measured ones were.

## The rule

Built by spec [#489](https://github.com/random11235/forecaster-next-gen/issues/489), and written into [`cost-usage-records.md`](../design/cost-usage-records.md), [`cost-setups.md`](../design/cost-setups.md) and [`cost-drawing.md`](../design/cost-drawing.md), with ADRs 0009 to 0011.

- **Shared usage** is every usage record on a parent: a spec, an epic, or any ticket with children, on GitHub its sub-issues, on Jira its child issues. Jira's epics are a team's specs there, so the rule isn't GitHub's alone. A parent's records are read whether it is finished or not. The branch rule doesn't change: a branch naming a spec records on the spec.
- **Deduped first.** All the records read, a parent's and its leaves' alike, go through [ADR 0011](0011-each-response-is-counted-once-whichever-recorder-saw-it.md)'s reading rule and #451's (a run id counted once) before anything is spread. A run posted on both a leaf and a parent of it counts on the leaf, whichever was finished last, since the leaf names the work more closely.
- **Spread evenly, record by record.** A parent's records are divided among all its finished leaves, beneath it through any sub-parents, in the tracker's last read, whether or not a leaf has records of its own. Each leaf takes a share of each record: the record's tokens of each kind, per model, divided by the number of those leaves, kept as fractions so the shares sum to the record, with the record's harness, model and effort. A share is one of that leaf's records from then on: measured usage matches it to agent setups, and spent so far prices it, as it does the leaf's own. The run id dedupe is done before spreading, so it doesn't drop a share for sharing its record's run id with the other leaves' shares.
- **Every finished leaf takes a share.** A finished leaf with no records of its own, such as one whose turns all landed on the spec, or one built by hand or closed as a duplicate, takes its share like the rest, and is measured from it. Spent so far then never estimates a ticket whose tokens a sibling's share already holds.
- **Spread again on every read.** The shares follow the read: a spec with three finished tickets gives each a third of its records, and with four a quarter. Until the spec is done, its finished tickets also carry the turns spent starting the ones still open.
- **Unspread.** A parent with no finished leaf yet keeps its records unspread. They count for no setup's usage per ticket. Spent so far still prices them from their own records, at today's prices, split evenly over all the parent's leaves, finished or not, each milestone pricing its own leaves' shares, so they aren't lost while the milestone runs and none counts in two milestones. Agent setups says how many runs are unspread, beside its count of runs that match no setup.
- **Setups are matched after spreading.** The [map](https://github.com/random11235/forecaster-next-gen/issues/493) settled that a ticket whose records span more than one effort or model is measured for no setup, which changes #451's rule and is built with this spec. A share is one of the leaf's records, so it counts in that rule: an orchestrator on another effort or model from its tickets makes them worked with mixed setups.

| Records                                                                                    | Counted                                                                              |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Spec 228's orchestrator, 3M tokens; tickets 229–231 finished, each with records            | 1M more on each of 229, 230 and 231                                                  |
| The same, ticket 232 still open                                                            | 232 takes no share until it finishes; then each of the four takes 750k               |
| The same, 231 closed as a duplicate with no records                                        | 1M more on each of 229 and 230; 1M on 231, its only records                          |
| Every ticket's subagent turns on the spec; 229 also has a hand fix's session on its branch | 1M more on 229; 1M on each of 230 and 231, their only records                        |
| Every ticket's turns on the spec (unnamed worktree branches), 229–231 finished             | 1M on each of 229, 230 and 231, their only records                                   |
| Spec 228's records, no ticket of it finished yet                                           | unspread: no setup; in spent so far from their own records; Agent setups counts them |
| One run posted on 229 and on 228                                                           | once, on 229                                                                         |
| Orchestrator on Opus · high, tickets on Opus · medium                                      | 229–231 worked with mixed setups, measured for none                                  |
| Epic 300 with sub-epic 310 (leaves 311, 312) and leaf 320, all finished, each with records | 300's records a third each to 311, 312, 320; 310's records half each to 311, 312     |

## Considered Options

- **Spent so far only**: shared usage priced from its own records and added to the milestone's spent so far, leaving usage per ticket as it is. Not chosen: the forecast of the tickets left would leave the spec's turns out, so a milestone built under `/implement-spec` would spend more than its forecast every time it's measured. Spent so far does price unspread records this way, until they are spread.
- **A separate overhead line**, shown beside usage per ticket and drawn as its own cost per ticket. Not chosen: it adds a second uncertain average for every setup and a place on every screen that shows usage per ticket, to say what spreading says already. A team that works without specs would see an empty line.
- **Spread in proportion to each leaf's own tokens**, so a heavy ticket takes more. Not chosen: a leaf whose turns all landed on the spec, as ADR 0010 sends an unnamed worktree's, has none of its own and would take nothing. An orchestrator's turns per ticket don't grow with the ticket's size.
- **Spread over the parent's leaves finished or not.** Not chosen: an open leaf isn't measured, so its share would be lost until it finished, and a share on a leaf that is never finished would never count.
- **Spread over the finished leaves with records of their own, or over all of them only where none has any.** Not chosen: under `/implement-spec`, every ticket's subagent turns land on the spec ([ADR 0010](0010-a-turn-finds-its-ticket-from-what-is-on-disk.md)), so a hand fix's session on one ticket's branch would give that ticket the whole spec's usage and leave its siblings unmeasured. Spent so far would then estimate the siblings at the forecast's cost per ticket on top of tokens already counted on the first: counted twice.
- **Shares matched to setups by the leaf's own records**, a share of another effort or model priced at the leaf's setup. Not chosen: measured usage counts a ticket toward a setup only through the records matching it, and a share is the tokens another setup used.
- **Leaving shared usage uncounted**, as now. Not chosen: the user wants those tokens counted; specs use tokens even though they aren't forecastable tickets.

## Consequences

- The build reads each parent's leaves from the tracker, which it doesn't yet need for records: GitHub's sub-issues, Jira's child issues. It reads records on parents that aren't finished too, where today only finished tickets' records are kept. A parent whose leaves can't be read keeps its records unspread.
- Where every ticket's turns landed on the spec, every ticket of it takes the same usage, its spec's total over its finished tickets. The average is right, but the spread between tickets is lost, so the bootstrap's range for usage per ticket is narrower than the tickets' real spread would give.
- While a spec is open, its finished tickets carry the turns spent starting the ones still open, and the open ones are forecast at a cost per ticket that includes a share. Those turns are counted in spent so far and again in the forecast of what's left, until the open tickets finish and the shares move onto them.
- A finished ticket's measured usage moves between reads while its spec is open, as each new finished ticket takes a share from the others. The spec's shares still sum to its records.
- An orchestrator on another effort or model from its tickets makes them worked with mixed setups, measured for none. A team that runs specs that way gets no measured usage from them; spent so far still prices their records.
- A ticket built by hand or closed as a duplicate beneath a spec is measured from its share alone, which pulls its setup's usage per ticket down. Every token is still counted once, in spent so far and in usage per ticket.
- A spec abandoned before its first ticket finishes never spreads: its tokens count in its milestone's spent so far and in no setup's usage per ticket.
- A leaf beneath a spec that is itself beneath an epic takes a share of both parents' records. Each record is still counted once: its shares sum to it.

# Usage accuracy: a register

The known ways Forecaster's recorded token usage, and the cost worked out from it, can be wrong or incomplete. It is a register, not a plan. Nothing in it needs solving now. The owner goes through it from time to time and decides which entries are worth attention.

Every entry is as of **2026-12-21**. Most of the rules it cites are still being built under spec [#489](https://github.com/random11235/forecaster-next-gen/issues/489), on its branch `spec/489`. So links to ADRs 0009 to 0014, the research and the fixtures point at `spec/489` as it stood at `54e40a42`, where their newest text lives. Links to the cost design docs point at `main` as of `8c47d7f7`, unless they say otherwise.

## How to read an entry

Each entry has a short title and an id, such as R1, to refer to it by. Then:

- **Error:** what goes wrong. One or more of: overcount, undercount, wrong model or price, wrong ticket, lost, delayed.
- **When:** what makes it happen.
- **Size:** how likely or how big it is, where a source says. Otherwise "unknown".
- **Today:** what the design does about it, with the issue or commit that says so. Held (kept back and tried again), dropped (left out on purpose), shown (counted on a page), accepted (left as it is), or planned (an open ticket changes it).
- **Source:** where the entry comes from.

An entry goes in only where a source supports it. A guess goes in a source first: an issue, an ADR or the research. Two sizes, in R1 and R3, come from a count of the owner's local transcripts on 2026-12-21, and say so.

## Groups

| Group                                                                  | Ids        | Entries |
| ---------------------------------------------------------------------- | ---------- | ------- |
| [Reading transcripts](usage-accuracy-recording.md#reading-transcripts) | R1 to R10  | 10      |
| [Deciding the ticket](usage-accuracy-recording.md#deciding-the-ticket) | T1 to T8   | 8       |
| [Counting once](usage-accuracy-keeping.md#counting-once)               | C1 to C4   | 4       |
| [Retention and loss](usage-accuracy-keeping.md#retention-and-loss)     | L1 to L5   | 5       |
| [CI](usage-accuracy-keeping.md#ci)                                     | CI1 to CI5 | 5       |
| [Pricing and cost](usage-accuracy-cost.md#pricing-and-cost)            | P1 to P7   | 7       |
| [Export to tickets](usage-accuracy-cost.md#export-to-tickets)          | E1 to E3   | 3       |
| [Other harnesses](usage-accuracy-cost.md#other-harnesses)              | H1 to H2   | 2       |

## Adding an entry

Give it the next id in its group, and the fields above, dated. When a ticket changes an entry, edit its **Today** line with the ticket and the date. Keep a fixed entry, marked fixed with its ticket, so the history stays.

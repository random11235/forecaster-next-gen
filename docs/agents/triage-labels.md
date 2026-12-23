# Triage Labels

The skills speak in terms of five canonical triage roles. In this repo each role's label string is the role name itself:

| Label             | Meaning                                  |
| ----------------- | ---------------------------------------- |
| `needs-triage`    | Maintainer needs to evaluate this issue  |
| `needs-info`      | Waiting on reporter for more information |
| `ready-for-agent` | Fully specified, ready for an AFK agent  |
| `ready-for-human` | Requires human implementation            |
| `wontfix`         | Will not be actioned                     |

The lifecycle labels `in-progress`, `parked` and `epic` aren't triage roles. Their rules live in `issue-tracker.md` (Ticket lifecycle).

## Sizing

Size every issue against one ticket before writing its brief. It is **spec-sized** when it needs a design decision the design docs (`docs/design/README.md`) don't already make, would split into more than one ticket, or changes more than one module (`src/README.md`). Customer Feedback often is: #486 asked for a one-click recorder, which became spec #489. A spec-sized issue gets no agent brief:

- **`/triage` with the maintainer**: after step 3 (Verify), say it's spec-sized and why, with the decision it needs. Once the maintainer agrees, grill it (step 4), then run `/to-spec`, and close the issue as not planned with a comment linking the spec.
- **The factory's triage**, with no maintainer to ask: `ready-for-human`, its comment opening `Spec-sized: run /to-spec`, then a draft Problem Statement and Solution from the user's side (`factory/triageBatch.ts`).

A ticket that must change a file under `.github/` gets `ready-for-human`, in triage and when writing a spec's tickets: the factory doesn't push such a change, so it refuses the build after the agent has done the work ([`factory.md`](factory.md)).

## Feedback goes through triage

An issue the app's Feedback form opens carries `feedback` (the factory config's `FEEDBACK_LABEL`) and `needs-triage`. The factory's gate (`factory/factoryGate.ts`) builds it only once triage's brief is on it, a comment opening with the brief mark that `github-actions[bot]` wrote: labelled or dispatched without one, it builds nothing, and gets a factory comment saying so. To build one as it stands, take `feedback` off, then label it `ready-for-agent`.

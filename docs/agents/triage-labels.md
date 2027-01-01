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
- **The factory's triage**, with no maintainer to ask: `ready-for-human`, its Owner action `Run /to-spec`, with a draft Problem Statement and Solution from the user's side under it (`factory/triageBatch.ts`).

A **small screen change** is not spec-sized for how it looks or works alone: a change to how a screen looks or works that the design docs don't cover, that is a two-way door as the triage prompt defines one (`factory/triageBatch.ts`), stays in one module and fits one ticket. The factory's triage makes it `ready-for-agent` ([#716](https://github.com/random11235/forecaster-next-gen/issues/716)): it answers its own open questions with the most conservative reading of what the reporter asked, lists them in the brief under **Decided by triage** for the owner to overrule in the PR, and has the PR record the new look in the screen's design doc and ship before and after screenshots ([`demos.md`](demos.md)). The owner's own issue that reverses a choice an earlier, closed ticket made, or a look a design doc records, supersedes it, and its brief names what it supersedes; a behaviour a design doc records still stops it. `factory/triageBatch.ts` holds both rules, and the stops that stay.

A ticket that must change a file under `.github/` gets `ready-for-human`, in triage and when writing a spec's tickets: the factory doesn't push such a change, so it refuses the build after the agent has done the work ([`factory.md`](factory.md)). The factory's gate refuses such a ticket labelled `ready-for-agent` anyway, before it is built, when its body or triage's brief names a path under `.github/` ([`factory.md`](factory.md#starting-a-build-by-dispatch)).

A ticket only a mutation run can prove done gets `ready-for-human` too, its Owner action `Build by hand`: its acceptance is a `npm run test:mutation` result, as when it tests what surviving mutants show untested. The factory's sandbox can't finish a mutation run in the build's 70 minutes, so the build runs out of time (#474 was parked twice). `factory/triageBatch.ts` holds the rule for the factory's triage.

## Owner action

A `ready-for-human` issue says first what the owner must do. Its triage comment, from the factory or `/triage`, or the body of an issue an agent raises with that label, opens with this block, before anything else. The factory's plan check refuses a triage comment that doesn't (`factory/triagePlan.ts`).

```markdown
## Owner action

**Action:** <a kind from the table>. <One line: why this can't go ahead without you.>

**Decisions:**

1. <A question a few words answer>? **(a) <option> (recommended)** / (b) <option>
2. <The next one>? (a) <option> / **(b) <option> (recommended)**

**To release:** <the kind's line from the table, word for word>
**If you do nothing:** nothing is built, and this stays `ready-for-human`.
```

- **Action** takes one kind: where several fit, the first in the table.
- **Decisions** holds every question for the owner, and the rest of the comment asks none. Each has two or more options with exactly one marked recommended, so "go with the recommendations" is a complete reply. Where the stop is a risk area (how a forecast is worked out, security, storage, the ledger) or a one-way door, the first decision is whether an agent may build it as briefed. With nothing to decide, write `**Decisions:** none.`

| Kind                  | When                                                                                                                                  | To release                                                                                                                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Run /to-spec`        | It is spec-sized (Sizing)                                                                                                             | run `/to-spec` on this issue in a local session, then close it as not planned with a comment linking the spec.                                                                                                     |
| `Build by hand`       | The factory can't build it: a change under `.github/`, work only a mutation run can prove done, or work needing access an agent lacks | build it in a local session, whose PR closes this issue.                                                                                                                                                           |
| `Confirm a rejection` | Triage would reject it                                                                                                                | close it as not planned to confirm. To overrule, comment what to build, then add `needs-triage`.                                                                                                                   |
| `Confirm a duplicate` | It duplicates an open issue outside the batch                                                                                         | close it as a duplicate of that issue to confirm. To overrule, comment how it differs, then add `needs-triage`.                                                                                                    |
| `Decide`              | Anything else: a risk area, a one-way door, a conflict, unclear intent, a question left open                                          | comment your answers ("go with the recommendations" is enough), then add `ready-for-agent` and take `ready-for-human` off. `feedback` stays if the factory's triage wrote this comment; otherwise take it off too. |

A reply alone releases nothing: the factory starts on a label. The build reads the brief and the owner's comments, so the answers need no re-triage.

A `needs-info` comment closes with these lines, under its template:

```markdown
**To release:** answer in a comment, then someone with the triage role adds `needs-triage` again. A reply alone re-triages nothing.
**If nothing is done:** it waits as `needs-info`.
```

## Feedback goes through triage

An issue the app's Feedback form opens carries `feedback` (the factory config's `FEEDBACK_LABEL`) and `needs-triage`. The factory's gate (`factory/factoryGate.ts`) builds it only once triage's brief is on it, a comment opening with the brief mark that `github-actions[bot]` wrote: labelled or dispatched without one, it builds nothing, and gets a factory comment saying so. To build one as it stands, take `feedback` off, then label it `ready-for-agent`.

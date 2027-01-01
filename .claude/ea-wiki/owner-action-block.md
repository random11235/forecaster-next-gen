# An issue raised for the owner opens with what he must do

A record of what Ralph said on 2027-01-01 about tickets that wait for him, and the rule the EA took from it for the issues it raises. His messages were read in the transcript of the EA's session `7b9b42be-1f82-47d0-8527-2bf634e29b6c` by this page's writer. [retros](retros.md) has the retro behind it, under "The retro of 2027-01-01: issue #709 and the `ready-for-human` pile".

Related: [retros](retros.md), [title-every-number](title-every-number.md), [workstream-reports](workstream-reports.md), [handoff-2027-01-01](handoff-2027-01-01.md), [index](index.md).

## What Ralph said (2027-01-01)

- At 01:14 UTC, running `/retro` on [#709](https://github.com/random11235/forecaster-next-gen/issues/709), a piece of feedback on the Inputs screen that the factory's triage had sent to him: "709 is a straight-forward ticket.  It doesn't need human intervention.  Why is it caught again?  We have too many tickets like this"
- At 01:18 UTC: "often also it is unclear WHAT is required when a ticket is set for human intervention.  The expected action/ decisions should be very clearly articulated and formatted"

## The rule

- An issue an agent raises for the owner, labelled `ready-for-human`, opens with the Owner action block, before anything else.
- The block is defined in `docs/agents/triage-labels.md`, under "Owner action", since [PR #717](https://github.com/random11235/forecaster-next-gen/pull/717) merged at 01:45 UTC on 2027-01-01 (`random11235/forecaster-next-gen@ce4c10f4`). Its shape there:

  ```markdown
  ## Owner action

  **Action:** <a kind from the table>. <One line: why this can't go ahead without you.>

  **Decisions:**

  1. <A question a few words answer>? **(a) <option> (recommended)** / (b) <option>

  **To release:** <the kind's line from the table, word for word>
  **If you do nothing:** nothing is built, and this stays `ready-for-human`.
  ```

- Each decision has exactly one option marked recommended, so that "go with the recommendations" is a complete reply. The doc has the kinds of action and each one's "To release" line.
- That doc binds the factory's triage, `/triage` and "the body of an issue an agent raises with that label". The factory's plan check enforces it for triage comments only; nothing checks an issue the EA raises.

## Why it is the EA's rule too

- By the retro's account, 30 issues were open with `ready-for-human` on 2027-01-01. Of 13 it sampled, the factory's triage had labelled 4. Agents the EA started had labelled 9, under Ralph's account.
- The EA's habit was the cause: it never labels `ready-for-agent` without his say, and had no other label to use for a follow-up. So its follow-ups went onto his pile, most of them saying nowhere what he had to decide.
- The rule for how a follow-up is labelled was not settled on 2027-01-01. Candidate 4 of the retro, agent-raised follow-ups go to triage and not to the owner, was held for him.

## Where it is written down (2027-01-01)

- In `docs/agents/triage-labels.md`, as above. As of `random11235/forecaster-next-gen@ce4c10f4`, `docs/agents/ea.md` does not say it. The PR that added this page offers Ralph a line for it.

## For the next session

- Before raising an issue for Ralph, read "Owner action" in `docs/agents/triage-labels.md` and open the issue's body with the block.
- When he decides candidate 4, add the date and his words here.

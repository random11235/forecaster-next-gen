# The board as the place to read next steps

A record, started on 2026-12-31, of Ralph's request that the [project board](https://github.com/users/random11235/projects/3) show next steps and their priorities, of the EA's first attempt, and of the rework it proposed after he pointed it at Forecaster itself. Related: [board-auto-close](board-auto-close.md), [waiting-on-ralph](waiting-on-ralph.md), [stay-in-this-repo](stay-in-this-repo.md), [goal-639-forecast-layout](goal-639-forecast-layout.md), [adlc-serves-the-goal](adlc-serves-the-goal.md), [index](index.md).

## Sources

- The EA's account of its session `7b9b42be-1f82-47d0-8527-2bf634e29b6c` on 2026-12-31, for Ralph's words, what the EA changed, the dry run and the subagent's report.
- The board, read by this page's writer at 01:04 UTC on 2026-12-31 with `gh project item-list 3 --owner random11235 --limit 450 --format json` and `gh project field-list 3 --owner random11235`.
- `src/connectors/github/githubConnector.ts` and `GLOSSARY.md` at `random11235/forecaster-next-gen@f4abe027`, read by this page's writer.

## The request (2026-12-31)

- Ralph said: "please update the board - I should be able to read that to find next steps and their priorities".

## The EA's first attempt (2026-12-31)

By the EA's account, on project board 3 it:

- added a text field, "Next step";
- set Priority on the 29 open issue cards that had none, and left the four Ralph had set: [#25](https://github.com/random11235/forecaster-next-gen/issues/25), [#26](https://github.com/random11235/forecaster-next-gen/issues/26), [#28](https://github.com/random11235/forecaster-next-gen/issues/28) and [#137](https://github.com/random11235/forecaster-next-gen/issues/137);
- wrote a next step on all 33 open issue cards;
- added 13 draft cards in Backlog, for next steps that had no issue.

A dry run of `scripts/syncBoard.sh` afterwards reported 0 changes.

What the board showed at 01:04 UTC on 2026-12-31:

- 408 cards: 395 issues and 13 drafts.
- A field named "Next step", after Health in the field list.
- 46 cards with a next step: 33 issue cards and the 13 drafts. Each of the 46 had a Priority.
- The 13 drafts were all in Backlog: three at P0, five at P1 and five at P2.
- #137 at P0 in Backlog; #25, #26 and #28 at P2 in Ready.
- The read gave no open or closed state for a card, so the count of 29 and "open" rest on the EA's account.

One draft, "tixflow: what "update to latest" meant", offered Ralph a choice about tixflow. It was written before his correction of the same day, which is in [stay-in-this-repo](stay-in-this-repo.md).

## "Look at forecaster for hints" (2026-12-31)

- Ralph then said: "maybe look at forecaster for hints on how to work the board".
- The EA sent a subagent to look. Its findings, as the EA reported them:
  - The connector does not read the project board. Checked by this page's writer: at `random11235/forecaster-next-gen@f4abe027`, the comment at line 47 of `src/connectors/github/githubConnector.ts` says "the project board isn't read". The file last changed at `6ed7240e`.
  - The local app held a milestone named "forecastingApp-next step". Its query was label `needs-triage` OR milestone `MLP` OR label `ready-for-human`. This page's writer did not open the app.
  - The glossary says a milestone query picks tickets by what they belong to. Checked: at `f4abe027`, line 116 of `GLOSSARY.md`, **Milestone query**, says "it picks tickets by what they belong to (epics, milestones, fix versions), not by a state they move through, such as a triage label".
  - Draft cards, the free-text field and cards left in no set order go against the repo's conventions. That is the subagent's judgement; the EA's account did not name the lines it rests on.

The EA's interpretation, not something Ralph said: the app forecasts from issues, their labels, milestones and epics, so next steps kept only on the board, in drafts and a text field, are outside what Forecaster reads.

## The rework the EA proposed (2026-12-31)

- Each draft becomes an issue labelled `ready-for-human`.
- The "Next step" field is deleted, once its text has moved to comments on the issues.
- Cards are put in order within each priority.
- Each stream of work gets an epic.
- Status and Health are left to the sync, `scripts/syncBoard.sh`.

## The goal on the board (2026-12-31)

- At 01:08 UTC on 2026-12-31 Ralph said: "The board updates are ADCL work  and not the goal, they instead accelerate the other goal". See [adlc-serves-the-goal](adlc-serves-the-goal.md).
- After he named [#639](https://github.com/random11235/forecaster-next-gen/issues/639) as the goal at 01:17 UTC, the EA set it to P0 on the board. Read by this page's writer at 01:23 UTC: Priority P0, Status Ready, and a next step beginning "THE GOAL (set by you on 2026-12-31)". See [goal-639-forecast-layout](goal-639-forecast-layout.md).
- The rework proposed above was still unanswered.

## Left open on 2026-12-31

- Ralph had not answered the proposal when this was written.
- The EA's first-attempt changes were still on the board: the field, the priorities, the 33 next steps and the 13 drafts, as read at 01:04 UTC.

## For the next session

- Read the board again before acting; it may have moved.
- Change nothing more on it until Ralph answers. When he does, add the date, his words and what was done.

# The EA works in Forecaster and its related repos

A record of a correction Ralph made on 2026-12-31, in the EA's session `7b9b42be-1f82-47d0-8527-2bf634e29b6c`, which opened on 2026-12-30. Every account of what the EA did is the EA's own; this page's writer opened no repository but this one.

## What happened (2026-12-31)

- Ralph had said "update to latest tixflow". The EA found the tixflow plugin already at its latest version and asked what he meant; he did not say. [tixflow](tixflow.md) has that record.
- Later he said: "we were developing a feature. Please describe and next steps".
- The EA guessed he meant tixflow. It went into his separate tixflow repository's working copy, read its files and wiki, and ran its test suite. It then proposed raising a ticket there, committing the uncommitted work it found there and opening a PR there. It changed nothing there.
- Ralph asked: "are you proposing working on another repo??"
- The EA said yes and withdrew the proposal. Ralph answered: "never do that".
- Later that day he clarified: "you can suggest, but this agent is for the forecaster.  Only"
- And then added, as typed: "and repos related to teh forecaster.  Tixflow is a sister and separate project?"

## What Ralph's words settle

- The agent is for Forecaster and repositories related to Forecaster.
- It may suggest.
- Tixflow is outside that scope. His sentence about tixflow ends in a question mark; the EA read "a sister and separate project" as his description of tixflow, not as a question it was to answer.

## The EA's interpretation

None of this section is Ralph's words.

- First reading, after "never do that" (2026-12-31): an EA session for Forecaster does not work in, or propose work in, any other repository. It also does not go reading or running things in another repository to answer a question, unless he asks for that. When a request seems to point outside this repo, it asks which repo he means before looking. (Superseded later on 2026-12-31 by the reading below, after "you can suggest" and "and repos related to teh forecaster": the EA may propose, in words, and the scope is Forecaster and its related repos, not this repo alone.)
- Reading after his two clarifications (2026-12-31): an EA session for Forecaster does its work in Forecaster and its related repos. In any other repository, tixflow among them, it does not read, run, edit, commit, raise tickets or open PRs. It may suggest work in another repository, in words, and it makes such a suggestion from what Forecaster's own sources show, not from looking in the other repository.
- Which repositories count as related: Ralph had not listed them when this was written. The EA took `forecaster-data` and `forecaster-recording-test`, folders beside this repo that it had seen by name only, as candidates, and asked him to confirm. He had not answered when this was written.
- When a request seems to point outside Forecaster and its related repos, the EA asks which repo he means before looking. The EA kept this from its first reading; neither clarification spoke to it.

## Left open on 2026-12-31

- Which feature he had meant by "we were developing a feature" was still unanswered when this was written. (Superseded later on 2026-12-31: at 01:08 UTC he said it was "a major feature involving using the new recordings", and at 01:17 he named [#639](https://github.com/random11235/forecaster-next-gen/issues/639); see [goal-639-forecast-layout](goal-639-forecast-layout.md).)
- Whether `forecaster-data` and `forecaster-recording-test` are related repos, and whether there are others.

Related: [tixflow](tixflow.md), [waiting-on-ralph](waiting-on-ralph.md), [goal-639-forecast-layout](goal-639-forecast-layout.md), [adlc-serves-the-goal](adlc-serves-the-goal.md), [index](index.md).

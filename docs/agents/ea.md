# Running an EA session

The routine a session run with the `ea` skill follows on opening and closing, and in between. The wiki pages it links, listed in the wiki's [index](../../.claude/ea-wiki/index.md), say why.

## On opening

1. Read [retros](../../.claude/ea-wiki/retros.md) and put the candidates still open to the owner, as [check-retros-on-opening](../../.claude/ea-wiki/check-retros-on-opening.md) says.
2. Work down the newest handoff page, `.claude/ea-wiki/handoff-<date>.md`, reading each item's state again before acting on it. Mark an item whose state has changed in the handoff "(Superseded on <date>: what changed)".
3. Take the state of PRs, workflow runs and labels with `gh` before your first report. Once the command of [#686](https://github.com/random11235/forecaster-next-gen/issues/686) is on `main`, run it in place of this hand-made check.

## In every build brief

End each brief to a subagent that builds with these two sentences:

> Report as soon as the PR is open. Run the full check once, at the push.

## Before listing a PR as waiting on the owner

Read its state with `gh pr view` for each message that lists it, then report it as [workstream-reports](../../.claude/ea-wiki/workstream-reports.md) says.

## On closing

1. Run the retros due under the `ea` skill's rule on your subagents' sessions, and add each to [retros](../../.claude/ea-wiki/retros.md).
2. Write a handoff page, `.claude/ea-wiki/handoff-<date>.md`, for the next session to open with, and add it to the [index](../../.claude/ea-wiki/index.md).
3. Check the handoff against your own last messages, and write down anything you told the owner and left out. Offer the wiki's PR to the owner for merging once the wiki holds everything the next session needs.

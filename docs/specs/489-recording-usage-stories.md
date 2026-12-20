# Spec #489: user stories

The user stories of [Spec: Recording usage turns on with one click](489-recording-usage.md), kept in a file of their own for the repo's file-size limit. Published, they sit in #489's body under **User Stories**, between Solution and Implementation Decisions.

Revised on 2026-12-20 for the ledger: stories 6, 11, 13, 18, 21, 23, 24, 30, 36 and 44 are rewritten, and 47 to 50 added. #489's body, from 2026-12-12, numbers its stories differently: these numbers are the ones to cite.

## Turning recording on

1. As a developer, I want to turn recording on with one click on the Recording usage page, so that my Claude Code sessions count on their tickets without my typing any command.
2. As a developer, I want to see what recording is for before how it works, so that I know why I'd turn it on.
3. As a developer, I want to see the exact lines the app will add to my Claude Code settings before it adds them, so that nothing changes on my computer that I haven't seen.
4. As a developer, I want the app to keep everything else in my `settings.json` and back it up first, so that turning recording on can't lose my own settings.
5. As a developer whose `settings.json` isn't valid JSON, I want the app to leave it alone and tell me where it's broken, so that I fix it myself and nothing is overwritten.
6. As a developer, I want to see before I confirm how many of my past sessions will be recorded, on how many of my team's tickets, and how many with no ticket, so that I know turning it on counts work I've already done.
7. As a developer, I want my past sessions still on disk recorded under the same rules as new ones, so that a milestone already under way gets measured tickets.
8. As a developer, I want recording to work on macOS, Windows and Linux, so that my operating system doesn't decide whether my tickets are measured.
9. As a developer on Windows, I want the hook to run whatever shell Claude Code uses, and whether or not `node` is on its `PATH`, so that it doesn't silently fail to start.
10. As a developer who sets `CLAUDE_CONFIG_DIR`, I want the app to install into that folder's settings and read that folder's sessions, so that recording follows my Claude Code where I moved it.
11. As a developer, I want to stop recording with one click, removing only the line the app added and leaving my ledger as it is, so that I can turn it off as easily as on without losing what was recorded.

## What gets recorded, and where

12. As a developer, I want every session I end on a ticket's branch counted on that ticket, so that I needn't say which ticket I worked on.
13. As a developer, I want sessions on branches that name no ticket (`main`, a detached `HEAD`), and in repos my team doesn't connect, recorded with no ticket, kept on my computer and never posted, so that all my usage is counted while only work my team forecasts reaches its tickets.
14. As a developer on Jira, I want a branch naming `SHOP-123` recorded on SHOP-123 whatever the repo, so that teams whose code lives in several repos are measured.
15. As a developer whose subagents work in worktrees, I want a subagent whose worktree branch names its ticket recorded on that ticket, and turns on a spec's branch (as `/implement-spec`'s are) spread over the spec's finished tickets, so that every token reaches a ticket the forecast measures.
16. As a developer, I want headless `claude -p` runs recorded too, whether or not I pipe them into the command-line recorder, so that no run is lost and none is counted twice.
17. As a developer, I want a session I resume, fork or end in a crash recorded once in all, so that every response counts once: never twice, never lost.
18. As a developer, I want the hook to read only the usage fields of my transcripts and never what I typed or what Claude wrote, and my ledger never to keep my branch, paths, remote, host, user name, email or account ids, so that recording reveals nothing of my work but its tokens and its ticket.
19. As a developer, I want a turn the app can't read after a Claude Code update held, not guessed or dropped, and recorded once an app release reads it, so that a format change costs nothing while the transcript is kept.
20. As a developer, I want a run on a model that takes no effort setting still counted toward its ticket, so that its tokens aren't lost.

## Posting

21. As a developer, I want each ticket's new usage posted to it as one summed comment when the session ends, without the app open, so that my teammates' copies count my work the same day.
22. As a developer, I want Claude Code's exit held up by at most a few seconds when the tracker is slow, so that recording never gets in my way.
23. As a developer working offline, I want my usage kept in my ledger and posted when I'm next online, so that nothing is lost to a flight.
24. As a developer, I want the app to post waiting comments and sweep up sessions the hook missed whenever it starts, so that a crashed or untrusted session still counts.
25. As a developer, I want to make a recording token that can only comment on my team's repo or project, and see what else it allows, so that the hook holds as little power as possible.
26. As an EM, I want my ticket connection to stay read-only, so that Connect's promise holds whoever records.
27. As a developer, I want the app never to use my `gh` sign-in, so that a hook running at every session's end can't push code or reach other repos.
28. As a developer, I want my recording token kept in the OS keychain and never in a file, an environment variable or a log, so that it can't leak through them.
29. As a developer, I want the page to tell me when the tracker refused my token and let me give a new one, so that an expired token doesn't silently stop recording.
30. As a developer, I want a comment a ticket refused listed with the tracker's answer, to post again or remove after a warning, its lines still counted on my computer, so that I decide when tokens are given up on the ticket.
31. As a developer, I want the page to tell me when the hook couldn't read my token from the keychain, and what the keychain answered, so that I can fix it rather than wait for the app.

## Trust and repair

32. As a developer, I want the hook entry only in my own Claude Code settings, never in a repo, so that no `git pull` can bring me a hook.
33. As a developer, I want the hook to run the app's Node and script by absolute path, so that no repo can put its own `node` in its place.
34. As a developer, I want the page to warn me when the hook's script changed since the app wrote it, and show its path and sha256, so that tampering doesn't vanish unseen at the next launch.
35. As a developer, I want the page to say when the hook entry was taken out of my settings, lost its time limit, or names a Node that's gone, and offer to install it again, so that recording doesn't stop without my knowing.
36. As a developer, I want the page to count what wasn't recorded (held turns by Claude Code version, lines lost), and apart from it the lines recorded with no ticket, those from unconnected repos among them, so that I can see what recording missed and why, and what stays on my computer.

## CI

37. As a team running agents in GitHub Actions, I want one step to paste after my agent's step, so that CI runs record their usage too.
38. As a team, I want that step pinned to a release and checked by its sha256, so that my CI never runs a script that changed under it.
39. As a team, I want the step to read the ticket from the pull request's branch or an `issue` input, and never fail the build, with the factory's own command-line usage comment for a run left out once the step has posted it, so that CI's usage counts once without risk to the build.
40. As a developer, I want the CI step shown only until CI records, then a status line, so that the page shows only what's left to do.

## Reading usage

41. As an EM, I want a ticket worked with mixed setups counted for none, and the page to say how many, so that usage per ticket isn't skewed by tickets built partly one way and partly another.
42. As an EM, I want the 03 Usage per ticket hint to say cache reads often run to several million a ticket, so that typed ranges start near what usage comments show.
43. As an EM using the browser build, I want the page to say recording needs the app, so that I'm not offered a step that can't work there.
44. As a developer, I want my usage counted by this copy of the app as soon as it's written to the ledger, before it's posted, so that my own runs show up in measured usage straight away.

## Other ways in

45. As a developer working in Claude Code, I want to add the Forecaster skill and ask Claude to turn recording on, so that it opens the app's dialog for me to confirm and adds the CI step to my team's workflow for me to commit.
46. As someone scripting their own runs, I want the command-line recorder still documented under **Other ways to record**, so that headless runs outside Claude Code's transcripts can still be recorded.

## The ledger

47. As a developer, I want each response kept as one line in a ledger on my computer, in a published format with OpenTelemetry's token meanings, so that my usage counts whether or not it has a ticket, and other tools can read it.
48. As a developer, I want my session ids hashed in whatever is posted, and no machine id, so that what leaves my computer names a ticket and its tokens, not my transcripts or my machine.
49. As a developer, I want my ledger kept 12 months by whole month files, never losing a ticket's line before it's posted, so that my history outlives Claude Code's 30 days without growing for ever.
50. As a developer, I want the page to say how long the ledger is kept, so that I know how far back my usage with no ticket goes.

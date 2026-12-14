# Spec #489: the Recording usage page

The page of [Spec: Recording usage turns on with one click](489-recording-usage.md), kept in a file of its own for the repo's file-size limit. Published, it sits in #489's body under **Implementation Decisions**, as its section **The Recording usage page**.

From [#494](https://github.com/random11235/forecaster-next-gen/issues/494): variant C's opening for off and turning on, variant B's three-step checklist for every later state.

- **Off:** what recording is for, why before how, then the three steps and **Turn on recording**, which opens a dialog previewing the settings lines and the past-session count, with **Turn on recording** and Cancel.
- **The Forecaster skill**, on the Off page right after the CI step, as wide as the steps: a Claude Code skill to add, after which asking Claude to turn on recording opens this page's **Turn on recording** dialog in the app, for the developer to confirm there, and adds the CI step to the team's workflow as a change for them to commit. It installs nothing itself, and posts nothing.
- **Other ways to record**, collapsed, on every state: the command-line recorder's instructions, shortened, for anyone scripting headless runs outside Claude Code's transcripts.
- **Record on this computer:** on, with when the last run was recorded and on which ticket, and **Stop recording**; the counts of sessions not on a ticket's branch, turns held by Claude Code version, lines lost, and tickets worked with mixed setups. Broken states: the entry taken out of `settings.json`, or without its `timeout` or with a lower one (the install step opens again, previewing the corrected lines), or the script changed on disk or writable by others, or its Node gone.
- **Post to your tickets:** why posting, why a token of its own, which token to make, and the field with Save beside it; then one of [ADR 0013](../adr/0013-the-hook-posts-the-outbox-when-a-session-ends.md)'s lines: every record on its ticket, records waiting, the tracker unreachable (with **Post now**), the token refused (the step opens again), the hook unable to read the token, or a ticket refusing its record (**Post again** and **Remove**, which asks first).
- **Write CI runs' usage to their tickets** (optional, for a team on GitHub): the step until CI records, then its status.
- Agent setups' 03 Usage per ticket hint says cache reads often run to several million a ticket, not "around a million".

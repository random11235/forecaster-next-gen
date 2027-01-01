# Retros, and what became of their candidates

A record, started on 2026-12-29, of the retros run on this project since 2026-12-15: what each covered, the candidates it gave and what became of each. Related: [check-retros-on-opening](check-retros-on-opening.md), [static-mutants-run](static-mutants-run.md), [waiting-on-ralph](waiting-on-ralph.md), [factory-review](factory-review.md), [factory-coverage-parks](factory-coverage-parks.md), [skills-lock-rollback](skills-lock-rollback.md), [factory-mutation-tickets](factory-mutation-tickets.md), [spec-641-build](spec-641-build.md), [handoff-2026-12-30](handoff-2026-12-30.md), [factory-timeout-park](factory-timeout-park.md), [browser-check-flake](browser-check-flake.md), [board-auto-close](board-auto-close.md), [goal-639-forecast-layout](goal-639-forecast-layout.md), [adlc-serves-the-goal](adlc-serves-the-goal.md), [owner-action-block](owner-action-block.md), [index](index.md).

## Why this page exists (2026-12-29)

- On 2026-12-29 Ralph asked the EA "did you check recent retro?" (session `5d0b3d65-220a-4de3-a913-3f788c0bf530`, 03:24 UTC). It had not. No wiki page recorded any retro on that date, so the three retros below lived only in session logs and in the PRs they produced.
- The EA then delegated the retro under "The retro of 2026-12-29" below, and this page.
- For the EA: read this page before proposing a change to the factory, the checks or a steering file, and add each new retro to it.

## Sources

- Claude Code session logs on Ralph's Mac, under `~/.claude/projects/-Users-ralph-Developer-ProjectForecaster/`, read in excerpts on 2026-12-29. Each retro below names its session.
- GitHub's state of each issue and PR, as read on 2026-12-29.
- The retro skill, `.claude/skills/retro/SKILL.md`, which gives the categories used below.
- Not read: the three `/retro` runs before 2026-12-15 (2026-12-10 in sessions `d1cf632c` and `d97ecf89`, and 2026-12-14 in session `68ffaad5`).

## The retro of 2026-12-22: whole-spec review in the factory

- Ralph ran `/retro` on 2026-12-22 at 02:27 UTC in the EA's session `f4996bb9-408e-5611-914d-fe4c4646cf3b`. He asked for `implement-spec`'s benefit in the factory: a review of the whole spec, a security review, and a finished product that meets the UI design principles.
- Its five candidates, and what became of each by 2026-12-29:

| # | Candidate | What became of it |
| --- | --- | --- |
| 1 | A whole-spec review stage in the factory, with standards, spec, security and intent reviewers | Built as fix 1 of the next retro: [PR #652](https://github.com/random11235/forecaster-next-gen/pull/652), merged on 2026-12-23. It has two reviewers, not four. |
| 2 | Each spec opens with two to four testable aims | No issue or PR found on 2026-12-29. |
| 3 | An agent uses the finished product as a customer would, in a browser inside the sandbox | No issue or PR found on 2026-12-29. |
| 4 | The UI principles gain reliability, glitches, consistency and accessibility | Jitter only: it became spec [#641](https://github.com/random11235/forecaster-next-gen/issues/641). Nothing found for the rest on 2026-12-29. On 2026-12-30 the spec merged as [PR #678](https://github.com/random11235/forecaster-next-gen/pull/678). |
| 5 | The factory says when a conflicted spec PR gets no CI | No issue or PR found on 2026-12-29. |

- In the same conversation Ralph named visual jitter as the fault that annoyed him most. The EA measured four causes with a throwaway script and Ralph said "fix all using to-spec and to-tickets". The draft spec then sat in the session's scratch folder until the next retro rescued it.
- The next retro recorded that, of Ralph's asks of 2026-12-22, only mutation testing had been filed by 2026-12-23 ([#625](https://github.com/random11235/forecaster-next-gen/issues/625), built as [PR #640](https://github.com/random11235/forecaster-next-gen/pull/640), merged on 2026-12-23).

## The retro of 2026-12-23: the factory and the EA session

- Ralph ran `/retro` on 2026-12-23 at 04:36 UTC in session `d087c576-0ba5-46c8-a36e-9fa61fbb1472`. He asked how smoothly the factory was working, and whether work and nuance were being lost with Claude Duet and the `ea` skill. Three read-only subagents audited the factory's runs from 2026-12-19 to 2026-12-23, the EA session `f4996bb9` and 95 session logs.
- This is the retro [PR #644](https://github.com/random11235/forecaster-next-gen/pull/644) calls "the retro of spec #489". Its main factory finding: after [PR #621](https://github.com/random11235/forecaster-next-gen/pull/621) opened for spec [#489](https://github.com/random11235/forecaster-next-gen/issues/489), 41 fix commits were made by hand.
- Its eleven candidates, and what became of each by 2026-12-29:

| # | Candidate | What became of it |
| --- | --- | --- |
| 1 | Whole-spec and security review in the factory | Factory fix 1: [PR #652](https://github.com/random11235/forecaster-next-gen/pull/652), merged on 2026-12-23. |
| 2 | Review severity lets UX through | Factory fix 2: [PR #644](https://github.com/random11235/forecaster-next-gen/pull/644), merged on 2026-12-23. |
| 3 | The EA keeps owed items and decisions in the wiki | [PR #642](https://github.com/random11235/forecaster-next-gen/pull/642), closed unmerged on 2026-12-23. See the next section. |
| 4 | The EA keeps images and task work out of its own context | The same [PR #642](https://github.com/random11235/forecaster-next-gen/pull/642). The halves for `docs/agents/demos.md` and `browser.md` (shoot at 1x) were not found on 2026-12-29. |
| 5 | The factory's check is weaker than CI's | Factory fix 3: [PR #644](https://github.com/random11235/forecaster-next-gen/pull/644). |
| 6 | `.github` tickets are refused only after a full build | Factory fix 4: [PR #644](https://github.com/random11235/forecaster-next-gen/pull/644), at triage. On 2026-12-24 [factory-review](factory-review.md) still counted 9 such parks in the month and proposed refusing at the gate, raised as [#668](https://github.com/random11235/forecaster-next-gen/issues/668). |
| 7 | The chain stops on any park, silently | Factory fix 5: [PR #644](https://github.com/random11235/forecaster-next-gen/pull/644). The agent fixing its own failed check was left to [#481](https://github.com/random11235/forecaster-next-gen/issues/481), open and `ready-for-human` on 2026-12-29. |
| 8 | Pre-push runs the whole suite for docs-only pushes | Not done: `.husky/pre-push` at `random11235/forecaster-next-gen@dcac4d5a` ran `npm run check` for any new commit. No issue found on 2026-12-29. |
| 9 | Jitter has no check | Factory fix 6. See "Fixes 1 and 6" below. Built on 2026-12-29 and merged on 2026-12-30. |
| 10 | One repo script to start a throwaway app and shoot a state | No issue or PR found on 2026-12-29. |
| 11 | Smaller items: a doc at the size limit, briefs using plain `git worktree add`, few `/tdd` runs, co-author trailers, scheduling the retro and the round-up | None traced on 2026-12-29. |

- The same retro found that the `ea` skill's retro of about one in five subagent sessions had never run, across 78 subagent runs. On 2026-12-29 the retro below was the first found since.

### The six factory fixes (2026-12-23)

- On 2026-12-23 at 05:41 UTC Ralph asked "What factory fixes are we looking at?", and the session regrouped candidates 1, 2, 5, 6, 7 and 9 as six numbered fixes. He then ran `/implement 1-6`.

| Fix | What it was | What became of it |
| --- | --- | --- |
| 1 | A whole-spec review and a security review before the spec PR opens | [PR #652](https://github.com/random11235/forecaster-next-gen/pull/652), merged on 2026-12-23 at 08:58 UTC. |
| 2 | The reviewer treats UI principles as blocking | [PR #644](https://github.com/random11235/forecaster-next-gen/pull/644), merged on 2026-12-23 at 05:58 UTC. |
| 3 | The factory's check matches CI's | [PR #644](https://github.com/random11235/forecaster-next-gen/pull/644). |
| 4 | Tickets that touch `.github` go to the owner at triage | [PR #644](https://github.com/random11235/forecaster-next-gen/pull/644). |
| 5 | The chain survives small failures | [PR #644](https://github.com/random11235/forecaster-next-gen/pull/644). |
| 6 | A jitter check | Not built. Spec [#641](https://github.com/random11235/forecaster-next-gen/issues/641) and seven tickets. (Superseded on 2026-12-30: the factory built it on 2026-12-29 and Ralph merged [PR #678](https://github.com/random11235/forecaster-next-gen/pull/678) on 2026-12-30.) |

### Fixes 1 and 6

- **Fix 1** was left out of [PR #644](https://github.com/random11235/forecaster-next-gen/pull/644) as "wanting its own PR". The same session built it as [PR #652](https://github.com/random11235/forecaster-next-gen/pull/652), "Two read-only agents review a spec's whole branch before its PR opens". Three review rounds found two high and thirteen medium issues. One limit was carried, as the session reported it: inside the sandbox the spec branch's own `CLAUDE.md` and settings load, so a branch could steer its own review. Whether the review job had yet run on a real spec was not checked on 2026-12-29. (Superseded later on 2026-12-29: it ran on spec [#641](https://github.com/random11235/forecaster-next-gen/issues/641), in [run 52507060428](https://github.com/random11235/forecaster-next-gen/actions/runs/52507060428), and gave three findings, all confirmed. See [spec-641-build](spec-641-build.md).)
- **Fix 6** was not implemented. The session filed the rescued draft as spec [#641](https://github.com/random11235/forecaster-next-gen/issues/641) on 2026-12-23 and wrote seven tickets for it, [#645](https://github.com/random11235/forecaster-next-gen/issues/645) to [#651](https://github.com/random11235/forecaster-next-gen/issues/651), without quizzing Ralph. Ralph labelled the spec `ready-for-agent` that day.
  - The factory built [#645](https://github.com/random11235/forecaster-next-gen/issues/645) and parked it at 10:11 UTC on 2026-12-23, on the `coverage:folders` failure that [factory-coverage-parks](factory-coverage-parks.md) records.
  - The fix for that failure, [PR #664](https://github.com/random11235/forecaster-next-gen/pull/664), merged on 2026-12-24. Nobody took `parked` off [#645](https://github.com/random11235/forecaster-next-gen/issues/645) afterwards.
  - On 2026-12-29 [#641](https://github.com/random11235/forecaster-next-gen/issues/641) and all seven tickets were open, [#645](https://github.com/random11235/forecaster-next-gen/issues/645) still `parked`, and nothing of the jitter check was on `main`.
  - (Superseded on 2026-12-30: on 2026-12-29 at 05:24 UTC, on Ralph's "restart spec 641", the EA took `parked` off [#645](https://github.com/random11235/forecaster-next-gen/issues/645) and labelled the spec `ready-for-agent`. The factory built all seven tickets with no park. Ralph merged [PR #678](https://github.com/random11235/forecaster-next-gen/pull/678) on 2026-12-30 at 01:29 UTC, as `random11235/forecaster-next-gen@a4092c1c`, and version 6.4.0 was released. So fix 6 was on `main` from that date. See [spec-641-build](spec-641-build.md).)

## The retro of 2026-12-23: compactions

- Ralph ran `/retro` again on 2026-12-23 at 05:04 UTC, in the same session `d087c576`, asking why the EA session had compacted so often. The answer named a session that began at about 60k tokens, summaries that grew from 18 KB to 41 KB, and single steps of 18k to 40k tokens, mostly screenshots.
- What it produced:
  - Ralph raised the auto-compact window to 300k tokens with `/autocompact` at 05:12 UTC.
  - He said "fix 1-5 as above", five changes to the EA's context. They went up as [PR #642](https://github.com/random11235/forecaster-next-gen/pull/642), "The EA keeps its context for the conversation, and its debts on a wiki page".
  - At 05:41 UTC he said he would sooner use `ea` as intended than change an upstream skill, and [PR #642](https://github.com/random11235/forecaster-next-gen/pull/642) was closed unmerged at 05:43 UTC. Its branch, `chore/ea-context`, was kept at his request.

## The factory review of 2026-12-24

- Not a `/retro`, but the same kind of work: [factory-review](factory-review.md) records it and its six proposals.
- On 2026-12-24, after that page was written, five issues were raised whose titles match its proposals 1 to 4 and 6: [#668](https://github.com/random11235/forecaster-next-gen/issues/668), [#669](https://github.com/random11235/forecaster-next-gen/issues/669), [#670](https://github.com/random11235/forecaster-next-gen/issues/670), [#671](https://github.com/random11235/forecaster-next-gen/issues/671) and [#672](https://github.com/random11235/forecaster-next-gen/issues/672). All five were open on 2026-12-29. Who decided to raise them was not traced. For what was verified later that day, see "Raised as issues" in [factory-review](factory-review.md).

## The retro of 2026-12-29: two subagent sessions of 2026-12-24

- On 2026-12-29 a subagent of the EA's session `5d0b3d65` ran the retro skill over two sessions of 2026-12-24 and reported its candidates to the EA. They are proposals: nothing was changed, and Ralph had decided nothing when this was written.

### What the transcripts showed

- **The two parallel builds** (parent session `db238965-dcee-4e74-8db6-a9abef82ef72`; subagents `agent-aa4f15f9a0346201f` for [#478](https://github.com/random11235/forecaster-next-gen/issues/478) and `agent-a5b1e295721cbda80` for [#479](https://github.com/random11235/forecaster-next-gen/issues/479); both began at 03:06 UTC):
  - Both ran `npm run check` at 03:09 UTC, 269 and 271 test files each in its own worker. Each failed one test in `test/scripts/lintBoundaries.layering.test.ts` at Vitest's 5-second default. The load average read 31.79.
  - [#479](https://github.com/random11235/forecaster-next-gen/issues/479)'s agent failed twice, named the test and the load, waited 60 seconds and passed. [#478](https://github.com/random11235/forecaster-next-gen/issues/478)'s agent had piped the run to `tail -12`, lost the test's name, ran the check twice more and reported a failure "I didn't identify".
  - Each agent ran the suite three times itself, and the pre-push hook ran it again.
  - The same test had failed a pre-push at 5 seconds on 2026-12-23, in session `d087c576`. Run alone on 2026-12-29 at a load of 2, the file's slowest test took 1.6 seconds, at `random11235/forecaster-next-gen@dcac4d5a`.
  - [#479](https://github.com/random11235/forecaster-next-gen/issues/479)'s agent found the parked build's commits in its run's `ticket` artifact and reused two. [#478](https://github.com/random11235/forecaster-next-gen/issues/478)'s agent reported that no parked work existed and built from scratch; its last parked run, [run 51256590578](https://github.com/random11235/forecaster-next-gen/actions/runs/51256590578), held an unexpired `ticket` artifact on 2026-12-29. The park comments named only the `factory-logs` artifact.
- **The lock rollback** (session `1163a52b-3363-4eb7-9602-03b84dff19fd`; the cause was traced by `agent-a96c49444f59922d3`). [skills-lock-rollback](skills-lock-rollback.md) records the events. The transcript adds the timing:
  - At 00:47 UTC the EA wrote that the change "looks like a skills update", from the diff alone.
  - At 01:58 UTC it recommended keeping it, citing the two leftover folders.
  - It first ran `git log -- skills-lock.json` at 01:59:40 UTC, after Ralph asked for a PR.
  - Nothing at `random11235/forecaster-next-gen@dcac4d5a` checked that the lock parsed, or that `.claude/skills` held only what it listed: the post-checkout hook restored missing skills and removed none.

### Candidates, as ranked for the EA (2026-12-29)

| # | Category | Candidate | What became of it |
| --- | --- | --- | --- |
| 1 | Automated checks | The tests that start a process get a timeout with room for a loaded machine, or `vitest.config.ts` sets `testTimeout`. [#673](https://github.com/random11235/forecaster-next-gen/issues/673), raised on 2026-12-29, is a second case of the 5-second default. | Proposed on 2026-12-29. |
| 2 | Tool economy | A failed `npm run check` ends on the names of the failed tests and keeps its full log in a file, and the docs say the pre-push hook is the last check run. | Proposed on 2026-12-29. |
| 3 | Information access | The factory's park comment names the `ticket` artifact and the two commands that fetch its commits. | Proposed on 2026-12-29. |
| 4 | Automated checks | A check that `skills-lock.json` parses and that every git-ignored folder in `.claude/skills` is in it, with the post-checkout hook removing the rest. | Proposed on 2026-12-29. |

- Also reported to the EA, as owed work and not a change to the environment: taking `parked` off [#645](https://github.com/random11235/forecaster-next-gen/issues/645), so that fix 6 can build. (Superseded later on 2026-12-29: done at 05:24 UTC.)

### The EA's call on the four candidates (2026-12-29)

- On 2026-12-29 the EA gave Ralph its call on the four candidates above:
  - Pursue 1 and 2.
  - Pursue 3, as a comment on [#669](https://github.com/random11235/forecaster-next-gen/issues/669), which already asks for a more useful park comment.
  - Skip 4.
- Ralph had not answered when this was written on 2026-12-29, and the comment on [#669](https://github.com/random11235/forecaster-next-gen/issues/669) had not been made.
- (Superseded later on 2026-12-29: Ralph first asked what "raise the two issues" meant, and the EA set out each in plain words. He then said "yes, raise the two issues and comment on 669". A subagent checked the evidence against the repo and raised [#675](https://github.com/random11235/forecaster-next-gen/issues/675) for candidate 1, listing the tests that start a process, and [#676](https://github.com/random11235/forecaster-next-gen/issues/676) for candidate 2, both labelled `enhancement` and `ready-for-human`. It made [the comment on #669](https://github.com/random11235/forecaster-next-gen/issues/669#issuecomment-8175032297) for candidate 3. Candidate 4 was skipped. None of the three was built that day.)
- What the subagent found while checking, at `random11235/forecaster-next-gen@f5a9503e`: `factory.yml` uploaded the `ticket` artifact only when the agent's result was `built`, and kept it 7 days. The fetch commands the comment gives (`gh run download`, then `git fetch` from `ticket.bundle`) were not run.
- [#673](https://github.com/random11235/forecaster-next-gen/issues/673), the second case candidate 1 cites, closed that day with [PR #674](https://github.com/random11235/forecaster-next-gen/pull/674), which left `vitest.config.ts` and its 5-second default unchanged (`random11235/forecaster-next-gen@d07d90f1`). See [static-mutants-run](static-mutants-run.md).
- The preference the EA drew from Ralph's question is in [check-retros-on-opening](check-retros-on-opening.md).

## No retro on this session's subagents (2026-12-30)

- The session of 2026-12-29 and 2026-12-30 used about fourteen subagents, by the EA's count. Its `subagents` folder held twelve transcripts on 2026-12-30 at 01:45 UTC, the writer of this section among them.
- No retro was run on any of them. The `ea` skill's rule of about one in five made two or three due, picking first those where something went wrong. (Superseded later on 2026-12-30, in part: at 01:50 UTC Ralph ran `/retro` on the EA session as a whole; see "The retro of 2026-12-30" below. It read no subagent's transcript as its subject, so the two or three retros of subagents were still due at 02:06 UTC.) (Superseded on 2026-12-30: the next session ran two, on the two candidates below, and its subagent reported at 03:20 UTC. See "The two retros of subagents" below.)
- The EA's candidates, named on 2026-12-30:
  - The first mutation fix, [PR #674](https://github.com/random11235/forecaster-next-gen/pull/674): it was merged ahead of its proof, and the proof then failed on a limit behind the four it lifted. See [static-mutants-run](static-mutants-run.md).
  - The open-items survey of 2026-12-29: it repeated the wrong claim of the diagnosis on [#672](https://github.com/random11235/forecaster-next-gen/issues/672) that [#628](https://github.com/random11235/forecaster-next-gen/issues/628) to [#631](https://github.com/random11235/forecaster-next-gen/issues/631) should be reopened, and the count of unlabelled issues came to twelve where there were fourteen. See [board-auto-close](board-auto-close.md) and [waiting-on-ralph](waiting-on-ralph.md). (Superseded on 2026-12-30 for the count: the retro of that survey found that the count was not the survey's. Its brief hand-listed fourteen issues and its report gave no count. See "Retro 2" below.)
- [#675](https://github.com/random11235/forecaster-next-gen/issues/675), [#676](https://github.com/random11235/forecaster-next-gen/issues/676) and the comment on [#669](https://github.com/random11235/forecaster-next-gen/issues/669) were open and unbuilt on 2026-12-30.

## The retro of 2026-12-30: the EA session itself

- Ralph ran `/retro` on 2026-12-30 at 01:50 UTC in the EA's session `5d0b3d65-220a-4de3-a913-3f788c0bf530`, on that session itself, after [handoff-2026-12-30](handoff-2026-12-30.md) was written at about 01:46 UTC.
- Its subject was the EA session as a whole, from 2026-12-29 into 2026-12-30. It was not a retro of any one subagent's transcript, so it did not settle the retros owed under the section above.
- The EA presented five candidates, most severe first. At 01:58 UTC Ralph said "raise all five as issues and set running in the factory".
- A subagent checked each candidate's evidence against the repo and raised the five issues between 02:02:39 and 02:02:45 UTC. Each issue's body holds its evidence and its acceptance criteria; this page gives them in brief and does not copy them.

| # | Category | Candidate | What became of it, as read at 02:06 UTC on 2026-12-30 |
| --- | --- | --- | --- |
| 1 | Automated checks | CI's `browser` job flaked with no issue and no fix. See [browser-check-flake](browser-check-flake.md). | [#684](https://github.com/random11235/forecaster-next-gen/issues/684), labelled `bug` and `ready-for-agent` at 02:02:57 UTC. The factory started [run 52659539995](https://github.com/random11235/forecaster-next-gen/actions/runs/52659539995) at 02:03:00; its `build` job was in progress, with no PR and no park. (Superseded later on 2026-12-30: the factory parked it at 03:17 UTC with no PR. The agent had finished, and its step timed out half a second later; see [factory-timeout-park](factory-timeout-park.md). At 03:20 the next session started a local rebuild, and at 03:21 `parked` came off and `in-progress` went on. No PR was open for it at 03:24; see [browser-check-flake](browser-check-flake.md).) (Superseded again on 2026-12-30: the rebuild opened [PR #695](https://github.com/random11235/forecaster-next-gen/pull/695) at 04:58 UTC. At 07:49 it was open and green, unmerged and unassessed; at 08:11 the issue carried `in-progress`. The fills passed 10 of 10, and the whole browser check 8 of 10, with two failures in the movement check. The lost commits became [#693](https://github.com/random11235/forecaster-next-gen/issues/693) and [PR #696](https://github.com/random11235/forecaster-next-gen/pull/696); see "The follow-ups" below.) |
| 2 | Coding standards (a review rule) | A PR that changed a workflow CI never runs merged with that workflow unproven, three times in a week. See [static-mutants-run](static-mutants-run.md). | [#685](https://github.com/random11235/forecaster-next-gen/issues/685), labelled `enhancement` and `ready-for-agent` at 02:02:59 UTC. The factory started [run 52659544860](https://github.com/random11235/forecaster-next-gen/actions/runs/52659544860) at 02:03:02; its `build` job was in progress, with no PR and no park. (Superseded later on 2026-12-30: the run ended in success and opened [PR #689](https://github.com/random11235/forecaster-next-gen/pull/689) at 02:27 UTC. Ralph merged it at 02:51, as `random11235/forecaster-next-gen@5c02aeca`, and the issue closed. It changed `docs/agents/review.md` and `docs/agents/pull-requests.md`. No record was found of anyone assessing it for the EA before the merge. Retro 1 below found a case the rule misses.) |
| 3 | Information access | No single command gave the factory's state. See [watching-long-runs](watching-long-runs.md). | [#686](https://github.com/random11235/forecaster-next-gen/issues/686), labelled `enhancement` and `ready-for-human` at 02:03:01 UTC. Held from the factory; see below. (Read again at 03:24 UTC on 2026-12-30: open and `ready-for-human`. The next session asked Ralph at 03:19 where the command lives; he had not answered.) |
| 4 | Navigation | The repo held no opening or closing routine for the EA, and the `ea` skill is pinned from upstream, so an edit to it here is lost. | [#687](https://github.com/random11235/forecaster-next-gen/issues/687), labelled `enhancement` and `ready-for-agent` at 02:03:04 UTC. The factory started [run 52659555506](https://github.com/random11235/forecaster-next-gen/actions/runs/52659555506) at 02:03:06; its `build` job was in progress, with no PR and no park. (Superseded later on 2026-12-30: the run ended in success and opened [PR #690](https://github.com/random11235/forecaster-next-gen/pull/690) at 02:32 UTC. At 03:24 it was open, green and unmerged, and the issue carried `in-progress`. See "PR #690 assessed" below.) (Superseded again on 2026-12-30: Ralph merged [PR #690](https://github.com/random11235/forecaster-next-gen/pull/690) at 03:39:08 UTC, as `random11235/forecaster-next-gen@3ba44d9b`, and the issue closed. Its follow-up, [#692](https://github.com/random11235/forecaster-next-gen/issues/692), was built by the factory and merged at 04:17; see "The follow-ups" below.) |
| 5 | Information access | A static-mutants part that timed out left nothing of what it tested. See [static-mutants-run](static-mutants-run.md). | [#688](https://github.com/random11235/forecaster-next-gen/issues/688), labelled `enhancement` and `ready-for-human` at 02:03:06 UTC. Held from the factory; see below. (Read again at 03:24 UTC on 2026-12-30: open and `ready-for-human`. The next session asked Ralph at 03:19 whether to build it locally, and said it would wait for the proof run's result first; he had not answered.) |

### The two held from the factory (2026-12-30)

- Ralph had asked for all five in the factory. Three went; the subagent held two as `ready-for-human`, each with its reason in the issue's body. Ralph had not been asked about either at 02:06 UTC on 2026-12-30.
- **[#686](https://github.com/random11235/forecaster-next-gen/issues/686)** was sized at more than one ticket under `docs/agents/triage-labels.md`: the snapshot, a spec's tickets, and `--watch`. It also left undecided where the command lives, because `npm run lint:boundaries` fails an import between `scripts/` and `factory/`. It needs Ralph's decision on the home, then a split into tickets or a spec.
- **[#688](https://github.com/random11235/forecaster-next-gen/issues/688)** changes files under `.github/`, which the factory does not push, and its proof is hours of dispatched mutation runs. It needs a local build.

### What the subagent's check of the evidence added (2026-12-30)

- Of these, the EA's account names the first as a correction to what it had presented; the rest are as the issues' bodies read on 2026-12-30.
- **[#684](https://github.com/random11235/forecaster-next-gen/issues/684):** the failure on `main` of 2026-12-24, [run 51472136219](https://github.com/random11235/forecaster-next-gen/actions/runs/51472136219), was a timed-out `wait --text`, not a failed fill. So the cause inferred on 2026-12-29, a save's swap between locate and fill, fits the two failures at a fill and does not by itself explain the third. The issue asks for the flake to be reproduced before it is fixed.
- **[#685](https://github.com/random11235/forecaster-next-gen/issues/685):** GitHub runs a `workflow_dispatch` on a branch only when the workflow file is already on the default branch, so a PR that adds such a workflow cannot show a dispatched run of it. The issue leaves the builder to choose what such a PR shows, and to check the claim against GitHub's docs first; this page did not check it.
- **[#687](https://github.com/random11235/forecaster-next-gen/issues/687):** two of the wiki pages the routine would point at, [watching-long-runs](watching-long-runs.md) and [handoff-2026-12-30](handoff-2026-12-30.md), reach `main` only when [PR #682](https://github.com/random11235/forecaster-next-gen/pull/682) merges. The issue tells the builder to link a page only if it is in its tree.
- **[#688](https://github.com/random11235/forecaster-next-gen/issues/688):** whether Stryker writes its incremental file when stopped was not checked; the issue lists it first of five open questions.

## PR #690 assessed (2026-12-30)

- On 2026-12-30 at 03:18 UTC the EA's next session delegated a read-only assessment of [PR #690](https://github.com/random11235/forecaster-next-gen/pull/690), the factory's build of [#687](https://github.com/random11235/forecaster-next-gen/issues/687), to subagent `agent-aff7be9c3104f80fd`. It reported at 03:19 UTC. Its report is the source for this section.
- **Verdict:** merge as it stood. It found nothing high or medium, against the standards or against the issue.
- **State, as the subagent verified it:** CI green on the head, `random11235/forecaster-next-gen@343362b3`; mergeable with no conflict, though 15 commits behind `main` at `random11235/forecaster-next-gen@a9ccadb8`. Its CI had run before [PR #682](https://github.com/random11235/forecaster-next-gen/pull/682), [PR #689](https://github.com/random11235/forecaster-next-gen/pull/689) and version 6.5.0 reached `main`.
- **Against the issue:** all four acceptance criteria met. The PR changed one line of `AGENTS.md` and added `docs/agents/ea.md`, 23 lines, covering opening, build briefs, the check before listing a PR, and closing. It added no change file, as docs only.
- **Three low findings, at `343362b3`:**
  - The PR's body said no handoff page was on `main` until [PR #682](https://github.com/random11235/forecaster-next-gen/pull/682) merged. [PR #682](https://github.com/random11235/forecaster-next-gen/pull/682) merged at 03:14 UTC, so the first item of its "Left from review" no longer held.
  - `docs/agents/ea.md` line 7 said to "follow up the candidates still open", where [check-retros-on-opening](check-retros-on-opening.md) says to put them to Ralph. The subagent inferred that an EA could read it as leave to act.
  - Line 8 would go stale when [#686](https://github.com/random11235/forecaster-next-gen/issues/686) landed, line 15 left "full check" undefined, and `AGENTS.md` line 18 repeated the doc's four headings. The PR's "Left from review" already held these three.
- **The gap left to Ralph:** item 17 of [handoff-2026-12-30](handoff-2026-12-30.md) was not in the routine. Line 23 said only to write a handoff page. It did not say to write everything the next session needs before the wiki's PR is offered, to check the handoff against the EA's last messages, or, on opening, to read each state again and mark items superseded. [#687](https://github.com/random11235/forecaster-next-gen/issues/687) was written before that lesson, so the subagent called it no miss against the issue.
- At 03:19 UTC the EA put two questions to Ralph: merge [PR #690](https://github.com/random11235/forecaster-next-gen/pull/690), and raise a follow-up ticket for the closing step and the "follow up" wording. The EA's own lean was to merge and raise the ticket. Ralph had answered neither at 03:24 UTC on 2026-12-30. (Superseded later on 2026-12-30: he merged it at 03:39 UTC and said to raise the follow-up. See the next section.)

## The follow-ups: #692 and #693 (2026-12-30)

Sources: the final report of the EA's subagent `agent-ac869a24288007aef`, delivered at 03:42 UTC on 2026-12-30; the EA's account of what Ralph said; and GitHub, as read with `gh` between 07:49 and 08:27 UTC that day.

- At 03:39 UTC on 2026-12-30 Ralph merged [PR #690](https://github.com/random11235/forecaster-next-gen/pull/690) (03:39:08, `random11235/forecaster-next-gen@3ba44d9b`) and the wiki's [PR #691](https://github.com/random11235/forecaster-next-gen/pull/691) (03:39:24, `random11235/forecaster-next-gen@f0e68ec1`). He said to raise the follow-up to [PR #690](https://github.com/random11235/forecaster-next-gen/pull/690) and the factory ticket.
- The subagent raised both at 03:42 UTC:

| Issue | What it asks | Labels when raised | What became of it, as read at 08:11 UTC on 2026-12-30 |
| --- | --- | --- | --- |
| [#692](https://github.com/random11235/forecaster-next-gen/issues/692) | The routine writes everything the next session needs to the wiki before its PR is offered, and puts retro candidates to the owner | `enhancement` only | Closed at 04:17 UTC by [PR #694](https://github.com/random11235/forecaster-next-gen/pull/694) |
| [#693](https://github.com/random11235/forecaster-next-gen/issues/693) | A factory build that finished keeps its commits when its step times out, and the park names the timeout | `bug`, `ready-for-human` | Open, `in-progress`, with [PR #696](https://github.com/random11235/forecaster-next-gen/pull/696) open and unmerged; see [factory-timeout-park](factory-timeout-park.md) |

- The subagent left `ready-for-agent` off [#692](https://github.com/random11235/forecaster-next-gen/issues/692), though triage directed it for a docs-only change to one file: the label starts a factory build at once, and its brief was to raise issues only. Ralph then said to label it. The label went on at 03:42:37 UTC, and the factory took the issue at 03:46:39.
- The factory built it in [run 52673138550](https://github.com/random11235/forecaster-next-gen/actions/runs/52673138550) and opened [PR #694](https://github.com/random11235/forecaster-next-gen/pull/694) at 04:03 UTC, with two commits, the second its review fixes, `random11235/forecaster-next-gen@12dd025d`. It changed `docs/agents/ea.md` alone.
- Ralph merged [PR #694](https://github.com/random11235/forecaster-next-gen/pull/694) at 04:17:38 UTC, as `random11235/forecaster-next-gen@3b708cac`, 14 minutes after it opened. Nobody had assessed it for the EA. By the wiki's record it was the third PR of the day to merge so, after [PR #683](https://github.com/random11235/forecaster-next-gen/pull/683) and [PR #689](https://github.com/random11235/forecaster-next-gen/pull/689).
- CI on that merge failed once in `browser` and passed on a rerun; see [browser-check-flake](browser-check-flake.md).
- As of `random11235/forecaster-next-gen@3b708cac`, `docs/agents/ea.md` told an opening session to put the open candidates to the owner, to read each handoff item's state again before acting and mark the changed ones superseded, and, on closing, to check the handoff against its own last messages and offer the wiki's PR only once the wiki held everything the next session needs. That was item 17 of [handoff-2026-12-30](handoff-2026-12-30.md), in the routine.
- Ralph also said to build [#693](https://github.com/random11235/forecaster-next-gen/issues/693) locally after [#684](https://github.com/random11235/forecaster-next-gen/issues/684). Both builds opened PRs, [PR #695](https://github.com/random11235/forecaster-next-gen/pull/695) and [PR #696](https://github.com/random11235/forecaster-next-gen/pull/696), neither merged at 07:49 UTC.
- Still undecided by Ralph when this was written, at 09:30 UTC on 2026-12-30: the candidates of "The two retros of subagents" below and the earlier ones in the table under it.

## The two retros of subagents (2026-12-30)

- On 2026-12-30 at 03:18 UTC the EA's next session delegated the two retros owed under "No retro on this session's subagents" to subagent `agent-a56c2744253cad895`. It reported at 03:20 UTC and changed nothing. Its report is the source for this section and the next.
- The transcripts it read were in the earlier session's `subagents` folder, `5d0b3d65-220a-4de3-a913-3f788c0bf530`.
- At 03:21 UTC the EA put the candidates to Ralph with its own call on each, as offers. **Ralph had not decided on any of them at 03:24 UTC on 2026-12-30.** The "EA's call" columns below are the EA's, not decisions.

### Retro 1: the first static-mutants fix

- Subject: the fixer's transcript, `agent-a13fe828ba4e377c8`, and the diagnosis before it, `agent-ad652943163de54a4`. Their work is in [static-mutants-run](static-mutants-run.md).

| # | What the transcript showed | Candidate | EA's call, undecided by Ralph |
| --- | --- | --- | --- |
| 1 | The proof took 131 minutes and was inferred from the jobs' state, as a running job's log could not be read. | A `workflow_dispatch` input on `mutation-static.yml` that runs only Stryker's initial test run (`--dryRunOnly`), 11 to 18 minutes on CI. The subagent found no duplicate; [#688](https://github.com/random11235/forecaster-next-gen/issues/688) is adjacent. | Pursue, as an issue. |
| 2 | The rule of [#685](https://github.com/random11235/forecaster-next-gen/issues/685), merged as [PR #689](https://github.com/random11235/forecaster-next-gen/pull/689), would not have caught [PR #674](https://github.com/random11235/forecaster-next-gen/pull/674). The rule keys on a changed workflow file, and [PR #674](https://github.com/random11235/forecaster-next-gen/pull/674) changed only `stryker.config.mjs`, `vitest.stryker.config.ts` and a test. | The rule in `docs/agents/review.md` also names the files only such a workflow reads. | Pursue, as a small issue. |
| 3 | The diagnosis from the log found one of the four limits. The fixer found the other three one at a time, over about 50 minutes of local dry runs. | None of its own: candidate 1's input covers it. | Folded into 1. |
| 4 | The one full local dry run failed on `queryRead.test.ts` at a time limit, probably from the machine's load. | A comment on [#675](https://github.com/random11235/forecaster-next-gen/issues/675), as a third case. | Pursue, as a comment only. |
| 5 | An unquoted `--include=*.ts` failed under zsh, in both transcripts. | None. | Skip. |

- The EA checked row 2's premise on 2026-12-30: `gh` listed [PR #674](https://github.com/random11235/forecaster-next-gen/pull/674)'s files as `stryker.config.mjs`, `vitest.stryker.config.ts` and `test/engine/calibration.test.ts`.

### Retro 2: the open-items survey of 2026-12-29

- Subject: the survey's transcript, `agent-a86c523b6d392b6ed`. Its findings are in [waiting-on-ralph](waiting-on-ralph.md).

| # | What the transcript showed | Candidate | EA's call, undecided by Ralph |
| --- | --- | --- | --- |
| 1 | It relayed the diagnosis comment on [#672](https://github.com/random11235/forecaster-next-gen/issues/672), "reopen #628 to #635", unchecked, though [#628](https://github.com/random11235/forecaster-next-gen/issues/628) to [#631](https://github.com/random11235/forecaster-next-gen/issues/631) were already on `main`. On 2026-12-30 that comment was still the issue's only one. See [board-auto-close](board-auto-close.md). | A correcting comment on [#672](https://github.com/random11235/forecaster-next-gen/issues/672). | Pursue, unless Ralph closes [#672](https://github.com/random11235/forecaster-next-gen/issues/672). |
| 2 | The count of twelve unlabelled issues for fourteen was not the survey's: its brief hand-listed fourteen issues, and its report gave no count. | A command that lists the issues with no triage label. The subagent judged it a duplicate of item 4 of [#686](https://github.com/random11235/forecaster-next-gen/issues/686). | No new issue. |
| 3 | The latest wiki sat on unmerged [PR #667](https://github.com/random11235/forecaster-next-gen/pull/667) for five days, so the survey read it with `git show origin/<branch>:`. | Wiki-only PRs merge themselves when green. The subagent leaned to skip, as a policy call of the owner's. | Skip: merging is Ralph's. |

- The subagent also reported that the survey took three minutes and listed what it had not verified.

### Earlier candidates not followed up, as they stood on 2026-12-30

- The same subagent read the state of each earlier candidate that the tables above leave without an issue or PR. The EA checked three of its rows against the repo at `random11235/forecaster-next-gen@a9ccadb8` and against `gh` at 03:24 UTC, and says so in the row; the rest rest on the subagent's report.

| Retro | Candidate | State on 2026-12-30 |
| --- | --- | --- |
| 2026-12-22, 2 | Specs open with testable aims | Nothing found. |
| 2026-12-22, 3 | An agent uses the product in a browser | Nothing found. |
| 2026-12-22, 4 | UI principles beyond jitter | Jitter only: [#641](https://github.com/random11235/forecaster-next-gen/issues/641) closed and [PR #678](https://github.com/random11235/forecaster-next-gen/pull/678) merged. |
| 2026-12-22, 5 | The factory says when a conflicted spec PR gets no CI | Nothing found. |
| 2026-12-23, 4 | Shoot at 1x, in `docs/agents/demos.md` and `browser.md` | In neither doc. The EA's search of both at `a9ccadb8` found no such line. |
| 2026-12-23, 7 | A build fixes its own failed check | [#481](https://github.com/random11235/forecaster-next-gen/issues/481) open and `ready-for-human`, checked with `gh`. |
| 2026-12-23, 8 | Pre-push skips the suite for docs-only pushes | Not built. At `a9ccadb8`, `.husky/pre-push` ran `npm run check` for any commit no remote held. |
| 2026-12-23, 10 | A script to start a throwaway app and shoot a state | Nothing found. |
| 2026-12-23, 11 | Smaller items | None traced. |
| 2026-12-24 review, 5 | Builds against a moving `main` | No issue; the review had judged it too rare. |

- Raised and not built, all open and `ready-for-human` at 03:24 UTC on 2026-12-30: [#675](https://github.com/random11235/forecaster-next-gen/issues/675), [#676](https://github.com/random11235/forecaster-next-gen/issues/676), [#668](https://github.com/random11235/forecaster-next-gen/issues/668) to [#672](https://github.com/random11235/forecaster-next-gen/issues/672).
- The EA's call, put to Ralph at 03:21 UTC: raise two of the ten as issues, the docs-only pre-push skip (every wiki push paid the full check) and the 1x line (a one-line doc change), and leave the rest until one bites again. **Ralph had not decided at 03:24 UTC on 2026-12-30.**
- The subagent's report said [#684](https://github.com/random11235/forecaster-next-gen/issues/684) was `parked` because "bundling or uploading the commits failed". That is the park comment's reason, which the diagnosis of the same hour found wrong; see [factory-timeout-park](factory-timeout-park.md).

## The retro of 2026-12-31: the EA session of 2026-12-30 and 31

- Ralph ran `/retro` on 2026-12-31 at 01:08 UTC in the EA's session `7b9b42be-1f82-47d0-8527-2bf634e29b6c`, on that session itself, which had opened on 2026-12-30. He gave it this: "this agent is confused as to priorities.  We were working on a major feature involving using the new recordings but that seems to have been forgotten.  The board updates are ADCL work  and not the goal, they instead accelerate the other goal"
- At 01:10 UTC he expanded ADCL as "Agentic Development Lifecycle", and at 01:17 UTC he named the goal, as typed: "let's but 639 as the feature milestone/ goal". See [adlc-serves-the-goal](adlc-serves-the-goal.md) and [goal-639-forecast-layout](goal-639-forecast-layout.md).
- What the retro found: the EA spent 2026-12-30 and 2026-12-31 on the agents' environment, and neither its handoffs nor its routine named the feature. The candidates below are the EA's, as it gave them to this page's writer, who did not read the retro's own working.
- The evidence, checked by this page's writer at `random11235/forecaster-next-gen@f4abe027`:
  - "recording" appears zero times in `.claude/ea-wiki/handoff-2026-12-30.md`, `.claude/ea-wiki/handoff-2026-12-31.md` and `.claude/ea-wiki/waiting-on-ralph.md` (`grep -c -i recording`). So does "639".
  - "goal" appears nowhere in `docs/agents/ea.md` (`grep -c -i goal`).
  - `.husky/pre-push` ran `npm run check` for any commit no remote held, a docs-only one included.
- **The owner had not decided on any when this was written.**

| # | Candidate | State on 2026-12-31 |
| --- | --- | --- |
| 1 | The handoff opens with a Goal section. | Undecided. A dated "Goal" note was added at the top of [handoff-2026-12-31](handoff-2026-12-31.md) by the change that added this section; `docs/agents/ea.md` was not changed. |
| 2 | The opening report leads with the goal, and asks if none is named. | Undecided. |
| 3 | A Goal category in the index. | Done by the change that added this section: "Goal" is the first category of [index](index.md), above Handoff, with [goal-639-forecast-layout](goal-639-forecast-layout.md). |
| 4 | ADLC work starts when it unblocks the goal. | Undecided. Recorded as the EA's interpretation in [adlc-serves-the-goal](adlc-serves-the-goal.md). |
| 5 | The "Waiting on you" list holds at most three items, goal first. | Undecided. |
| 6 | An ambiguous request gets one question before any search. | Undecided. The case behind it: "we were developing a feature", which the EA took for tixflow; see [stay-in-this-repo](stay-in-this-repo.md). |
| 7 | Pre-push skips the suite for docs-only pushes. | Undecided, and not built. The same candidate as 8 of the retro of 2026-12-23, listed above under "Earlier candidates not followed up". |

## A lesson from PR #707's review loop (2026-12-31)

Not a retro: a lesson from the three review rounds of [PR #707](https://github.com/random11235/forecaster-next-gen/pull/707), kept here with the other lessons on how the agents work. [goal-639-forecast-layout](goal-639-forecast-layout.md) has the rounds. The source is the EA's messages to Ralph in session `7b9b42be-1f82-47d0-8527-2bf634e29b6c`.

- Round one's Standards review rated "overlapping tests" a medium, under "Keep tests lean" in `CODING_STANDARDS.md`. Ralph said "fix mediums" at 09:07 UTC, and the fix removed three tests as duplicates.
- One of the three was the only test of an acceptance criterion: [#705](https://github.com/random11235/forecaster-next-gen/issues/705)'s case of setups with none costed, where the Cost section says Cost needs a setup. Round two's Spec review caught it. Round two's Standards reviewer thought another test still covered the case, and did not.
- The test went back at `random11235/forecaster-next-gen@7e741faa`, as a second row on the test of no setups at all.
- **The lesson, the EA's own and not a rule of Ralph's:** before a test is cut as overlapping, check each of the ticket's acceptance criteria still has a test. A Standards finding does not weigh the spec, so a fix made on one axis is checked on the other.
- This page's writer found no offer to Ralph of a change to `docs/agents/review.md` or to a skill for it in the EA's messages up to 11:11 UTC.

## A lesson from PR #707's merge (2027-01-01)

Not a retro: a lesson from the merge of [PR #707](https://github.com/random11235/forecaster-next-gen/pull/707), the date-first Milestone forecast layout, kept here with the other lessons on how the agents work. [goal-639-forecast-layout](goal-639-forecast-layout.md) has what followed. The sources are the EA's and Ralph's messages in session `7b9b42be-1f82-47d0-8527-2bf634e29b6c`, and the PR's state read with `gh`.

- On 2026-12-31 at 11:11 UTC the EA told Ralph the PR was ready for his merge, at head `random11235/forecaster-next-gen@7e741faa`.
- At 12:47 UTC he asked for a code review of it. A fresh review of the whole diff found three mediums. At 00:21 UTC on 2027-01-01 he said "ok - fix mediums", and the EA sent a fix agent back to the PR's own branch, `spec/701`.
- At 00:22 UTC the EA's message ended with a "Waiting on you" list whose second item read: "Nothing on the layout PR (#707) until the fix is pushed and checked; I'll tell you when it's ready to merge." The list's first item asked him to merge the wiki's [PR #708](https://github.com/random11235/forecaster-next-gen/pull/708).
- He merged both. [PR #707](https://github.com/random11235/forecaster-next-gen/pull/707) merged at 00:23:15 UTC, at the head from before the fix, with the fix agent's work unpushed. At 00:23 UTC he wrote "708 is merged".
- The three mediums went to a follow-up, [#710](https://github.com/random11235/forecaster-next-gen/issues/710) and [PR #711](https://github.com/random11235/forecaster-next-gen/pull/711).
- **The lesson, the EA's own and not a rule of Ralph's:** once a PR has been reported ready, it stays mergeable in the owner's eyes. A fix found afterwards goes to a follow-up branch and its own PR. If it must go onto the PR's branch, the report says "do not merge yet" in plain words at its top, not in the list at its end.
- This page's writer found no word of Ralph's on the merge, and no offer to him of a change to `docs/agents/ea.md` for it, in the session's messages up to 00:59 UTC on 2027-01-01.

## The retro of 2027-01-01: issue #709 and the `ready-for-human` pile

Ralph ran `/retro` at 01:14 UTC on 2027-01-01, in the EA's session `7b9b42be-1f82-47d0-8527-2bf634e29b6c`, on the session's work "but also on this ticket", [#709](https://github.com/random11235/forecaster-next-gen/issues/709): "709 is a straight-forward ticket.  It doesn't need human intervention.  Why is it caught again?  We have too many tickets like this". The sources are his messages in that transcript; the retro's findings as the EA relayed them to this page's writer, who did not read the retro's report; and [#709](https://github.com/random11235/forecaster-next-gen/issues/709), [#716](https://github.com/random11235/forecaster-next-gen/issues/716), [PR #717](https://github.com/random11235/forecaster-next-gen/pull/717) and the factory's run, read with `gh` between 01:46 and 01:50 UTC.

### The ticket

- [#709](https://github.com/random11235/forecaster-next-gen/issues/709), "Feedback: manual pace visible if reduced in contrast", raised at 00:19 UTC: on the Inputs screen a pace the forecast does not use is greyed and still takes its space.
- The factory's [triage comment](https://github.com/random11235/forecaster-next-gen/issues/709#issuecomment-8268930245) of 00:21 UTC called it presentation only ("No storage or forecast change"), a two-way door, with a blast radius of two files under `src/app/`. It wrote a full brief and still decided `ready-for-human`.

### What the retro found

- **Why it stopped.** `factory/triageBatch.ts` sent to the owner "a change to how a screen looks or works that the design docs don't already cover", and anything triage would have asked him. Triage also took his own earlier tickets, [#429](https://github.com/random11235/forecaster-next-gen/issues/429) and [#432](https://github.com/random11235/forecaster-next-gen/issues/432), which chose the greyed look, as a reason to stop.
- **The pile.** 30 issues were open with `ready-for-human`. Of 13 sampled, the factory's triage had labelled 4. Agents the EA started had labelled 9, under Ralph's account: the EA's standing rule was never to label `ready-for-agent` without his say, and it had no other label to use.
- **The label.** Its definition, "Requires human implementation", fitted none of the 13. It was covering six different things.
- This page's writer counted 29 open with the label at 01:50 UTC, after [#709](https://github.com/random11235/forecaster-next-gen/issues/709) lost it, and verified none of the other figures.

### The candidates and what Ralph decided

| # | Candidate | State on 2027-01-01 |
| --- | --- | --- |
| 1 | Narrow the rule that sends a screen change to the owner. | **Decided**, 01:15 UTC: "yes, label 709 ready-for-agent and fix the triage rules". Built as [#716](https://github.com/random11235/forecaster-next-gen/issues/716) and [PR #717](https://github.com/random11235/forecaster-next-gen/pull/717), merged at 01:45 UTC. |
| 2 | The owner's newer request is a decision, not a conflict. | **Decided**, by the same words. In [PR #717](https://github.com/random11235/forecaster-next-gen/pull/717). |
| 3 | A question gets asked, not parked: the owner's reply sets triage going again. | Not decided: held for him. Not verified that the factory takes triage up again on a reply. |
| 4 | Follow-ups an agent raises go to triage, not to the owner. | Not decided: held for him. |
| 5 | Split the label `ready-for-human`. | Not decided: held for him. |
| 6 | A review finding that removes a test names the test that still covers it. | Not decided: held for him. The lesson of 2026-12-31 above is its case. |
| 7 | A spec's last step retakes its screenshots. | Not decided: held for him. |
| 8 | A report says "ready to merge" or "do not merge yet" at its top. | Not decided: held for him. "A lesson from PR #707's merge" above is its case. |

- At 01:18 UTC he added: "often also it is unclear WHAT is required when a ticket is set for human intervention.  The expected action/ decisions should be very clearly articulated and formatted". That became the Owner action block of [PR #717](https://github.com/random11235/forecaster-next-gen/pull/717); [owner-action-block](owner-action-block.md) has it as a rule for the EA.

### What was done

- **[#709](https://github.com/random11235/forecaster-next-gen/issues/709).** At 01:14 UTC a comment under Ralph's account asked the factory to "Sort it out", and the factory replied that it could not relabel from there. At 01:16 UTC the EA posted a [comment](https://github.com/random11235/forecaster-next-gen/issues/709#issuecomment-8269894082) under his account, "Owner's go-ahead, 2027-01-01: build this as the brief has it", with the brief's own answers to its four questions: an unused pace is not drawn at all; a pace holding a refusal is still drawn in full, unlocked; the tracker's unused pace is hidden too; the section's height changing once is fine. `ready-for-human` came off and `ready-for-agent` went on, and the factory began [run 53067859694](https://github.com/random11235/forecaster-next-gen/actions/runs/53067859694) at 01:16 UTC.
  - Read at 01:50 UTC: the run was still in progress, no PR from a branch `agent/709-…` existed, and the issue carried `enhancement`, `in-progress` and `feedback`.
- **The rules.** [#716](https://github.com/random11235/forecaster-next-gen/issues/716) and [PR #717](https://github.com/random11235/forecaster-next-gen/pull/717), "Triage builds a small screen change without the owner, and a ticket that waits for him opens with what he must do". By the PR's body:
  - A small screen change goes to `ready-for-agent`, with triage's own answers to its questions under "Decided by triage". It is small when it is a two-way door (it "changes no stored shape" and "nothing a later release would have to migrate or undo"), stays in one module and fits one ticket.
  - An issue whose author is the owner supersedes an earlier, closed ticket's choice, or a look a design doc records for a screen.
  - Every `ready-for-human` comment opens with the Owner action block, defined in `docs/agents/triage-labels.md`, and the plan check refuses one that does not. ADR 0006 was amended.
- **Its review.** By the EA's account an independent review found three mediums: "two-way door" not defined, the second rule covering behaviour as well as look, and the clause keeping the hard stops not pinned by a test. They were fixed at `random11235/forecaster-next-gen@6b2366a6`. Three lows are in the PR's body under "Left from review".
- **[PR #717](https://github.com/random11235/forecaster-next-gen/pull/717) when this was written**, read at 01:48 UTC: merged at 01:45:06 UTC as `ce4c10f4`, with [#716](https://github.com/random11235/forecaster-next-gen/issues/716) closed. CI's run on that merge, [run 53071150923](https://github.com/random11235/forecaster-next-gen/actions/runs/53071150923), was in progress.

### What was not proven

- A triage run cannot be made from a PR: triage runs the default branch's prompt. The PR walks [#709](https://github.com/random11235/forecaster-next-gen/issues/709) through the new rules as a reading. The first real test is the next feedback issue after the merge.
- Releasing a ticket whose action is "Decide" still took a comment and two label edits. One step would need a change under `.github/`, which the PR left out.

### After it

- At 01:46 UTC Ralph said: "also, set ready-for-human tickets to triage again, so we can clear some of that backlog". What followed was not known to this page's writer at 01:50 UTC.

## For the next session

- Run the retros due under "No retro on this session's subagents" and add each here as its own section. (Superseded on 2026-12-30: done, as "The two retros of subagents".)
- The session that began at 03:17 UTC on 2026-12-30 had run five subagents by 03:24, and no retro on any. The one-in-five rule makes one due; the park diagnosis and the rebuild of [#684](https://github.com/random11235/forecaster-next-gen/issues/684) are the ones where something had gone wrong. (Read again at 09:30 UTC on 2026-12-30: the session had by then run at least four more subagents, among them the build of [#693](https://github.com/random11235/forecaster-next-gen/issues/693) and the reading of the proof run. This page's writer was given no record of a retro on any of them. The one-in-five rule makes two due; the rebuild of [#684](https://github.com/random11235/forecaster-next-gen/issues/684), with its two undiagnosed failures, and the build of [#693](https://github.com/random11235/forecaster-next-gen/issues/693), with its blocked dispatch and failed worktree, are the ones where something went wrong.)
- When Ralph answers on the candidates of "The two retros of subagents" or on the two earlier ones the EA would raise, add the date and the issue or comment to the row. Until he does, they are offers.
- When Ralph decides on a candidate above, add the date and the issue or PR to its row.
- For the retro of 2026-12-30, read the state of [#684](https://github.com/random11235/forecaster-next-gen/issues/684), [#685](https://github.com/random11235/forecaster-next-gen/issues/685) and [#687](https://github.com/random11235/forecaster-next-gen/issues/687) (a PR or a park) and of [#686](https://github.com/random11235/forecaster-next-gen/issues/686) and [#688](https://github.com/random11235/forecaster-next-gen/issues/688) (Ralph's decision), and add each to its row, dated.
- When a new retro runs, add a section here with its date, session, candidates and their fate, and update the line in [index](index.md).
- When Ralph decides on a candidate of the retro of 2026-12-31, add the date, his words and the issue or change to its row.
- When Ralph decides one of candidates 3 to 8 of the retro of 2027-01-01, add the date, his words and the issue or change to its row. Read the state of the build of [#709](https://github.com/random11235/forecaster-next-gen/issues/709) and add it under "What was done".

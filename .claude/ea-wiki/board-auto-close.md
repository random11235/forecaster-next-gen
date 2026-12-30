# The board's "Auto-close issue" workflow turned off

A record, started on 2026-12-30, of Ralph turning off the project board workflow that closed a spec's tickets early ([#672](https://github.com/random11235/forecaster-next-gen/issues/672)), which tickets were reopened and which were not. Related: [factory-review](factory-review.md), [waiting-on-ralph](waiting-on-ralph.md), [forecast-page-look](forecast-page-look.md), [spec-641-build](spec-641-build.md), [handoff-2026-12-30](handoff-2026-12-30.md), [index](index.md).

## Sources

- [The diagnosis on #672](https://github.com/random11235/forecaster-next-gen/issues/672#issuecomment-8023613031) of 2026-12-24, which names the cause and recommends reopening [#628](https://github.com/random11235/forecaster-next-gen/issues/628) to [#635](https://github.com/random11235/forecaster-next-gen/issues/635).
- GitHub's issue events, and the workflows of each project board read through the GraphQL API, on 2026-12-30 at about 01:45 UTC.
- The EA's session `5d0b3d65-220a-4de3-a913-3f788c0bf530`, which ran from 2026-12-29 into 2026-12-30.

## Turned off (2026-12-29)

- On 2026-12-29 at 05:50 UTC Ralph asked the EA to describe the item succinctly, and the EA gave the steps: only the board's owner could change it.
- At 05:53 UTC he said "it's off, reopen 628 to 635".
- The EA confirmed through the API that day that "Auto-close issue" was off on [project 3](https://github.com/users/random11235/projects/3), the forecaster board. It read the same on 2026-12-30.

## Four reopened, four left closed (2026-12-29)

- The EA reopened [#632](https://github.com/random11235/forecaster-next-gen/issues/632), [#633](https://github.com/random11235/forecaster-next-gen/issues/633), [#634](https://github.com/random11235/forecaster-next-gen/issues/634) and [#635](https://github.com/random11235/forecaster-next-gen/issues/635) at 05:54 UTC on 2026-12-29. They were still open on 2026-12-30.
- It left [#628](https://github.com/random11235/forecaster-next-gen/issues/628), [#629](https://github.com/random11235/forecaster-next-gen/issues/629), [#630](https://github.com/random11235/forecaster-next-gen/issues/630) and [#631](https://github.com/random11235/forecaster-next-gen/issues/631) closed. [PR #656](https://github.com/random11235/forecaster-next-gen/pull/656), merged on 2026-12-24 as `random11235/forecaster-next-gen@f24dcae4` and released as version 6.3.0, had carried their work to `main`. The diagnosis on [#672](https://github.com/random11235/forecaster-next-gen/issues/672) had missed that, and so had the open-items survey of 2026-12-29, which repeated it.
- At 06:36 UTC Ralph asked "what's with 628 through 631?". The EA gave the reason above, and he did not object.

## The fix held (2026-12-29)

- [#645](https://github.com/random11235/forecaster-next-gen/issues/645) merged into `spec/641` at about 06:17 UTC on 2026-12-29 and stayed open. It closed on 2026-12-30 at 01:30 UTC, when [PR #678](https://github.com/random11235/forecaster-next-gen/pull/678) merged to `main`. So did the spec's other six tickets. See [spec-641-build](spec-641-build.md).

## Left open on 2026-12-30

- [#672](https://github.com/random11235/forecaster-next-gen/issues/672) was still open and `ready-for-human` on 2026-12-30, with its cause removed and nothing in the repo changed. Whether to close it had not been put to Ralph.
- A second board, [project 2](https://github.com/users/random11235/projects/2), titled "@random11235's untitled project", still had "Auto-close issue" on. The EA had seen it on 2026-12-29 and did not raise it with Ralph. On 2026-12-30 it held no items, so it could close none.

## For the next session

- Put [#672](https://github.com/random11235/forecaster-next-gen/issues/672) to Ralph: close it, or keep it for a change in the repo.
- Tell Ralph of project 2. If an issue of this repo is added to it, its "Auto-close issue" workflow would close that issue on Done.

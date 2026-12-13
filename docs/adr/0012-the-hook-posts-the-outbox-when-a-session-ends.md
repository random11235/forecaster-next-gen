---
status: accepted
---

# The hook posts the outbox when a session ends

The spec had the recording hook only write the outbox, and the app post it to the tickets when it runs. The local app isn't a background service: people start it by hand. So a developer who rarely opens it would leave records counted on their machine only, and the forecast would read their tickets as unmeasured. [#495](https://github.com/random11235/forecaster-next-gen/issues/495) found what the hook can rely on: a `SessionEnd` hook gets 1.5 s by default and is then cancelled, an entry's own `"timeout"` (up to 60 s) lets it run that long and Claude Code's exit waits for it, and the hook may use the network (not documented either way). So the hook posts the outbox itself, within a time limit, and whatever it can't post waits for the next session's end or for the app. We chose this because the hook runs every time a developer works, on every machine that records, and every token is to be counted once, never twice and never lost.

## The rule

No code does this yet. The build implements it and writes it into [`cost-usage-records.md`](../design/cost-usage-records.md), with the rules of ADRs [0008](0008-transcripts-are-read-strictly-and-held-not-guessed.md) to [0011](0011-shared-usage-is-spread-over-its-parents-finished-leaves.md).

- **The hook writes, then posts.** When a session ends, the hook records its turns in the outbox, as ADRs 0008 to 0010 say, and then posts every record waiting there, oldest first, not only its own. A record leaves the outbox once its tracker has accepted the comment.
- **Within a time limit.** The entry the app installs in Claude Code's settings carries `"timeout": 10`. The hook starts no post after 5 s from its start, and gives up on any one post after 3 s, so it ends inside the entry's 10 s. Records it didn't reach stay in the outbox. The hook never fails the session: whatever goes wrong, it exits with 0 and writes what went wrong into the outbox for the page.
- **A record keeps its run id until it's posted.** The run id `<session id>/<uuid>` is given when the record is written to the outbox, not when it's posted. A post whose answer never arrived may have reached the ticket, so the next try may post the same record again. The copy has the same run id, and #451's rule counts a run id once, so posting again never counts twice. The same holds where the hook and the app post at once.
- **The app posts too.** It posts the outbox when it starts and whenever a record arrives while it runs, as the spec had, and the sweep's records ([ADR 0010](0010-each-response-is-counted-once-whichever-recorder-saw-it.md)) go out that way.
- **The recording token.** The hook reads the recording token where the app keeps it, in the OS keychain through `secrets/`. Where it can't (a locked keychain, a Linux session with no secret service), it posts nothing and leaves the records for the app.
- **A refused post stays.** If the tracker refuses the recording token, the hook stops posting until the next session's end. If it refuses one ticket (the ticket is gone, or the token can't comment on it), that record stays in the outbox and the others go on. Nothing removes a record from the outbox except its post being accepted, or someone removing it from the page.

### What the Recording usage page says

The page is [#494](https://github.com/random11235/forecaster-next-gen/issues/494)'s: each state shows only what's left to do, why before how. Where records are posted is one line of its checklist, and says one of these:

| Case                                                      | The page says                                                                                                                                                          |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The outbox is empty                                       | "Every record is on its ticket. Last posted 14:02." Nothing to do.                                                                                                     |
| Records waiting, the last try couldn't reach the tracker  | "3 records are on this machine only: GitHub couldn't be reached at 14:02. They post when a session ends or this app starts." With **Post now**.                        |
| Records waiting, the tracker refused the recording token  | "3 records are on this machine only: GitHub refused the recording token at 14:02." The token step opens again, to give a new one.                                      |
| Records waiting, the hook couldn't read the token         | "3 records waited for this app: the hook couldn't read the recording token from the keychain at 14:02." Shown only while they wait; the app posts them when it starts. |
| A ticket refused its record                               | "1 record can't be posted: #214 answered 404." Listed by ticket with the tracker's answer, each with **Post again** and **Remove**.                                    |
| The installed hook entry has no `timeout`, or a lower one | "The hook has only 1.5 s to post, so records wait for this app." The install step opens again, previewing the corrected lines.                                         |

## Considered Options

- **The hook only writes, the app posts** (the spec's route). Not chosen: a developer who rarely opens the app leaves their records counted on their machine only, and nothing on the forecast says so.
- **A small daemon apart from the app.** Not chosen: a second program to install, start at login, update and remove on macOS, Windows and Linux, to do what the hook can do at the moment it makes the records.
- **A Claude Code skill that queries tickets and adds their records.** Not chosen: it posts only when someone remembers to run it, as the app does when someone opens it, and its own run spends tokens the hook would then record.
- **The app starting at login.** Not chosen: a login item on three systems, and a local server running for every developer who turned recording on, most of whom never look at a forecast. It is still open to a developer who wants it, and changes nothing here.
- **The hook handing its posts to a detached process**, so that exit doesn't wait. Not chosen: whether Claude Code ends a cancelled hook's children isn't documented or tested, so the time limit would be a guess. If a later look shows a child survives, this can replace the wait.

## Consequences

- Claude Code's exit waits for the posts: one comment per ticket the session worked on, usually under a second, at most the entry's 10 s when the tracker is slow. Offline, a post usually fails at once, as the tracker's name can't be resolved.
- Records reach their tickets when the session ends, or, offline, when the next session ends online or the app starts. A developer who stops using Claude Code on a machine and never opens the app leaves what's in its outbox unposted, and the page can't tell anyone who doesn't open it.
- A post whose answer didn't arrive can leave the same record on its ticket twice. It is counted once, by its run id, but shows as two comments.
- A session the hook missed (ADR 0010's crashed, `--bare`, untrusted or managed sessions) is still recorded only by the sweep, when the app starts. The hook posts the outbox but doesn't sweep.
- The hook reads the recording token at every session end. It was on the machine already, in the keychain, and only the hook and the app read it.
- An entry installed without its `timeout`, or edited down since, has 1.5 s, which posts little or nothing: the records wait for the app, and the page says so.

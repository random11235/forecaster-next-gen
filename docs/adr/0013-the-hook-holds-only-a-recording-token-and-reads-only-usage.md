---
status: accepted
---

# The hook holds only a recording token, and reads only usage

The recording hook runs at the end of every Claude Code session on the machine, and since [ADR 0012](0012-the-hook-posts-the-outbox-when-a-session-ends.md) it posts to the tracker with nobody watching. [`architecture-security.md`](../design/architecture-security.md) gives the ticket connection read-only access and keeps tokens in the OS keychain, and the Connect step promises that nothing is written to the tracker by the connection. So posting gets its own token, the **recording token**: one that can comment on the connected repo's or project's tickets and do little else. The hook never uses `gh`'s sign-in. The hook lives in the user's own Claude Code settings, never in a repo. It reads only the usage fields of transcripts and posts only usage records. We chose this because the hook acts for every session the developer runs, so what it can reach should be only what recording needs.

## The rule

No code does this yet. The build implements it and writes it into [`architecture-security.md`](../design/architecture-security.md) and [`cost-usage-records.md`](../design/cost-usage-records.md).

- **Two tokens, each with one job.** The connection's token stays read-only, as `architecture-security.md` and the Connect step have it: it never posts, even where it could. Posting uses the recording token alone, which the page asks for only for a team connected to a tracker. A team that forecasts by hand has no tickets, so the page never asks it for a token. The page refuses a recording token that is the connection's own token. Each developer who records makes their own recording token, so each record is posted as the developer whose session it counts, and no token is handed round the team. If the connection's token were used to post, it would have to be able to write, and the connection's read-only promise would end.
- **What the recording token may be.** It needs the narrowest grant the tracker offers that lets it comment on tickets. The page asks for that grant and says what it allows:
  - **GitHub:** a fine-grained token for the connected repository only, with Issues: Read and write, and an expiry. GitHub has no permission that allows commenting alone. Issues write also lets the token edit, label and close issues in that one repo, and the page says so. The page takes only a token whose prefix is a fine-grained token's (`github_pat_`), so it refuses classic tokens (`ghp_`), OAuth tokens such as `gh`'s (`gho_`), which carry every repo their user can reach, and GitHub App tokens. The page can't see which repos a fine-grained token covers, so it asks for one repo and trusts the answer. Where a developer can't make a fine-grained token for the repo (an organisation that blocks or hasn't approved them, an outside collaborator on a private repo, a GitHub Enterprise Server older than 3.10), the page says so, and records wait in the outbox until an organisation owner allows one.
  - **Jira:** a scoped API token that expires, with Atlassian's comment-writing scope and only the read scopes the comment endpoint needs. The build takes the exact list from Atlassian's docs. Like the connection's token, it is sent with its account's email, through Atlassian's gateway (`api.atlassian.com`).
- **Never `gh`'s sign-in.** Neither the hook nor the app reads `gh`'s token, runs `gh`, or falls back to either when there is no recording token. `gh auth login` asks for `repo`, `read:org` and `gist` by default, so its token can push code, delete branches and change settings in every repo its user can reach. With no recording token, records wait in the outbox, and the page asks for one. The command-line recorder (`scripts/recordUsage.ts`) still posts through `gh issue comment`: someone runs it by hand with credentials they chose, and the factory runs it with a job's token. Moving the factory's recording is out of the spec's scope.
- **Where the recording token lives.** It lives in the OS keychain, through `secrets/`, keyed by team, under a keychain service of its own, apart from the connection's tokens. The hook reads only that item, never the connection's. The keychain doesn't enforce this, as the hook and the app run under the same Node: the hook's code does. The recording token is never written to Claude Code's settings, the hook script, the outbox, an environment variable, a command line (which other processes can read), a log or the page. It is sent only in the `Authorization` header to the tracker's API host: GitHub's for the connection, or Atlassian's gateway.
- **What the hook may read.** The hook may read:
  - the `SessionEnd` input on its stdin;
  - transcripts and `agent-<id>.meta.json` files under Claude Code's projects folder, reading only the fields ADRs [0008](0008-transcripts-are-read-strictly-and-held-not-guessed.md) and [0009](0009-a-turn-finds-its-ticket-from-what-is-on-disk.md) name, never a message's content;
  - the session folder's `remote.origin.url`, through `git config --get` alone. `git config` doesn't run the repo's hooks or `fsmonitor`, so a cloned repo can't use it to run its own code. Where git refuses a repo owned by another account (`safe.directory`), the session has no origin, and its turns name no team's ticket, as any session outside a connected repo;
  - the app's list of each team's connected repo or Jira project keys, and the Jira site's cloud id, which the app writes beside the outbox for the hook. Like the token's read in ADR 0012, this widens what `scripts/` may import, and the build writes it into [`architecture-dependency-rules.md`](../design/architecture-dependency-rules.md);
  - the outbox;
  - the recording token.

  It writes only the outbox. The sweep in the app reads the same files. Nothing the hook reads leaves the machine except the records' fields, the ticket each is posted to, and the recording token, to the tracker.

- **What the hook may post.** The hook may only create a comment holding one usage record, on the ticket the record names, in the repo or Jira project the team connects. It makes one kind of request: `POST /repos/<owner>/<repo>/issues/<n>/comments` on the connection's GitHub API host, or `POST /rest/api/2/issue/<key>/comment` through Atlassian's gateway for the connection's site (`https://api.atlassian.com/ex/jira/<cloud id>/…`, the cloud id the app keeps for it, so the hook makes no lookup of its own). The repo, project, site and host come from the connection, never from the transcript. A branch that names a ticket only chooses the number or key within that repo or project. It reads no tickets and calls nothing else.
- **The hook lives at user level only.** The app installs the hook's entry in `~/.claude/settings.json` (under `CLAUDE_CONFIG_DIR` where that is set), and never writes into a repo's `.claude/settings.json`. Each developer turns recording on for themselves, with one click that covers every connected repo on their computer.
- **The script, and what stops a tampered copy.** The app writes the hook's script into its own data folder for the user. On macOS and Linux the folder and script are writable only by the user (mode `0700`). On Windows the folder is in the user's `%LOCALAPPDATA%`. The app rewrites the script from the copy inside the app at every launch. The entry names Node by the absolute path the app runs under, and the script by its absolute path, so no `node` found on the session's path, or in a repo the session opens, runs in its place. The app keeps the sha256 of the script it last wrote. At launch, before rewriting it, the app compares the script on disk with that sha256:
  - If they differ, the page says the script was changed since the app wrote it, and when the app found the change.
  - If the folder or script can be written by other users, the app tightens it. If it can't, the page says so and the install step opens again.
  - If the Node the entry names is gone, the install step opens again.

  The page's details show the script's path and its sha256. Between launches, anything running as the user could change the script, but such a program could as well edit `~/.claude/settings.json` or the user's shell profile. The hook guards against other accounts on the machine and against repos, not against the user's own programs.

## Considered Options

- **The connection's token posting records too, where it can write.** Not chosen: Connect promises that the connection writes nothing, and the forecast's reads would then run with a token that can write, for every team that records. Two tokens cost one more step on the page, once.
- **Posting with `gh`'s sign-in, where `gh` is signed in.** Not chosen: its token can do whatever its user can, in every repo, and the hook would hold it at the end of every session. A fallback to it would make the recording token optional in practice, as the page couldn't tell anyone which token posted.
- **A classic token with the `public_repo` or `repo` scope.** Not chosen: each covers every repo of its kind that the user can reach, not one.
- **The hook entry at project level too**, committed in the repo's `.claude/settings.json`. Not chosen:
  - It reaches teammates whose machines have no app, where it points at a script that isn't there.
  - It changes the team's repo.
  - It would teach teams to trust hook commands that arrive by `git pull`.
- **No check of the script on disk**, since the app rewrites it at each launch anyway. Not chosen: a change would vanish at the next launch without anyone knowing it ran. Comparing costs one hash, and the page shows it.
- **The hook checking its own sha256 before it runs.** Not chosen: a tampered script would skip the check.
- **The entry running `node` from the path.** Not chosen: which `node` runs would depend on the session's path, which a repo's tooling can change, and on Windows some shells look in the current folder first, so a repo could put its own `node` there.

## Consequences

- A team that records has two kinds of token: the connection's, and a recording token for each developer who records, stored on each machine they record on.
- On GitHub, the recording token can also edit, label and close the connected repo's issues, because GitHub offers nothing narrower. The page says so when it asks for the token.
- A recording token that expires stops posting. The tracker refuses it, and ADR 0012's page opens the token step again. Records wait in the outbox until then.
- Recording needs a developer to turn it on, each on their own machine. A team can't turn it on for everyone through the repo.
- A Node version manager that removes the Node the app ran under stops the hook until the app is started again and the entry is installed again. Until then, sessions are recorded by the sweep when the app starts.

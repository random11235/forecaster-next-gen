# Spec: the factory revises its PR (#477)

**Proposed, not built.** This is #477 written up as a spec, as the ticket asks, for the owner to publish as a spec issue and split into its tickets. Nothing here runs yet. Until it does, [`factory.md`](factory.md) and [`factory-questions.md`](factory-questions.md) say what the factory does.

## Problem

When a review asks for changes on a factory PR, nothing acts on it. PR #476 (for #475) got a review opening _"Changes requested: provider ordering"_ and two line comments, and no agent saw any of them:

- A question (`@claude`) only reads: its tools are Read, Grep and Glob, and it makes no commits.
- The gate (`factory/factoryGate.ts`) skips a ticket with an open PR, so labelling the ticket `ready-for-agent` again builds nothing.
- `factory.yml` has no `pull_request_review` trigger.

Today the only fix is to close the PR and build again from scratch, and that build's prompt never sees the review.

GitHub's "Request changes" state can't be the trigger. The factory opens PRs with `FACTORY_TOKEN`, the owner's token, so the owner is the PR's author, and GitHub won't let a PR's author request changes on it. #476's review shows as COMMENTED.

## What changes

A **revise** builds again on a factory PR's own branch, `agent/<n>-<run id>`. Its prompt gives the PR's reviews as the work. It uses the same `build`, `check` and `publish` jobs as a build, but pushes to the PR's branch instead of opening a PR.

### What starts a revise

Only someone with write access starts a revise, the same as a build. The gate reads their permission (`collaborators/<login>/permission`, admin or write) for both routes. An author association of `COLLABORATOR` isn't enough, because it covers read and triage collaborators too. There are two routes:

1. **The `revise` label on the PR** (`REVISE_LABEL` in `factory.yml`'s config). GitHub sends it as `pull_request_target` `labeled`, which runs from the default branch. Every job's `if` must name its event as well as its label, so a `ready-for-agent` or `needs-triage` label on a PR still starts nothing.
2. **A submitted review whose summary mentions `@claude`** (`pull_request_review` `submitted`), whatever its state. GitHub runs that event from the PR's merge ref, like a line comment. So `factory-relay.yml` takes it as well: holding no permissions, it uploads only the review's id, in an artifact named apart from a line comment's (`review`, not `review-comment`). `factory.yml`'s `workflow_run` tells the two apart by that name, fetches the review by its id, and decides from what the API says: the reviewer's permission, the mention, and the PR. A PR with a merge conflict starts no merge-ref run, so a review on such a PR starts nothing. Use the label there.

A review's line comments each also fire `pull_request_review_comment`. A line comment that belongs to a review whose summary mentions `@claude` (its `pull_request_review_id`) is part of that revise, so it asks no question. Without this rule, one review would start a revise and a question for every line comment, all running at once.

A conversation comment or a line comment that mentions `@claude` stays a **question**, as now. The ticket also offers "a PR comment" as a trigger. This spec drops it, because every `@claude` comment on a PR is already a question. To revise from a comment, submit it as a review (Files changed → Review changes → Comment) or add the label. This keeps the question path exactly as it is.

### Which PRs it revises

A PR qualifies only if it is open, its head is this repo's `agent/<n>-<run id>`, and its base is the default branch. Ticket `<n>` comes from the branch name. Anything else is refused with a factory comment on the PR saying why. That covers a fork's PR, a spec's PR from `spec/<n>`, and a person's own branch. Revising a spec's PR is out of scope: a spec's tickets merge into `spec/<n>` without a PR of their own, and the spec's PR is the owner's to fix by hand or through a new ticket.

### The gate

`admit` gets a `revise` trigger and a `revise` kind: `{ kind: 'revise'; ticket; pr; branch; title }`. The rules:

- Its ticket is closed: skip.
- The PR isn't the factory's, as above: refuse, saying why.
- Otherwise: revise the PR the trigger named. This is the case the ticket asks for: "this ticket has an open factory PR: revise it".

A `ready-for-agent` label or a dispatch on a ticket with an open PR is still skipped, and its notice now says how to revise that PR.

**Concurrency.** A revise never runs alongside a build or another revise of the same ticket. The run-level group can't enforce that directly: a label's or a relay's event names the PR, not the ticket, and a workflow expression can't take `<n>` out of `agent/<n>-<run id>`. So the run a trigger starts only gates. Once it knows the ticket, it dispatches `factory.yml` with `issue=<n>` and `pr=<PR>`, using its `GITHUB_TOKEN`, as `publish` dispatches a spec's next run. That dispatched run sits in the ticket's own group, `issue-<n>`, and does the revise. Its gate checks the dispatch again, the way it checks a chained run.

### The prompt

A new module, `factory/factoryRevise.ts`, writes it:

- `/implement <n>`, then the factory's rules (`factoryRules` in `factory/factoryTicket.ts`, which takes a build or revise mode, so the rules keep one owner), with three changes: build on the branch as it stands; the `<review>` block is the work, and the `<ticket>` block is context for it; and end with a `<pr-body>` that says what this revision changed, not what the whole PR does.
- The `<ticket>` block, the same as a build's. A spec's ticket never reaches here, so there is no `<spec>` block.
- The `<review>` block: the reviews' summaries, then the line comments, each comment with its file, line and diff hunk, formatted as a question's prompt already formats them (`factory/factoryQuestion.ts`). The ticket cites #478 for "the reviews' summaries and line comments". Questions already get line comments, so #478 may add only the summaries. Only text from the owner and collaborators is included (`factory/factoryTrust.ts`), and none of the factory's own comments. The comments included are those made after the branch's last push, plus every line thread still unresolved (GraphQL `reviewThreads.isResolved`). Comments older than the last push that are already resolved were dealt with by an earlier revise, and are left out.

A review with an empty summary and no line comments leaves nothing to do. A revise with an empty `<review>` block is refused with a comment.

### Build, check and publish

- **`start`** takes `revise` off the PR, if it was there, and comments the run link on the PR, carrying the mark. It leaves the ticket's labels alone. The ticket kept `in-progress` when its PR opened, and taking that off and adding it back would restart its cycle time ([`issue-tracker.md`](issue-tracker.md#ticket-lifecycle)).
- **`build`** checks out the PR's branch at its current tip, not the default branch. It records that tip as `base`, and the `.github/` check and the tree check (`factory/factoryTree.ts`) read from there. It runs the agent in the same sandbox, on the revise prompt.
- **`check`** is unchanged: `npm run check` on exactly the commits built.
- **`publish`** pushes the branch without force. If the branch moved since `build`, the push is refused and the revise is parked. Instead of opening a PR, it comments the agent's `<pr-body>` on the PR, under the mark and a `Revised:` line. The PR's own body stays as it is.
- **The PR's CI.** A push made with a job's `GITHUB_TOKEN` starts no workflow, so the push alone leaves the PR's checks on the old commit. `publish` therefore dispatches `ci.yml` on the branch with `actions: write`, which means `ci.yml` gains `workflow_dispatch`. Widening `FACTORY_TOKEN` to Contents write so its push starts CI would let a leaked copy push, which is the reason that token holds only Pull requests write. Three caveats:
  - It's unverified whether a dispatched run's checks show on the PR and satisfy its required checks. The ticket that adds the dispatch confirms this first, on a test PR.
  - A dispatch runs the branch's own `ci.yml`, so a PR branch cut before `workflow_dispatch` lands can't be dispatched. Its revise says so in its comment.
  - The dispatched run tests the branch's head, not the merge ref a `pull_request` run tests.
- **`park`**, on a failed revise, comments why on the PR, with the run link. The PR, its branch and the ticket's labels stay as they were. Adding the label or submitting a review again retries it.

Every step here is either the build's own step, run on a different branch, or a new step that only writes to the PR. Commenting on a PR, or taking a label off it, needs `pull-requests: write`, not `issues: write` (see `reply` in `factory.yml`). So `start`, `publish` and `park` each gain that permission, and `factory/test/workflowPermissions.test.ts` pins it for them.

## Tickets

In order. Every ticket that changes `.github/` has to be built locally: `publish` in `factory.yml` refuses a branch that changes it.

1. **#478**: a review's line comments reach the prompt, formatted for a question. The revise prompt reuses this.
2. **The gate's revise case**: the `revise` trigger and kind in `factory/factoryGate.ts`, how a factory PR is identified, and the skip notice that points to revise. Factory-only, with tests.
3. **The revise prompt**: `factory/factoryRevise.ts`, which picks the reviews and threads and writes the rules. Factory-only, with tests.
4. **The triggers** (local): `REVISE_LABEL`, `pull_request_target` `labeled` and every job's `if` to go with it, `factory-relay.yml` taking `pull_request_review` `submitted` in its own artifact, the line-comment rule for questions, the reviewer's permission check, and the dispatch into the ticket's concurrency group.
5. **Build on the PR's branch, push without opening a PR, and dispatch CI** (local): the `build`, `publish` and `park` changes, their `pull-requests: write`, `ci.yml`'s `workflow_dispatch`, and the check that its runs count as the PR's checks.
6. **Docs**: move this spec's behaviour into `factory.md` and `factory-questions.md`, then delete this file. `factory.md` is near the 5,000-token limit, so this splits it by heading, as revise gets a page of its own the way questions have.

#477 closes when the PR carrying this file merges. The spec issue published from this file takes over from it.

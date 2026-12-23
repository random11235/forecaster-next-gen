# Glossary

## Forecasting a milestone

**Milestone**: the body of work the EM forecasts a finish date for.
_Avoid_: project, release, epic

**Start date** (of a milestone): the day the EM says work on the milestone starts, which the forecast counts from instead of today until it has gone by; once it has, the forecast counts from today, as tickets remaining are today's. Periods are laid from it. Pace counts finished tickets whenever they finished, before it too.

**Tickets remaining** (of a milestone): the whole tickets left to do: the open leaves its tracker query matches now, when the team has a connection, else the count the EM types.

**Ambiguity** (of a milestone): how well the EM judges the milestone's work is understood: low, medium or high, each with a range its growth is drawn from.
_Avoid_: uncertainty, confidence (the forecast's "85% confident" is its confidence)

**Growth** (of a milestone): how many times its tickets remaining the milestone's work ends up, drawn in each trial from the range of its ambiguity.
_Avoid_: split rate, scope creep

**Cadence** (of a milestone): how many days one of the team's periods lasts. A milestone has one, which its pace is per period of.

**Period**: one stretch of a milestone's cadence, which the screens call a week at 7 days and a sprint at any other length.

**Pace**: the tickets the team finishes per period of the milestone's cadence, which the EM gives as a range or as typed counts, or which follows the tracker. The pace the Inputs screen shows is the pace the forecast uses.
_Avoid_: velocity, throughput

**Typed counts** (of a milestone): the tickets the team finished in each of its past periods, oldest first, as the EM types them. They are counts of periods at its cadence, so a cadence change clears them, saying so.

**Source** (of a value): where tickets remaining, pace or an agent setup's usage per ticket comes from: the tracker, which the value follows, updated on each read (for usage, measured from usage comments); or the EM, typed (for pace, typed counts or a range; for usage, four ranges). Each source's value is kept while another is used. Nothing the tracker reads is accepted into a typed value: a typed value it reads differently carries a chip offering to follow it.
_Avoid_: accepted value, measured copy

**Capacity** (of a period): how much of the team's usual capacity it has, as a percentage: 100% is a usual period. It belongs to the team, not the milestone.
_Avoid_: headcount, availability, allocation

**New usual**: a lasting capacity change that the pace has caught up with, because every period the pace comes from falls after it. Accepting it ends the change, so it isn't counted twice.
_Avoid_: rebaseline, new normal

**Pace trend** (of a milestone): the counts in its pace window, typed or the tracker's, drawn as bars with the straight line that fits them best, for the EM to read; the forecast doesn't use it. Not the trend of forecast dates over time.
_Avoid_: trend line, pace slope

**Pace basis** (of a milestone): whose finished tickets the tracker's pace counts: the milestone's own, its query's, or its comparable work's. Pace has one basis at a time; the other is shown beside it, never mixed into it.
_Avoid_: pace source (a value's **Source** is the tracker or the EM)

**Pace window** (of a milestone): the periods its pace is drawn from: every typed count, or, following the tracker, up to the 8 most recent whole periods from the first in which its pace basis finished a ticket (to the last, for **Comparable work** with no open tickets), less any the EM's applied pace action leaves out. Every pace the app shows of a basis, on any screen, is over this window. Counts outside it are kept, so undoing the action brings them back.

**Skipped period** (of a milestone): a period of the tracker's that the EM leaves out of pace, such as a holiday week, named by the date it starts on. It belongs to the milestone, so it outlasts reads, and the pace window reaches further back past it; counting it again brings it back.
_Avoid_: excluded week, ignored sprint

**Pace pattern** (of a milestone): the shape the tool names in the counts in its pace window, typed or the tracker's, at a cadence of 7 days or more: Steady, Lumpy, Speeding up, Slowing down, Stepped up, Stepped down, Good and bad spells, or One odd week (or sprint). It names the shape and its direction with the team's numbers, never a cause. A step offers to count pace from it, and one odd period to leave it out.
_Avoid_: team change (names a cause), pace trend (the bars and their line)

**Trial**: one simulated future of a milestone: its tickets remaining, grown by a drawn growth, worked through at a pace drawn period by period. The screens call trials simulations; the engine says trial, and keeps simulation for the whole run of trials.

**Forecast ledger** (of a team): every forecast the team has been shown, each a forecast log of its case, its result (the case's hash among it), when it was logged and the release that made it, oldest first; the app only ever adds a log, never changing one, and only the web build's bound drops the oldest; re-running a log's case alone gives its result again.
_Avoid_: history, audit log

## Costing a milestone

**Cost** (of a milestone): what AI agents would bill to build every ticket in a trial, drawn in each trial beside its date and read at the same confidence. It never changes the date.
_Avoid_: budget, people cost

**Agent setup** (of a team): a harness, a model and an effort level the team's tickets could be built with, such as Claude Code · Opus 5.5 · medium. It belongs to the team. A milestone is costed with one of them, the costed setup, and each other setup is shown as how much more or less it would bill.
_Avoid_: combination, config, agent (alone)

**Costed setup** (of a team): the one agent setup, picked by the EM, that the Milestone forecast's cost uses. There may be none, and then the forecast shows no cost.
_Avoid_: default setup, active setup

**Usage per ticket** (of an agent setup): the tokens of each kind (input, output, cache write, cache read) a milestone's tickets take on average to build with it, given as a range for each kind. It is an average, not any one ticket's usage: a heavy ticket and a light one even out, but the average itself is uncertain. It belongs to the setup, not the ticket, since harness, model and effort each change it.
_Avoid_: cost per ticket (that is usage priced)

**Usage record**: one line in a developer's computer's ledger, giving the tokens of each kind one model response used (or, where a step of it ran on another model, such as an advisor's, one model's share of it), with its harness, model, effort (or none), when it happened and the ticket its branch names, or none. A record with no ticket counts as usage on that computer alone and is never posted; a ticket's records reach it summed as **Usage comments**.
_Avoid_: ledger entry, usage log, telemetry

**Ledger** (of a developer's computer): every **Usage record** that computer recorded, one per model response and model, kept by the month each response happened in and only ever added to. It is the memory of which responses were recorded: a response already in it is never recorded again, whichever session or recorder sees it next.
_Avoid_: outbox (what waits to post), forecast ledger (the team's logged forecasts), usage log

**Cursor** (of a session): how far into its transcripts the recording of a session has read. Each recording of the session reads only past it, and moves it on past what was read.

**Held turn**: a response in a transcript that recording can't read, because a field it reads is missing or isn't what it expects. It isn't guessed at or skipped: the session's **Cursor** stops before it, and each later recording tries it again, so a release that reads it records it while the transcript is still on disk. A subagent's turns are held too where its meta file can't tell which worktree branch it ran on. Not a line that isn't JSON, which is skipped and counted as lost.

**Sweep**: the app's recording of the sessions still on disk with responses past their **Cursor**, as when a session's end never ran its hook, under the same rules as the hook.

**Usage comment**: a comment on a ticket giving the tokens of each kind one run, or one part of a session, used per model on that ticket, with its harness, model, effort (or none) and run id: summed from that session's **Usage records**, or a whole run from the command-line recorder; a comment for a whole run stands only where no part of its session has one. A **Finished** ticket's comments, and on the computer that wrote them its **Usage records** not yet posted, summed with any shares of its parents' **Shared usage**, are its measured usage, counted toward the **Agent setup** they match exactly, or toward none where they span more than one model (each comment's being the one it used most tokens of) or effort, a comment naming no effort judged by its model alone; a finished ticket with neither is unmeasured, never zero.
_Avoid_: usage record (one ledger line), record (alone), usage post

**Outbox** (of a developer's computer): the **Export queue**, the **Export log**, and what went wrong at each poster's last try, and each ticket that refused its comment, for the Recording usage page. Which responses were recorded is the records' own memory, not the outbox's.
_Avoid_: queue, spool, pending comments

**Export queue** (of a developer's computer): the **Usage comments** exported from that computer's **Usage records** and waiting to post to their tickets, oldest first. A comment leaves it only when its ticket accepts it, or the developer removes it from the page.

**Export log** (of a developer's computer): beside each month of its **Ledger**, each **Usage comment** that month's records were exported as: its run id and the records it summed. A record named in it is never exported again, and this computer counts a comment it names nowhere beside its records.

**Recording token** (of a developer, for a team): the token the recording hook and the app post **Usage comments** from the **Outbox** with, to the connected repo's or Jira project's tickets, kept in the OS keychain apart from the connection's own token, which never posts. It has the narrowest grant the tracker offers that lets it comment: on GitHub a fine-grained token for that one repo with Issues write, on Jira a scoped API token that can comment, never `gh`'s sign-in ([ADR 0014](docs/adr/0014-the-hook-holds-only-a-recording-token-and-reads-only-usage.md)).
_Avoid_: write token, posting token

**Shared usage** (of a parent): the usage comments on a ticket with leaves beneath it, such as a spec whose orchestrator ran on its branch. They are spread evenly over all its finished leaves, with comments of their own or without, each leaf taking a share of each comment as one of its own. Until a leaf finishes they are unspread: in spent so far split evenly over all its leaves, each milestone taking its own leaves' shares, in no usage per ticket ([ADR 0012](docs/adr/0012-shared-usage-is-spread-over-its-parents-finished-leaves.md)).
_Avoid_: overhead, orchestration usage, spec usage

**Pricing plan** (of an agent setup): how it is billed, one way per setup: metered, per token at its model's prices; or subscription, a fee per seat per month for a fixed number of seats, costed over the months from the start date to the finish, part months by their days, whatever the team's capacity.
_Avoid_: tier, billing mode

**Spent so far** (of a milestone): what it has cost so far, labelled estimated. Metered: its finished tickets with usage comments priced from them at today's prices, and the rest counted times what each ticket left costs in the forecast, plus its leaves' shares of any unspread **Shared usage**, priced from its comments; known only when the tracker gives the milestone's finished tickets. Subscription: seats × fee × the months from the start date to today.
_Avoid_: actual spend, burn

**Price** (of a model): what one million tokens of each kind (input, output, cache write, cache read) cost with it, in the team's chosen currency, US dollars by default. It belongs to the model, so every setup using the model shares it. Each follows the published price, with the date it was last seen, or is typed by the EM.
_Avoid_: rate card, cost per token

## Exporting figures

**Export** (of a team): the milestone's figures as the Milestone forecast shows them (its finish date at each confidence level, tickets remaining, tickets finished), with the names that tell them apart, given out for a spreadsheet or a metrics platform the team runs, as a file downloaded from the Export page, and, once the EM turns it on in the installed app, sent to the platform's endpoint. It carries figures, never a ticket's title, a person, a computer or a session. Not the **Export queue** or **Export log**, where a developer's **Usage records** are exported as **Usage comments** to their tickets.
_Avoid_: dashboard, report

## Connecting a tracker

**Connection** (of a team): the one tracker, GitHub or Jira, and the one repo or Jira project in it, that the team's tickets are read from; nothing is written back.
_Avoid_: integration, sync, account

**Milestone query**: the query, in the connected tracker's own language (a GitHub search, or JQL on Jira), that picks out a milestone's tickets within the team's connection. The milestone is whatever it matches now, so it picks tickets by what they belong to (epics, milestones, fix versions), not by a state they move through, such as a triage label. The EM writes it by picking epics, labels and milestones (fix versions on Jira), joined with OR, or by editing it by hand; a picked epic stands for every leaf beneath it, through any sub-epics.
_Avoid_: selector, filter, scope

**Comparable work** (of a milestone): recent work like the milestone's in type, capacity and ambiguity, picked out by a second, optional query the EM writes as the milestone query is written. Once added, it is the pace basis when its pace window holds at least as many periods as the milestone's own: pace comes from its finished tickets alone, and the milestone's own count only if the EM picks the milestone in it. Giving fewer, or none finished in the periods read, the milestone's own is the basis instead, and the pace says so. Once its latest read has no open tickets, as when it is a closed epic, its pace stops at the period of its last finished ticket: the quiet periods after it aren't counted. KTLO usually isn't comparable work.
_Avoid_: reference class, team throughput

**Setup draft** (of a team): what the EM has chosen in the setup steps and not yet applied: queries and their reads, kept apart from the saved ones until "Use these", and thrown away by Cancel. While setup is open, the steps show it; the Milestone forecast screen never does.
_Avoid_: pending changes, staging

**Target** (of the team's queries and reads): which of them a screen reads and saves: current, the setup draft over what's saved while setup is open, otherwise what's saved, which the setup steps use; or saved, what's saved only, which the forecast uses. A skip or a renamed milestone changes saved, then current wherever the steps' own still need it.
_Avoid_: layer, overlay, view mode

**Leaf**: a ticket in the tracker with no children of its own: never a pull request, a parent, an epic, or a story with subtasks. Only leaves count, as remaining or finished.
_Avoid_: child ticket, work item

**Reading** (of a value): what the tracker's last read gives for a value that can follow it, tickets remaining or pace, whether or not the value follows it; marked incomplete when the tracker gave only part of what its query matches.
_Avoid_: measurement, sync result

**Reads differently** (of a typed value): its reading isn't what the EM typed, so a chip beside it offers to follow the tracker. Nothing the tracker reads is written into the typed value.

**Finished** (of a ticket): done in the team's tracker, whatever the reason, and counted once, at its last finish. Only leaves count.
_Avoid_: completed, resolved

**Backend** (of the web build): the Forecaster's own server code, run by the Cloudflare Worker at `/api/*`, which signs the EM in with GitHub and keeps their GitHub tokens, encrypted, so the page never holds one. It keeps no tickets and no forecasts: those stay in the browser.
_Avoid_: server (the local server build's), API, proxy (one thing the backend does)

**Sign-in** (with GitHub): the EM letting the Forecaster's GitHub App act as them, which gives the backend their tokens and the browser a session. Signing out ends that browser's session; the tokens stay until Disconnect.
_Avoid_: login, auth, connect (a Connection is a tracker and a repo, chosen after signing in)

**Session**: one browser's sign-in, held in a cookie the backend checks on each request. It ends when the EM signs out, after 30 days unused, or 90 days after sign-in, whichever is first.
_Avoid_: login, token (GitHub's, which the backend keeps)

## Telling the makers

**Feedback**: what someone using the app tells the people who make it about it, sent from the app as a new issue on the repo the app was built from. That repo is never the team's connection, though both may be on GitHub.
_Avoid_: request, bug report, ticket

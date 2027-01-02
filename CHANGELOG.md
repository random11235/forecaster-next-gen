# Changelog

What each version of the app shipped, newest first. The version is the one in every screen's footer: a fix is in the app you're running if its version is the footer's or older. Each merge's release ([`docs/design/architecture.md`](docs/design/architecture.md#release)) writes its section here, a line from each change file (`changes/<ticket>.md`) a PR that changes the app adds: a PR doesn't edit the entries below ([`docs/agents/pull-requests.md`](docs/agents/pull-requests.md#version)).

## 6.10.0 (2027-01-02)

- Starting Forecaster leaves the recording hook's files alone when they are already its own copies. On Windows, when a Claude Code session that is ending holds the keychain addon, Forecaster still starts, keeps the older copy recording, says so on the Recording usage page and tries again at the next start (#624, PR #727)

## 6.9.0 (2027-01-01)

- Agent setups' 03 Usage per ticket no longer gives the measured tickets' count and average while Typed is chosen, as the forecast then uses the typed ranges (#589, PR #721)

## 6.8.1 (2027-01-01)

- A failed `npm run check` ends on the static step or the tests that failed, and keeps its full output in `check.log` (#676, PR #720)

## 6.8.0 (2027-01-01)

- The Inputs screen's Pace section shows only the pace the forecast uses, not greyed-out copies of the others (#709, PR #718)

## 6.7.0 (2027-01-01)

- How it works says what Cost leaves out as the Milestone forecast does, "not people's time" in place of "AI spend only", and takes the Cost heading word from the same place (#710, PR #711)

## 6.6.0 (2027-01-01)

- The Milestone forecast's headline and date rows give the date alone, with the 50% date, tickets left and pace under the headline, the chart above the table of dates, and Cost in a section of its own below, as "likely" and "up to" (#703, PR #707)
- The Milestone forecast's Cost section holds all of Cost: spent so far, the costed setup with Change, the other setups, the split by token kind and the cost per ticket, and what a costed setup needs; the side column's Agent setup section goes (#704, PR #707)
- With no costed setup, the Milestone forecast's Cost section says Cost needs an agent setup and links to Agent setups; a build without a costing still shows no Cost section (#705, PR #707)

## 6.5.1 (2026-12-31)

- Dev dependencies `ws`, `glob` and `minimatch` updated so CI's dependency audit passes again, with no change to the app (#699, PR #700)

## 6.5.0 (2026-12-30)

- On Agent setups, a price's "models.dev reads differently" chip shows its whole label, and its panel opens inside the window (#681, PR #683)

## 6.4.0 (2026-12-30)

- Each Inputs section says "Saved", "Not saved" and why a value was refused in one place, its space kept, so saving moves nothing (#646, PR #678)
- A refusal waits until the EM leaves its group of fields, such as Pace's Low and High, and is then their description; "Enter a pace range." keeps its space (#647, PR #678)
- A find box's lists stay put while it reads: "Reading from GitHub…" has its space kept under the box, and clearing the box moves nothing below it (#648, PR #678)
- Capacity opens and folds in place on the Milestone forecast, with no page load: each entry's effect fills in a place kept for it, and says so if it can't be worked out (#649, PR #678)
- The Inputs screen's header keeps its line about the milestone's space before there is one, and an Ambiguity level keeps its width as its range changes, so neither moves the page (#650, PR #678)
- Agent setups stays still as it saves: a need's warning keeps its line, Override prices stays open, and the list sits above the form below 1100 px wide; reading a candidate's pace moves nothing until it shows; and the local app's pages no longer hold a connection open once left (#651, PR #678)

## 6.3.0 (2026-12-24)

- The Export page downloads the milestone forecast's figures as a CSV (#628, PR #656)
- The exported file carries the cost at each confidence level, spent so far and the finished tickets with usage comments (#629, PR #656)
- The exported file carries each finished ticket's measured usage by token kind, and what it priced to, under the ticket's key and its agent setup (#630, PR #656)
- The exported file carries the forecast ledger's history: each earlier forecast's finish dates, tickets remaining and, where it was costed, its cost at each confidence level, stamped with when it was logged and the release that made it (#631, PR #656)

## 6.2.0 (2026-12-23)

- Pace counts the milestone's own finished tickets whenever they finished, whatever its start date, and comes from comparable work only when it gives at least as many weeks; the pace says why when it doesn't (#636, PR #643)

## 6.1.1 (2026-12-23)

- Mutation testing finishes on large pull requests, with no change to the app (#625, PR #640)

## 6.1.0 (2026-12-23)

- With too few weeks from comparable work, the message says pace comes only from it, and how to count the milestone's own finished tickets (#636, PR #637)

## 6.0.0 (2026-12-23)

- The Recording usage page now fits one screen. It shows whether recording is on and posting to tickets, and the rest stays closed until you open it. Agent setups now says at the top whether recording is on. If it's off, there's a button to turn it on. If something is wrong, the page says what it is. The page's dialogs work from the keyboard, a refused token takes you back to its field, and saving a token posts what is waiting (#489, PR #621)
- Forecaster now reads and counts usage comments in a second format, `Forecaster usage record v2`. Older versions can't read usage comments stored by this version. Usage recorded with no effort matches no agent setup. The ledger's format and its JSON Schema are published (#597, PR #621)
- This is groundwork for posting usage to tickets (#598, PR #621)
- A ticket worked with mixed setups no longer counts as measured for any of them, and Agent setups says how many there are. Each usage comment is only counted once (#599, PR #621)
- Usage recorded on a parent ticket, such as a spec's own runs, is now shared evenly over its finished tickets. Until one finishes, spent so far splits the cost over all of them, and Agent setups says how many runs are waiting (#600, PR #621)
- Once recording is on, a new hook records a Claude Code session's usage on this computer when the session ends (#601, PR #621)
- Recording now includes a session's subagents, each on the ticket its worktree's branch names. If Forecaster can't tell which ticket a subagent worked on, its usage is held back. Resumed and parallel sessions record each response once (#602, PR #621)
- You can turn recording on from the Recording usage page. It adds a `SessionEnd` hook to your Claude Code settings, and shows you the lines first. Stop recording takes it out again. Forecaster writes fresh copies of the hook's files each time it starts (#603, PR #621)
- Turning recording on also records the past sessions Claude Code still keeps, and tells you how many first. While recording is on, Forecaster picks up any sessions the hook missed each time it starts, even if the Node the hook runs is gone. This computer's usage counts straight away in measured usage and spent so far (#604, PR #621)
- You can save a recording token under Post to your tickets. Forecaster keeps it in your computer's keychain, and tells you if the hook couldn't read it. Connect a team to another repo and it asks for a token for that one (#605, PR #621)
- Forecaster posts each ticket's usage as one comment. You can see how posting went, and post now, post again or remove a comment (#606, PR #621)
- The Recording usage page now tells you when recording has broken, when a hook file was changed on disk, and when you need to update Forecaster. The ledger keeps 12 months of usage, and longer for a month with usage still to post (#607, PR #621)
- The Recording usage page now says what wasn't recorded, and what was recorded with no ticket. Agent setups says that cache reads often run to several million a ticket (#608, PR #621)
- You can now post usage from Claude Code runs in GitHub Actions. Paste the step from the Recording usage page after your agent's step. It downloads a recorder from Forecaster's release, checks its sha256, and posts each ticket's usage as a comment. Each release comes with the recorder, its sha256 and a build attestation (#609, PR #621)
- While recording is off, the Recording usage page offers a Claude Code skill to copy into `~/.claude/skills/`. Ask Claude to turn on recording and it opens the dialog for you to confirm, or tells you to start Forecaster. It also adds the CI step to your team's workflow for you to commit (#610, PR #621)
- Claude Code responses with an advisor, fallback or compaction step are now recorded, with each model's own tokens. Before this, they and the rest of their session were held back (#615, PR #621)

## 5.2.3 (2026-12-21)

- Two requests at once near the end of the access token make one refresh from GitHub, not sometimes two (#614, PR #619)

## 5.2.2 (2026-12-20)

- `npm run worktree` makes a worktree with its git hooks installed, and Claude Code blocks a commit, push or merge in one without them, with no change to the app (PR #594)

## 5.2.1 (2026-12-19)

- Pressing Enter in a query step's query, Connect and Change repo ask the tracker for the choices to pick from at most once, not twice (#572, PR #585)

## 5.2.0 (2026-12-18)

- The hosted Forecaster says it is reading the tracker while a setup step's link or form waits on it: the step is marked busy at once, a second press does nothing, and after 300 ms a line with a scanning ticket says "Reading `<query>` from GitHub…" (#574, PR #586)
- The Inputs screen says it is reading the tracker while a save of the milestone's name, or of an earlier start date, reads it again; a Find box says so just under the box while it searches the tracker; and the Comparable work candidates say so, naming each candidate's query, while a pace link or narrowing reads them. Each shows after 300 ms, in both builds (#575, PR #586)
- The local app says it is reading the tracker on its full form submits and links, as the hosted one does: after 300 ms, the step acted on says "Reading `<query>` from GitHub…", a second press while the read is in flight sends nothing, and a page shown again with Back isn't left reading (#576, PR #586)
- The hosted Forecaster says when GitHub asks it to wait: a rate-limited read's step says "GitHub asked us to wait — trying again in 60 s", counting down with a perforation filling in, then says it is reading again once the retry is sent (#577, PR #586)

## 5.1.0 (2026-12-18)

- A query step opened for editing no longer lists the milestone and epic choices it never shows, so each Enter in a query field asks the tracker for them once, not twice (#571, PR #582)
- Agent setups hides the typed usage ranges while Measured usage is in use, keeping them saved (#570, PR #583)

## 5.0.4 (2026-12-18)

- Disconnect and Sign out work on the hosted page: the page now sends its own `Origin` on them, which the server had refused as `null` (#578, PR #581)

## 5.0.3 (2026-12-17)

- The test tooling’s vite moves to 8.4.4, past a critical advisory (GHSA-p4f5-76q4-ffq7), with no change to the app (PR #584)

## 5.0.2 (2026-12-16)

- Choosing a source at Check on the hosted Forecaster shows Check again with it chosen, not a refusal page (#567, PR #568)

## 5.0.1 (2026-12-16)

- Sign in with GitHub works on the web build: the deploy now gives the Forecaster's server the GitHub App's client ID and slug, which it had been deploying without (#565, PR #566)

## 5.0.0 (2026-12-16)

- The web build's browser storage keeps the team's connection, its milestone and comparable work queries, their saved reads and setup's state, as the installed app's data file does, ready for the web build's setup steps; data an earlier web build stored still reads, and nothing visible changes yet (#540, PR #564)
- The page left at the web build's old GitHub Pages address sends EMs to its new address, and with data in their browser, first asks them to press "Move my data", which hands their teams, inputs and forecast ledger to the new address and deletes them at the old one once the new one has them; the new address takes data only from the old one, only once and only into empty storage, refusing what it can't read (#542, PR #564)
- The web build served by the Worker signs in with GitHub: the Inputs screen offers Sign in with GitHub, which goes through the Forecaster's GitHub App and keeps the EM signed in on that browser for up to 90 days, and Sign out; the Worker's backend keeps each user's GitHub tokens encrypted in its D1 store, and ends sessions after 30 days unused (#543, PR #564)
- The Connect step says, before signing in, what signing in with GitHub means: the Forecaster reads only issues, milestones and labels, of the repos its app is installed on that you can see; your sign-in token is kept encrypted on its server, your forecast and setup in your browser; and how to undo it. It links a new privacy page, links the app to install it from, says when an install waits for an admin or the browser blocks cookies, and says Jira needs the Forecaster on your own machine. The shared HTML file's Connect step links to the hosted page (#544, PR #564)
- Signed in with GitHub, the web build has the installed app's setup steps: name the repo, pick the milestone and comparable work, Check, "Use these", and Read again. The page reads GitHub through the Forecaster's server, which forwards only the reads the Forecaster makes, 60 a minute. When GitHub refuses the sign-in, setup says to sign in again and keeps your setup and reads. The "this page reads no tracker" note is gone (#545, PR #564)
- The web build's backend refreshes an EM's GitHub access token before it runs out, once however many requests arrive together, so signing in lasts past the token's 8 hours; it ends the EM's sessions only when GitHub refuses the newest refresh token twice, and never for its own store failing (#546, PR #564)
- In the web build, Disconnect also takes back the Forecaster's GitHub access: the backend revokes the EM's grant with GitHub, deletes their sign-in and every session, and the page says how to uninstall the app, or to revoke it in GitHub's settings if GitHub couldn't; sign-ins unused for 90 days are revoked and deleted on their own (#547, PR #564)
- The web build's backend has a revoke-all mode for the breach plan: with the Worker's `REVOKE_ALL` set to `true`, a run each minute revokes every EM's GitHub access and deletes their token record, 25 a run, until none is left. `SECURITY.md` says how to report a vulnerability privately, and `docs/breach-plan.md` what the maintainer does if the backend is breached (#548, PR #564)

## 4.2.0 (2026-12-15)

- The setup summary drops its green dot while the last read failed as a whole, and the Connect step while it shows a refusal (#560, PR #562)
- A change of connection the tracker accepts, with a new token or the saved one, clears the setup summary's flag that the token was refused or couldn't see the repo (#559, PR #563)

## 4.1.2 (2026-12-15)

- The web build is served by a Cloudflare Worker on workers.dev, with a Content-Security-Policy allowing only its own scripts and styles (#541, PR #557)

## 4.1.1 (2026-12-13)

- Dev dependencies `cross-spawn`, `glob` and `minimatch` updated to clear the Dependabot alerts, with no change to the app (#529, PR #537)

## 4.1.0 (2026-12-12)

- After Read again, the setup summary still shows each comparable-work pick's counts, as Read again now reads each of those picks too (#524, PR #534)

## 4.0.0 (2026-12-12)

- Each query is read once over a fixed 26 weeks and kept current by Read again: a skip or a cadence change reads nothing, cadence is capped at 14 days, and skips reaching past the read say how many periods pace counts (#516, PR #526)
- A GitHub ticket closed as not planned or as a duplicate no longer counts as finished: it drops out of pace, remaining work and spent so far alike; only a ticket closed as completed counts (#517, PR #526)
- The setup summary shows each pick's open and finished tickets, counted from its query's one read, and says a ticket counts when any pick matches it (#518, PR #526)
- The Comparable work step and the candidate chips count pace over the pace window, as the Inputs screen does: a candidate from its first finished ticket, a closed epic to its last, skipped periods passed over, and the milestone's own beside them over its own window (#520, PR #526)
- Pace says when it falls back to the milestone's own: comparable work finished no tickets in the periods read (#521, PR #526)
- A new cadence clears the typed counts, which were counts of the old periods, and the Inputs screen says so beside the cadence (#522, PR #526)
- The Comparable work step's candidates warn, as its pace does, when the cadence is saved over the 14-day limit; pace's window, its paired periods, what is said of it and the team's reads of the tracker are each worked out in one place (#524, PR #526)
- Comparable work or a candidate epic that ended over 26 weeks ago is read from its last finished ticket, a failed read further back says so, the milestone query reaches back to its start date however it is read, and the Comparable work step's bars show the pace window with skipped periods as gaps (#524, PR #526)
- An earlier start date saved while setup is open is read to in the draft too, periods the milestone query's read doesn't reach are shown as not read rather than as none finished, and a pick of an incomplete read is counted from its own read, its failed read no longer flagged once its query's read counts it (#524, PR #526)
- Reads saved before this release are flagged on the Inputs screen with Read again, a cadence over 14 days says pace from the tracker reads too few periods, on the Inputs screen, the Comparable work step and Check, and with a costing an earlier start date reads back to it, saying so if that read fails (#524, PR #526)

## 3.4.1 (2026-12-09)

- With pace from comparable work, the tracker's window starts at comparable work's first finished ticket, no longer padded with zeros where only the milestone query finished something (#509, PR #512)

## 3.4.0 (2026-12-09)

- A metered setup's spent so far reads as an estimate, 85% confident, with how it is estimated in a tooltip (#510, PR #511)

## 3.3.0 (2026-12-08)

- The Milestone forecast's Agent setup section shows what each token kind is in a tooltip the page draws, on hovering a kind in the split's bar or legend, or focusing it in the legend, in any browser (#487, PR #507)

## 3.2.1 (2026-12-08)

- `npm run prototype:canvas` lays out a UI prototype's variants and states as a Design canvas to comment on, with no change to the app (PR #505)

## 3.2.0 (2026-12-08)

- The Milestone forecast's cost split by token kind says what each kind (input, output, cache write, cache read) is on hovering it (#487, PR #488)

## 3.1.0 (2026-12-07)

- Add a setup's model picker lists the harnesses' own providers first, then the models' makers, then resellers, and has a box to find a model (#475, PR #485)

## 3.0.0 (2026-12-06)

- An Agent setups screen in the sidebar, empty for now, where costing will live; launch with `FORECASTER_COST=off`, or build the web page with `npm run build:web -- --no-cost`, to leave cost out (#453, PR #469)
- The engine keeps each trial's remaining work and finish period on request, for costing, with no change to the app (#454, PR #469)
- Add the team's agent setups on the Agent setups screen: each a harness, model and effort, with its usage per ticket and its model's prices typed, kept in a new migration step; nothing is costed yet (#455, PR #469)
- Cost the Milestone forecast with a setup picked on Agent setups: the headline and each date row add what it bills, drawn over the forecast's own trials, with its split by token kind and its cost per ticket beside them, and its cost logged with the forecast (#456, PR #469)
- Beside the costed setup, the Milestone forecast's Agent setup section lists every other setup as how much more or less it would bill at 85%, with its plan, drawn on the same trials and draws; or what it needs first (#457, PR #469)
- Bill an agent setup by subscription: seats × a fee per seat a month, prorated over the months from the start date to each trial's finish, "more than" beyond the horizon, with its seats, fee and months beside the forecast and spent so far, estimated (#458, PR #469)
- Pick a metered setup's model from models.dev's catalogue and follow its prices, fetched live: as of their fetch, stale after 7 days, kept when a fetch fails or models.dev stops listing the model, and warned of on the forecast; a price typed behind "Override prices" outlasts every fetch, with a "reads differently" chip offering "Follow models.dev" (#459, PR #469)
- Record a headless Claude Code run's usage on its ticket with the recorder Forecaster ships, `node dist/recordUsage.js`: it reads the run's `result` event and posts a usage record, tokens by kind per model with no cost, through `gh issue comment` or Jira's REST API; a Recording usage page, linked from Agent setups' Usage per ticket, says how to run it (#460, PR #469)
- Read usage records from the team's GitHub connection: with the milestone's reads, and with "Read records again", the app reads the comments that open with "Forecaster usage record v1" on finished issues, newest first, up to 200, keeping only each record's fields, and Agent setups says when records were last read, how many match no setup, and how many couldn't be read, linking their tickets (#461, PR #469)
- Read usage records from the team's Jira connection, as from GitHub's: the app finds finished tickets with comments opening with "Forecaster usage record v1" by JQL on comments, newest finished first, up to 200, keeps only each record's fields, and Agent setups says what they come to (#462, PR #469)
- Use measured usage per ticket: once a setup has 5 finished tickets whose usage records match its harness, model and effort, 03 Usage per ticket offers Measured beside Typed, drawn from the 20 most recently finished by a Bayesian bootstrap, with a "reads differently" chip on typed ranges the records disagree with, a note such as "3 of 5 tickets measured" until then, and records matching no setup offered as new setups (#463, PR #469)
- Show what a connected milestone's finished tickets have cost so far for a metered costed setup, estimated: those with usage records priced from their own tokens at today's prices, the rest at each trial's cost per ticket, with the milestone query's read reaching back to the start date (#464, PR #469)

## 2.8.0 (2026-12-06)

- A start date gone by forecasts from today, with today's tickets remaining (#466, PR #473)

## 2.7.0 (2026-12-02)

- The pace the forecast doesn't use, the range or the typed counts, is locked on the Inputs screen until it is chosen (#432, PR #433)

## 2.6.0 (2026-11-30)

- The pace the forecast doesn't use, the range or the typed counts, is greyed out on the Inputs screen (#429, PR #430)

## 2.5.2 (2026-11-28)

- Pace from finished comparable work counts its full window at short cadences: reads reach back from its last finished ticket, not from today (#424, PR #425)

## 2.5.1 (2026-11-28)

- The typecheck covers the factory in its own folder, `factory/`, with no change to the app (#385, PR #423)

## 2.5.0 (2026-11-28)

- Shorter explanations on the Inputs screen (#419, PR #422)

## 2.4.0 (2026-11-28)

- With a query that picks by a label, the Milestone and Comparable work steps say a label counts a ticket only while it has it, so one taken off as a ticket moves on or closes drops it and its finish, and that a milestone, fix version or epic is usually kept on a ticket until it's finished (#416, PR #418)

## 2.3.0 (2026-11-28)

- Changing the cadence reads the tracker as far back as the new periods need, and a pace window cut short by its read says "the read reaches back to", not that the tracker has nothing before it, offering Read again when too few periods count (#415, PR #417)

## 2.2.0 (2026-11-28)

- With the milestone's own pace and nothing finished since its start date, pace says so and how many the tracker finished before it, rather than that the tracker has no finished tickets (#405, PR #406)

## 2.1.0 (2026-11-28)

- Pace from comparable work with no open tickets, such as a closed epic, stops at its last finished ticket, and says so (#411, PR #412)

## 2.0.0 (2026-11-28)

- A milestone has one cadence: changing it no longer warns that the cadence length has changed, and a typed pace is read per period of the new cadence, as the forecast reads it. The data file drops the cadence a pace was entered in (#409, PR #410)

## 1.8.0 (2026-11-28)

- The web build's Inputs screen says, in plainer words, that the Forecaster also works with GitHub and Jira (#403, PR #404)

## 1.7.0 (2026-11-27)

- The web build's Inputs screen says it reads no tracker, and links to how to run the Forecaster on your own machine, which reads tickets from GitHub or Jira (#396, PR #397)

## 1.6.0 (2026-11-27)

- The tracker's pace names the current period, left out until it ends, with the tickets finished in it so far; a period that ended after the last read waits for the next read rather than counting only part of its tickets (#390, PR #393)

## 1.5.2 (2026-11-27)

- Send feedback opens a Feedback form that titles the issue `Feedback: ` and labels it `feedback`, for anyone sending it, so feedback can be filtered on the issues list and the board (#389, PR #392)

## 1.5.1 (2026-11-26)

- The type checker refuses unused locals and parameters, with no change to the app (PR #379)

## 1.5.0 (2026-11-26)

- The favicon is burnt orange, its cream curve unchanged (#377, PR #378)

## 1.4.0 (2026-11-26)

- The favicon is dark green, its cream curve unchanged (#375, PR #376)

## 1.3.0 (2026-11-26)

- Send feedback beside the version in every screen's footer, opening a new GitHub issue on the repo the build was made from (#370, PR #372)
- The web build is tested to carry Send feedback for the repo it was built with, on every screen its script shows, and none when built with no repo, with no change to the app (#371, PR #372)

## 1.2.2 (2026-11-25)

- The web build is on GitHub Pages, at https://random11235.github.io/forecaster-next-gen/ (PR #357)

## 1.2.1 (2026-11-25)

- The factory smoke test runs Claude Code in Sandcastle on a GitHub runner, with no change to the app (#335, PR #340)

## 1.2.0 (2026-11-24)

- The favicon is a single cream curve on a bright blue, its last 15% past the 85% mark shaded lighter (#112, PR #325)

## 1.1.2 (2026-11-24)

- All rights reserved: a LICENSE file and package.json say so, ahead of the repository going public (PR #323)

## 1.1.1 (2026-11-22)

- The Inputs screen picks its query step's section itself, with no change to the app (#236, PR #319)

## 1.1.0 (2026-11-22)

- The finish graph, on the Milestone forecast and How it works screens, ends at the 99% date, or the latest marker if later, with a quiet note under it of the simulations that finish after it (#306, PR #317)

## 1.0.5 (2026-11-22)

- The coding standards no check can enforce are kept as rules of thumb, pointing at the checks that cover part of them, with no change to the app (#264, PR #316)

## 1.0.4 (2026-11-21)

- The forecast's handle reads the clock once per call, its submit outcomes and places are told apart by kind, and a refused setup form isn't saved, with no change to the app (#228, PR #307)

## 1.0.3 (2026-11-21)

- `engine/` and `forecast/` keep their internals in `lib/`, each reached through its `index.ts`, and Seam B is tested through the team's handle, with no change to the app (#233, PR #314)

## 1.0.2 (2026-11-21)

- The Inputs screen is built whole, and one submit owns what follows from it, with no change to the app (#246, PR #315)

## 1.0.1 (2026-11-21)

- Code outside a module imports only its entry points, which `npm run lint:boundaries` checks in CI, with no change to the app (#231, PR #309)
- `npm run lint:boundaries` checks the layering between modules in place of the regex test, side-effect and dynamic imports among them, with no change to the app (#232, PR #309)
- `model/` depends only on the engine's types, holding the ticket, choice and failure types connectors answer in, with no change to the app (#234, PR #309)
- The app reaches the forecast through one handle for the team, opened once on a clock, with no change to the app (#245, PR #309)

## 1.0.0 (2026-11-20)

- Every forecast shown is logged in the team's forecast ledger, with its case, hash, result, when and the release that made it, and re-runs from its case alone; the web build keeps it in browser storage apart from the EM's other data, its newest million characters or so (#27, PR #304)

## 0.4.2 (2026-11-20)

- CI fails when a module's coverage by its own test folder drops, with no change to the app (#262, PR #303)

## 0.4.1 (2026-11-19)

- No `any` and no `!` but on an index in the code, checked by a scan test, with no change to the app (#259, PR #298)

## 0.4.0 (2026-11-18)

- The query steps' scripts run in the browser: the find box narrows the lists, and opens candidates, as the EM types. Tests now run the Inputs screen's scripts in happy-dom, so a broken one fails them (#275, PR #296)

## 0.3.1 (2026-11-18)

- A stored string value renamed or removed fails the tests unless a migration maps it where it is stored, with no change to the app (#255, PR #292)

## 0.3.0 (2026-11-18)

- Stored JSON is read through one parser that checks its shape, and stored JSON of a shape the Forecaster doesn't know is refused, naming its column or browser storage's key, rather than misread: the web build shows an error page instead of starting empty, and keeps what is stored. A field it doesn't know, in data it can read, is still dropped when it saves that record (#256, PR #293)

## 0.2.7 (2026-11-18)

- Each merge's release sets the version from the change files its PRs add, so two PRs in flight never conflict on it, with no change to the app (#288, PR #289)

## 0.2.6 (2026-11-17)

- No import cycles in `src/`, with no change to the app (#230, PR #286)

## 0.2.5 (2026-11-17)

- Each test folder imports only its seam's entry points, with no change to the app (#261, PR #287)

## 0.2.4 (2026-11-17)

- Code outside the connectors reaches each one only through a small entry point, with no change to the app (#229, PR #285)

## 0.2.3 (2026-11-17)

- The pre-MVP data-file case moves to the migration tests, with no change to the app (#239, PR #284)
- A pre-push hook runs the checks CI runs, so red code doesn't reach main (#240, PR #284)
- Each merge to main is a release, tagged with the footer's version (#241, PR #284)

## 0.2.2 (2026-11-17)

- The web build forecasts again: the build swaps only the app's own version module, not the engine's (#280, PR #282)

## 0.2.1 (2026-11-16)

- The local server refuses requests from other sites (#270, PR #277)

## 0.2.0 (2026-11-16)

- A date field on the Inputs screen saves on leaving it, not on each part typed (#271, PR #272)

## 0.1.1 (2026-11-16)

- Pace is one module, with no change to the forecast (#243, PR #269)

## 0.1.0 (2026-11-16)

- Open pages reload on a new version, shown in every screen's footer (#252, PR #253). The first numbered version.
- Also shipped under 0.1.0, without a bump of its own: the source reformatted by Prettier, with no change to behaviour (PR #266)

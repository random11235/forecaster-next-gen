# Forecaster

Forecasts when a milestone will finish, from the tickets left, your team's pace and how much the work may grow. Runs locally: no installer, no hosted server.

## Key features

- **A forecast, not an estimate.** The Forecaster plays your milestone out 10,000 times and tells you the date you can be 85% sure of. You also get the 50%, 70% and 95% dates, and a chart of how many runs finished in each week.
- **Pace your way.** Type a range, type the counts your team finished in past weeks or sprints, or let it read them from GitHub or Jira. A new milestone with little history can borrow its pace from similar finished work, such as a closed epic.
- **Work grows, and the forecast allows for it.** Say how well the work is understood and each run grows the tickets left by that much. You can mark the weeks your team is short, such as holidays, and leave out weeks that don't reflect normal pace.
- **What your AI agents will cost.** Add the agent setups your team uses and the forecast shows what each would bill by each date. Prices come from models.dev. Once agents record their usage on finished tickets, the cost is worked out from what they really used.
- **It shows its working.** The How it works screen explains in pictures why a date from the average pace is a coin toss. Every forecast is logged with its inputs, so you can run it again later and check it.
- **Private by design.** It runs on your own computer. It only needs a read-only token, and it keeps that in your keychain.
- **Easy to share.** One HTML file holds the whole app. Send it to anyone and it opens in their browser, offline, with nothing to install.

## Launch

Needs Node.js 24 or later. Once, after cloning:

```sh
npm install
```

Then, to start the Forecaster:

```sh
npm start
```

This starts a local server on `http://127.0.0.1:5180/` (localhost only) and opens it in your browser on the Milestone forecast screen. If the browser doesn't open, open that address by hand. Stop it with Ctrl+C.

To see a forecast, open the Inputs screen, `http://127.0.0.1:5180/inputs`, and enter your milestone: its name, the date work on it starts and how many tickets are left. Then give the team's pace in tickets per period: a low–high range, or typed counts of tickets finished in past periods, and choose which the forecast uses. A period is a week until you set the cadence to your sprint's length in days. Choose how well the milestone's work is understood (low, medium or high ambiguity); the forecast grows the tickets by that level's range, which you can edit in the Growth section. Each simulation picks one growth from the range, every value in it equally likely, and multiplies the tickets remaining by it before working through them at the team's pace, so a wider range spreads the finish dates out.

The How it works screen, `http://127.0.0.1:5180/how-it-works`, explains in pictures why a date from the average pace misleads, how the forecast is worked out, and how to make it better.

To use another port: `PORT=5181 npm start`. `PORT=0` picks a free port.

Each merge to `main` is a release, named by the version every screen's footer shows ("Forecaster 0.3.0"). Its GitHub release (tag `v0.3.0`) carries the built app, `forecaster-v0.3.0.tar.gz` (unpack it, `npm ci`, then `node dist/app/main.js`), and the web build's page, `forecaster-v0.3.0.html`, which opens in a browser with nothing installed.

## Using it, in pictures

**1. Enter the inputs.** On the Inputs screen, you can connect a GitHub repo or Jira project and the Forecaster reads the milestone's tickets for you. If you'd rather not, skip that step and type them in. You'll need the milestone's name, its start date and how many tickets are left. Then add the team's pace and how well the work is understood.

![The Inputs screen, at the Connect step](docs/readme/inputs.png)

**2. Read the forecast.** The Milestone forecast screen gives you the date you can be 85% sure of. The 50%, 70% and 95% dates sit under it. The chart shows how many of the simulations finished in each week, so you can see how wide the spread is.

![The Milestone forecast screen: 85% confident of finishing by 1 March 2027](docs/readme/forecast.png)

**3. See why.** How it works shows why a date worked out from the average pace is a coin toss at best. It then shows how the forecast plays the milestone out 10,000 times instead.

![The How it works screen](docs/readme/how-it-works.png)

## Your data stays on your computer

- **It runs locally.** The server only listens on `127.0.0.1`, so nothing else on the network can reach it. It also checks who is asking. Another website open in your browser can't post to the app, and it can't read the app by pointing its own domain at `127.0.0.1`.
- **Your data is in one local file.** The app keeps its data in one SQLite file, `data/forecaster.db`, which git ignores. The first time you launch, there's no data yet, so the Forecaster opens empty and asks for your milestone on the Inputs screen. If you want to keep the file elsewhere, start the app with `FORECASTER_DATA_FILE=/path/to/forecaster.db npm start`. To start again from empty, delete the file.
- **Use a read-only token, and the app keeps it in your keychain.** On GitHub, that's a fine-grained token with Issues: read on the one repo. On Jira, it's a scoped API token with `read:jira-work`. Don't use a classic token, as it carries all of your permissions, write access included. The app keeps the token in your operating system's keychain. It's never in the data file, the browser, a log or an error message, and the app never shows it to you again. The app itself never writes to your tracker. Only the separate usage recorder posts comments, and only when you run it.
- **It keeps only what the forecast needs.** From your tracker it keeps ticket IDs, types, parent links, labels, statuses and dates. It doesn't keep ticket titles, except for epics so it can name them on screen. It doesn't keep descriptions or who is assigned either. It reads one kind of comment, a usage record that opens with `Forecaster usage record v1`, and keeps only the numbers in it, never the comment's text or author.
- **Little goes out.** The app talks to your tracker to read tickets. If you set up agent costing, it also fetches public model prices from models.dev, and it sends nothing of yours.

You'll find the security rules the app is built to in [`docs/design/architecture-security.md`](docs/design/architecture-security.md).

## Sharing

`npm run build:web` writes the whole app as one self-contained file, `dist/web/forecaster.html` (about 210 KB). To share the Forecaster, send that file by email, chat or a shared drive: nothing is hosted. A tester opens it in their browser, with no clone or install. It runs with no server and loads nothing from outside, fonts included, so it works offline. Each person who opens it gets their own Forecaster, empty at first, with their inputs kept in their own browser. A browser that blocks site data, such as a private window, keeps them only until the page closes.

The file holds no private data: see the review on [#57](https://github.com/random11235/forecaster-next-gen/issues/57).

## The AI factory

A lot of the Forecaster is built by an AI software factory that runs on GitHub, working from this repo's issues.

- **Triage.** If someone with the triage role labels issues `needs-triage`, an agent reads them and proposes what each one needs. Then plain code, not the agent, checks the plan before the workflow writes anything to an issue.
- **Build.** Labelling an issue `ready-for-agent` starts a GitHub Actions run. Claude Code builds the ticket test-first in a sandbox and reviews its own change. It must pass `npm run check`. The workflow then opens a pull request, with screenshots when the change is visible. If the run fails, the workflow labels the ticket `parked` and comments why. For a spec, a parent issue split into tickets, the factory builds the tickets one after another on one branch. Each ticket's agent reads what the earlier ones decided, and the spec ends up as one pull request.
- **Questions.** If the owner or a collaborator mentions `@claude` in a comment on an issue or a pull request, the factory replies. The agent that answers can only read files. A separate step posts its answer, and a question never builds anything.
- **Cost.** Each build records the tokens it used on its ticket. That's the data the Forecaster's own agent costing reads.

The factory never merges. Only the owner reviews and merges, and only the owner or a collaborator can start a build. The agent runs on GitHub's runners, not on the owner's computer, so it can't reach the local app, its data or the keychain. The repo is public because GitHub's runners are free for a public repo and billed by the minute for a private one ([ADR 0005](docs/adr/0005-public-repo-for-a-free-factory.md)). The full detail is in [`docs/agents/factory.md`](docs/agents/factory.md).

## Development

- `npm test` runs the tests. The launch smoke test builds the app and runs it with `FORECASTER_NO_BROWSER=1`, which stops it opening a browser, and its data in a temporary `FORECASTER_DATA_FILE`. It runs it again with `FORECASTER_DEMO=1`, demo mode, which reads tickets from a synthetic fixture instead of a tracker, so no token is needed.
- `npm run typecheck` checks types. `npm run check`, which the pre-push hook runs, runs every check CI's `check` job runs: the typecheck, the migration check, Prettier and the file-size limit on the branch's changes, then the tests.
- `npm run record` refreshes the recorded tracker responses the connector tests replay (`npm run record:github` or `npm run record:jira` for one tracker). GitHub's come from the synthetic repo `random11235/forecaster-synthetic`, with a token from the macOS Keychain item `forecaster-github-recording`. Jira's come from the synthetic space `SYN` on `ralphhockley.atlassian.net`, with a token from the Keychain item `forecaster-jira-recording`. That token belongs to the shared test account `forecastertest3@gmail.com`: make it while signed in to Atlassian as that account, since a token works only with its own account's email. Set `FORECASTER_JIRA_EMAIL` only to record as a different account. The tests themselves need no token or network.

## Copyright

Copyright (c) 2026 Ralph Hockley. All rights reserved. The source is visible here, but no licence is granted to use, copy, modify or distribute it without written permission: see [`LICENSE`](LICENSE).

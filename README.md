# Forecaster

The Forecaster tells you when a milestone is likely to finish. It works from the tickets left, your team's pace and how much the work may grow. It runs locally, with no installer and no hosted server.

## Key features

- **A forecast, not an estimate.** The Forecaster plays your milestone out 10,000 times and gives you the date you can be 85% sure of. You also get the 50%, 70% and 95% dates. A chart shows how many runs finished in each week.
- **Pace your way.** You can type a range, or type the counts your team finished in past weeks or sprints. You can also let it read them from GitHub or Jira. A new milestone with little history can borrow its pace from similar finished work, such as a closed epic.
- **Work grows, and the forecast allows for it.** You say how well the work is understood, and each run grows the tickets left by that much. You can mark the weeks your team is short, such as holidays. You can also leave out weeks that don't reflect normal pace.
- **What your AI agents will cost.** Add the agent setups your team uses and the forecast shows what each would bill by each date. Prices come from models.dev. Once agents record their usage on finished tickets, the Forecaster works the cost out from what they really used.
- **It shows its working.** The How it works screen explains in pictures why a date from the average pace is a coin toss. Every forecast is logged with its inputs, so you can run it again later and check it.
- **It stays on your computer.** It only needs a read-only token, and it keeps that in your keychain.
- **One file to share.** The whole app is a single HTML file. Send it to anyone and it opens in their browser, offline, with nothing to install.

## Launch

You'll need Node.js 24 or later. Once, after cloning, run:

```sh
npm install
```

Then, to start the Forecaster, run:

```sh
npm start
```

This starts a local server on `http://127.0.0.1:5180/` (localhost only). It opens that address in your browser on the Milestone forecast screen. If the browser doesn't open, open the address by hand. Stop it with Ctrl+C.

To see a forecast, open the Inputs screen at `http://127.0.0.1:5180/inputs` and enter your milestone. That's its name, the date work on it starts and how many tickets are left. Then give the team's pace in tickets per period. You can give a low to high range, or type counts of tickets finished in past periods. You choose which one the forecast uses. A period is a week until you set the cadence to your sprint's length in days.

Next, choose how well the milestone's work is understood, as low, medium or high ambiguity. The forecast grows the tickets by that level's range. You can edit the range in the Growth section. Each simulation multiplies the tickets left by a growth picked from the range, every value equally likely, and then works through them at the team's pace. A wider range spreads the finish dates out.

The How it works screen, `http://127.0.0.1:5180/how-it-works`, explains in pictures why a date from the average pace misleads. It also shows how the forecast is worked out and how to make it better.

To use another port, start it with `PORT=5181 npm start`. `PORT=0` picks a free port.

Each merge to `main` is a release. It's named by the version every screen's footer shows ("Forecaster 0.3.0"). Its GitHub release (tag `v0.3.0`) carries the built app, `forecaster-v0.3.0.tar.gz`. To run that, unpack it, run `npm ci` and then run `node dist/app/main.js`. The release also carries the web build's page, `forecaster-v0.3.0.html`, which opens in a browser with nothing installed. The web build is also online at https://forecaster.ralph-hockley.workers.dev/. Its old GitHub Pages address sends you there, and first offers to move the data your browser kept at the old address.

## Using it, in pictures

**1. Enter the inputs.** On the Inputs screen, you can connect a GitHub repo or Jira project and the Forecaster reads the milestone's tickets for you. If you'd rather not, skip that step and type them in. You'll need the milestone's name, its start date and how many tickets are left. Then add the team's pace and how well the work is understood.

![The Inputs screen, at the Connect step](docs/readme/inputs.png)

**2. Read the forecast.** The Milestone forecast screen gives you the date you can be 85% sure of. The 50%, 70% and 95% dates sit under it. The chart shows how many of the simulations finished in each week, so you can see how wide the spread is.

![The Milestone forecast screen: 85% confident of finishing by 1 March 2027](docs/readme/forecast.png)

**3. See why.** How it works shows why a date worked out from the average pace is a coin toss at best. It then shows how the forecast plays the milestone out 10,000 times instead.

![The How it works screen](docs/readme/how-it-works.png)

## Your data stays on your computer

- **It runs locally.** The server listens only on `127.0.0.1`, so nothing else on the network can reach it. It also checks who is asking. Another website open in your browser can't post to the app, and it can't read the app by pointing its own domain at `127.0.0.1`.
- **Your data is in one local file.** The app keeps its data in one SQLite file, `data/forecaster.db`, which git ignores. The first time you launch it there's no data yet, so it opens empty and asks for your milestone on the Inputs screen. To keep the file elsewhere, start the app with `FORECASTER_DATA_FILE=/path/to/forecaster.db npm start`. Delete the file to start again from empty.
- **Use a read-only token, and the app keeps it in your keychain.** On GitHub, use a fine-grained token with Issues: read on the one repo. On Jira, use a scoped API token with `read:jira-work`. Don't use a classic token, as it carries all your permissions, including write. The token stays in your operating system's keychain, never in the data file, the browser, a log or an error message. The app never shows it to you again. The app itself never writes to your tracker. Only the separate usage recorder posts comments, and only when you run it.
- **It keeps only what the forecast needs.** From your tracker it keeps ticket IDs, types, parent links, labels, statuses and dates. It keeps titles only for epics, to name them on screen. It doesn't keep descriptions or assignees. It reads only one kind of comment, a usage record that opens with `Forecaster usage record v1`. From those it keeps only the numbers, never the text or the author.
- **Little goes out.** The app reads tickets from your tracker. With agent costing on, it also fetches public model prices from models.dev, and sends nothing of yours there.

The app is built to the security rules in [`docs/design/architecture-security.md`](docs/design/architecture-security.md).

## Sharing

`npm run build:web` writes the whole app as one self-contained file, `dist/web/forecaster.html` (about 210 KB). To share the Forecaster, send that file by email, chat or a shared drive. Nothing is hosted. A tester opens it in their browser, with no clone or install. It runs with no server and loads nothing from outside, fonts included, so it works offline. Each person who opens it gets their own Forecaster, empty at first. Their inputs are kept in their own browser. A browser that blocks site data, such as a private window, keeps them only until the page closes.

The file holds no private data. The review is on [#57](https://github.com/random11235/forecaster-next-gen/issues/57).

## The AI factory

A lot of the Forecaster is built by an AI software factory. It runs on GitHub and works from this repo's issues.

- **Triage.** Someone with the triage role can label issues `needs-triage`. An agent then reads them and proposes what each one needs. Plain code, not the agent, checks the plan before the workflow writes anything to an issue.
- **Build.** Labelling an issue `ready-for-agent` starts a GitHub Actions run. Claude Code builds the ticket test-first in a sandbox and reviews its own change. It must pass `npm run check`. The workflow then opens a pull request, with screenshots when the change is visible. If the run fails, the workflow labels the ticket `parked` and comments why. A spec is a parent issue split into tickets. For a spec, the factory builds the tickets one after another on one branch. Each ticket's agent reads what the earlier ones decided, and the spec ends up as one pull request.
- **Questions.** If the owner or a collaborator mentions `@claude` in a comment on an issue or a pull request, the factory replies. The agent that answers can only read files. A separate step posts its answer. A question never builds anything.
- **Cost.** Each build records the tokens it used on its ticket. That's the data the Forecaster's own agent costing reads.

The factory never merges. Only the owner reviews and merges. Only the owner or a collaborator can start a build. The agent runs on GitHub's runners, not on the owner's computer. So it can't reach the local app, its data or the keychain. Why is the repo public? GitHub's runners are free for a public repo and billed by the minute for a private one ([ADR 0005](docs/adr/0005-public-repo-for-a-free-factory.md)). The full detail is in [`docs/agents/factory.md`](docs/agents/factory.md).

## Development

- `npm test` runs the tests. The launch smoke test builds the app and runs it with `FORECASTER_NO_BROWSER=1`, which stops it opening a browser. The app keeps its data in a temporary `FORECASTER_DATA_FILE`. Then the test runs the app again in demo mode, with `FORECASTER_DEMO=1`. Demo mode reads tickets from a synthetic fixture instead of a tracker, so you don't need a token.
- `npm run typecheck` checks types. `npm run check` does every check CI's `check` job does, and the pre-push hook runs it for you. That's the typecheck, the migration check, Prettier and the file-size limit on the branch's changes, then the tests.
- `npm run record` refreshes the recorded tracker responses the connector tests replay. For one tracker, use `npm run record:github` or `npm run record:jira`. GitHub's come from the synthetic repo `random11235/forecaster-synthetic`, with a token from the macOS Keychain item `forecaster-github-recording`. Jira's come from the synthetic space `SYN` on `ralphhockley.atlassian.net`, with a token from the Keychain item `forecaster-jira-recording`. That token belongs to the shared test account `forecastertest3@gmail.com`. Make it while you're signed in to Atlassian as that account, since a token works only with its own account's email. Set `FORECASTER_JIRA_EMAIL` only to record as a different account. The tests themselves need no token or network.
- `scripts/cloudflareSetup.sh` is a wizard for the web build's hosting. It walks the owner through the Forecaster's own Cloudflare account (with two-factor sign-in), its workers.dev subdomain and a deploy token. It also sets up the `cloudflare` GitHub environment, which only `main` can deploy from and which holds that token. Run it once, from the repo root.
- `scripts/cloudflareD1Setup.sh` runs after it. It creates the backend's D1 database, `forecaster`, in the EU jurisdiction, and keeps its ID as the `cloudflare` environment's variable `CLOUDFLARE_D1_DATABASE_ID`, for the Worker's wrangler config.

## Copyright

Copyright (c) 2026 Ralph Hockley. All rights reserved. The source is visible here, but no licence is granted to use, copy, modify or distribute it without written permission: see [`LICENSE`](LICENSE).

# Security

## Reporting a vulnerability

Please report a vulnerability privately, never in a public issue, pull request or discussion.

Report it through GitHub's private vulnerability reporting: on this repository's **Security** tab, click **Report a vulnerability**, or go straight to [the form](https://github.com/random11235/forecaster-next-gen/security/advisories/new). Only the maintainer sees the report, and the fix is worked on in a private advisory. GitHub's [guide to reporting privately](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability) says how it works.

If there's no **Report a vulnerability** button (GitHub offers private reporting on public repositories only, so it's missing while this one is private), open an issue titled "Security contact request" that says nothing about the vulnerability, and the maintainer will reply with a private way to send it.

Say what you found, how to reproduce it, and what it lets someone do.

## What's in scope

- The web build's backend: the Cloudflare Worker at `https://forecaster.<subdomain>.workers.dev` that signs EMs in with GitHub, keeps their tokens encrypted and reads GitHub for them ([ADR-0008](docs/adr/0008-web-build-reads-the-tracker-through-a-backend.md)).
- The web build's page, and the local server the installed app runs on `127.0.0.1`.
- The Forecaster's GitHub App.

How each is secured is in [`docs/design/architecture-security.md`](docs/design/architecture-security.md). What the maintainer does if the backend is breached is in [`docs/breach-plan.md`](docs/breach-plan.md).

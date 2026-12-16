# The breach plan

What the maintainer does if the web build's backend is compromised: its D1 store, its Workers secrets, the Cloudflare account, or the GitHub App's client secret. The backend is the Worker that signs EMs in with GitHub and keeps their tokens ([ADR-0008](adr/0008-web-build-reads-the-tracker-through-a-backend.md); item 7 of [`architecture-security.md`](design/architecture-security.md)). Reports of a vulnerability come in as [`SECURITY.md`](../SECURITY.md) says.

## What a thief could have

Each token record holds an EM's GitHub access token and refresh token, encrypted under a key that is a Workers secret. With the store alone they're unreadable. With the store and the key, a thief holds tokens that read the issues, milestones and labels of the repos the Forecaster's App is installed on that the EM can see, for 8 hours an access token; with the App's client secret as well, they can refresh them for up to 6 months ([GitHub: refreshing user access tokens](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/refreshing-user-access-tokens)). The store holds nothing of the team's: the connection, queries, reads, forecast and ledger stay in each EM's browser.

Retiring the key alone ends every session but doesn't touch tokens already decrypted. So the order matters: revoke every grant while the records can still be decrypted, then reset the client secret, then retire the key.

## Can GitHub revoke every token at once?

No, not from the GitHub App's settings. GitHub's docs give the App's owner no control that revokes all its users' tokens: [modifying a GitHub App registration](https://docs.github.com/en/apps/maintaining-github-apps/modifying-a-github-app-registration) lists no such setting, and the REST API revokes one user's grant at a time ([`DELETE /applications/{client_id}/grant`](https://docs.github.com/en/rest/apps/oauth-applications#delete-an-app-authorization), "for their application and a specific user"). GitHub's [incident guide](https://docs.github.com/en/enterprise-cloud@latest/admin/managing-iam/respond-to-incidents/revoke-authorizations-or-tokens) leaves a GitHub App's user tokens to each organisation's owners (suspend or uninstall the App) and each user (revoke their authorisation). "Revoke all" in a user's own settings revokes that user's authorisations only ([revoking your credentials](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/revoking-your-credentials)).

So the backend revokes the grants itself, one record at a time: revoke-all mode, below. Its last resort, if the backend can't run at all, is to [delete the GitHub App](https://docs.github.com/en/apps/maintaining-github-apps/deleting-a-github-app): that uninstalls it from every account, and a user's token reaches only accounts the App is installed on ([GitHub: on behalf of a user](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/authenticating-with-a-github-app-on-behalf-of-a-user)). Every EM then has to install a new App, so it's only for when revoke-all can't run.

## The commands

Run each from the repo root, signed in to the Forecaster's Cloudflare account (`npx wrangler login`), with its account ID set:

```sh
export CLOUDFLARE_ACCOUNT_ID=$(gh variable get CLOUDFLARE_ACCOUNT_ID --repo random11235/forecaster-next-gen --env cloudflare)
```

Revoke-all mode is the Worker's `REVOKE_ALL`, set as a Workers secret rather than passed by the deploy job's `--var` as the App's ID and slug are: a secret takes effect as soon as it's put, without waiting for a release to deploy, and stays through later deploys, which replace the Worker's variables with the ones they pass.

| To                                              | Run                                                                                                     |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Switch revoke-all on                            | `printf true \| npx --no -- wrangler secret put REVOKE_ALL --name forecaster`                           |
| Switch it off                                   | `npx --no -- wrangler secret delete REVOKE_ALL --name forecaster`                                       |
| Count the token records left                    | `npx --no -- wrangler d1 execute forecaster --remote --command "SELECT COUNT(*) AS records FROM users"` |
| Put a new client secret (it asks for it)        | `npx --no -- wrangler secret put GITHUB_CLIENT_SECRET --name forecaster`                                |
| Add the next key, version `n` one past the last | `openssl rand -base64 32 \| npx --no -- wrangler secret put TOKEN_KEY_V<n> --name forecaster`           |
| Retire a key                                    | `npx --no -- wrangler secret delete TOKEN_KEY_V<n> --name forecaster`                                   |
| List the Worker's secrets                       | `npx --no -- wrangler secret list --name forecaster`                                                    |

## The plan, in order

1. **Revoke every grant.** Switch revoke-all on. The Worker's trigger each minute then revokes 25 token records with GitHub and deletes them, however recently used: 500 records in about 20 minutes. Each takes up to two of the 50 requests a run the Workers free plan allows (a refresh, if the access token has expired, then the revoke). A record GitHub can't be reached for stays and is tried again the next minute. Meanwhile the hourly clean-up does nothing, and an EM who signs in is revoked within the minute. Count the records left until none is.
   - It needs the App's current client secret, to refresh and to revoke, so it comes before the reset.
   - If the Cloudflare account is lost, it can't run: go to step 2, then consider deleting the App (above).
2. **Reset the App's client secret.** In the App's settings (Developer settings → GitHub Apps → the Forecaster → General → Client secrets), generate a new client secret, put it on the Worker, then delete the old one. Without the old secret no stolen refresh token works, and a stolen access token lapses within 8 hours. `scripts/githubAppSetup.sh` walks the same steps, offering to replace `GITHUB_CLIENT_SECRET`.
3. **Retire the key.** Add the next key (`TOKEN_KEY_V2` after `TOKEN_KEY_V1`), then delete the old one. New sign-ins are encrypted under the new key; the next clean-up run deletes any record left under the old one, asking GitHub nothing.
4. **Switch revoke-all off**, and check that signing in works again.
5. **Close what let them in.** If a Cloudflare API token leaked, roll it (`scripts/cloudflareSetup.sh` sets the `cloudflare` environment's `CLOUDFLARE_API_TOKEN`). If the maintainer's Cloudflare or GitHub account was taken over, recover it and check its two-factor sign-in and sessions. If the code was at fault, fix it in a private security advisory before the fix ships.

## What to tell people

Tell every EM who has used the web build, and do it once the plan has run, so what you say is true when they read it:

- what happened, when, and what a thief could have had: read access to the issues, milestones and labels of the repos the App is installed on that they could see, for how long;
- that the Forecaster's access has been revoked and its stored tokens deleted, and that their team's data was never on the server;
- that they need to sign in again, and can check or revoke the Forecaster under GitHub's Settings → Applications → Authorized GitHub Apps, or uninstall it from their repos;
- where to ask questions.

Say it where they'll see it: directly to the testers you know, in the release notes of the fix, and in a security advisory on this repo once it's public. A token and a GitHub user ID are personal data: if the law that applies requires telling a regulator (the UK and EU GDPR give 72 hours from becoming aware, where the breach risks people's rights), do that too.

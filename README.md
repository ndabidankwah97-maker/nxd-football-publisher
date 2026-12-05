# NXD Football Publisher

A Cloudflare Worker that checks public football RSS/Atom feeds every three hours, stores unique stories in Cloudflare D1, and can publish one queued story per run to a Facebook Page.

## Safe default
Publishing is OFF unless `PUBLISHING_ENABLED` is set to `true`. Keep it off while testing. Posts contain a headline, a short feed excerpt where available, source attribution, and the original article link—not a copied full article.

## Cloudflare setup
1. Create a D1 database named `nxd-football-db`.
2. Run the contents of `schema.sql` on that database.
3. Replace `REPLACE_WITH_YOUR_D1_DATABASE_ID` in `wrangler.toml` with the D1 database ID.
4. In Worker Settings > Variables and Secrets, add `FACEBOOK_PAGE_ID` and secret `FACEBOOK_PAGE_ACCESS_TOKEN`; set `PUBLISHING_ENABLED` to `false`.
5. Connect this repository to Cloudflare Workers & Pages and deploy.

## Live publishing
Do not enable live publishing until the Worker health/status endpoints work, the Page token has been validated, and Meta's current Page publishing permissions have been confirmed. Then set `PUBLISHING_ENABLED` to `true`. The schedule is every three hours, at most one post per run (up to eight daily), depending on new stories and platform limits.

## Endpoints
`/` basic information; `/health` health check; `/status` counts and latest run.

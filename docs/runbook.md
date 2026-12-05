# Runbook

Operations for a Rell deployment on Hedera testnet. Commands assume the repo root and `.env` filled in as described in the README. None of the destructive steps below were run when this page was written. Read each one before you run it.

## Processes

| Process | Start | Port |
|---|---|---|
| Server (API, scanner, watcher, executor, Telegram) | `pnpm --filter @rell/server start` | `PORT`, default 8787 |
| Web app | `pnpm --filter @rell/web start` after `pnpm --filter @rell/web build` | 3000 |
| Database migration | `pnpm --filter @rell/db migrate` with `DATABASE_URL` exported | none |

Both apps have a Dockerfile in their folder, built from the repo root. The server image runs the migration and then starts the server. The web image takes `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_REOWN_PROJECT_ID` and `NEXT_PUBLIC_NETWORK` as build arguments, because Next.js bakes them in at build time. Run the server as one process. The watcher is an in-process timer, so two copies of the server would run it twice and a serverless host would not run it.

## Deployment

- Backend: one Docker Compose project named `rell` on a shared Linux host (`deploy/vps/compose.yml`): Postgres, the API (`WATCHER=0`) and a separate worker that runs only the five-minute watcher. No host ports are published. The API joins the host's existing Caddy network as `rell-api`, and Caddy serves it over HTTPS at `rell-api.158.220.85.120.sslip.io` (block in `deploy/vps/Caddyfile.rell`).
- Deploy or update: `deploy/vps/deploy.sh <ssh-host>` from the repo root. It ships the committed tree with `git archive`, rebuilds the image on the host and restarts the three containers. The API runs migrations on start.
- Secrets live only on the host in `~/rell/.env.production` and `~/rell/.env.db`, mode 600. The owner and sender test keys are not on the server.
- Web: Vercel project `rell`, deployed from the CLI with `vercel build --prod` and `vercel deploy --prebuilt --prod` inside `apps/web`. The browser calls `/api` on the web origin, and a Next.js rewrite forwards it to `NEXT_PUBLIC_RELL_API_ORIGIN`, so the session cookie is first-party. Production env: `NEXT_PUBLIC_API_URL=/`, `NEXT_PUBLIC_RELL_API_ORIGIN`, `NEXT_PUBLIC_NETWORK=testnet`, and `NEXT_PUBLIC_REOWN_PROJECT_ID` once set.

## Health

| Check | How |
|---|---|
| Server is up | `GET /healthz` returns `{ ok, network, at }` |
| Dependencies | `GET /api/status` probes the testnet mirror node, the mainnet mirror node, the SaucerSwap API, a V1 router quote, the Stader pause flag (a mainnet reading), the model key, the audit topic and the x402 facilitator. Results are cached for 60 seconds and each probe is stored in `health_checks`. A probe over 5 seconds reads as degraded |
| Audit trail is sound | `pnpm verify:audit --topic <HCS_TOPIC_ID>` |
| Server log | One JSON object per line with `level`, `message` and, for errors, a `requestId`. API errors return a plain message and the request ID stays in the log |

Expected states today. The model probe reads down until `OPENAI_API_KEY` is set.

## Stop everything

Set `KILL_SWITCH=1` and restart the server. This disables building transactions and taking signatures, and the two step routes return `503 kill_switch`. The watcher skips rescans while it is set. The read-only check, `/api/audit`, `/api/status` and `/api/proof` keep working. Unset it and restart to resume.

To stop only the five-minute watcher, set `WATCHER=0` and restart. Unknown steps are then no longer reconciled in the background. A `GET /api/steps/:id` for a step in the `unknown` state still settles it.

## The model is unavailable

With no `OPENAI_API_KEY`, or when the model call fails twice or takes more than 30 seconds, findings with two or more options are `held` and the app says so. Nothing runs by default. Set the key and restart to recover. To change models, set `SCOUT_MODEL` and `CHECKER_MODEL`. The server reads the values at start.

## Rotate an agent key

An agent key controls one small account and the right to write to the topic. If one leaks:

1. Set `KILL_SWITCH=1` and restart, so no new records are written.
2. Create a new ECDSA key and a new account for that agent, for example with `scripts/feasibility/setup-accounts.ts` after removing the old role's lines from `.env`. Fund it with a few testnet HBAR.
3. The audit topic's submit key is a 1-of-2 list and the topic has no admin key, so the old key can still write to it and the list cannot be changed. Create a new topic. Remove `HCS_TOPIC_ID` from `.env` and run `pnpm --filter @rell/scripts exec tsx ops/publish-identities.ts`. It creates a topic with a 1-of-2 submit key from the current Scout and Checker keys, writes the ID to `.env`, and publishes both identities as sequences 1 and 2.
4. Restart the server. Update the topic ID in the README and wherever else it is printed.
5. Keep the old topic ID in the docs as history. Records on it remain valid against the ledger. `verify:audit` still passes on a topic whose records were all written by its real agents.

An attacker with an old agent key can write false records to the old topic. A record that claims a transaction is checked against the ledger, so a false record fails `verify:audit`.

## Restore the database

Postgres holds sessions, owner limits, scans, decisions, steps, the spend ledger and a local copy of each HCS record. The ledger and the audit topic hold the facts that matter, so a lost database loses proposals in flight and local limits, not history.

1. Create an empty database and export its `DATABASE_URL`.
2. Run `pnpm --filter @rell/db migrate`.
3. Restore a dump into it, if you have one, with `psql "$DATABASE_URL" < dump.sql`.
4. Start the server. Owners sign in again. Limits are not recovered without a dump. Owners set them again by signing.

Back up the database on a schedule. Rell makes no dump itself.

## Check one decision end to end

1. `GET /api/activity` with a session cookie lists decisions with their transaction IDs and HCS sequence numbers.
2. Open the transaction on HashScan under `https://hashscan.io/testnet/transaction/<id>`. The memo reads `rell:<decisionId>`.
3. Run `pnpm verify:audit --topic <HCS_TOPIC_ID>`. It reports any record whose result disagrees with the ledger.

## Seeded items

The demo owner's airdrops, lure token and 5 HBAR allowance were sent or created by the builder so each case can be shown. Add them with `scripts/feasibility/t2-airdrop.ts`, `scripts/feasibility/seed-lure-token.ts` and `scripts/ops/seed-hbar-allowance.ts`. Say they are seeded whenever you show them.

## Known operational gaps

- No alerting is configured. `/api/status` is the only health surface, and nothing pages the builder.
- No scheduled database backup.
- `.env.example` lists `OWNER_*` and `SENDER_*` names. The demo owner scripts read `DEMO_OWNER_*`, which `setup-accounts.ts` writes into `.env`.
